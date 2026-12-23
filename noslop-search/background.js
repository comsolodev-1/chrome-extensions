if (typeof importScripts === "function") importScripts("defaults.js");

const AI_MODELS = ["gemini-3.1-flash-lite", "gemini-3.5-flash-lite", "gemini-3.5-flash", "gemini-3.6-flash"];
const ALARM = "noslop-sub-refresh";
const day = () => new Date().toISOString().slice(0, 10);
const store = chrome.storage;

// ---------- install / update ----------
chrome.runtime.onInstalled.addListener(async (details) => {
  const cur = await store.sync.get(null);
  await store.sync.set({ ...NOSLOP_DEFAULTS, ...cur });
  if (details.reason === "install") {
    await store.local.set({ onboarded: false });
    chrome.action.setBadgeBackgroundColor({ color: "#e5484d" });
    chrome.action.setBadgeText({ text: "NEW" });
  } else {
    const l = await store.local.get({ onboarded: null });
    if (l.onboarded === null) await store.local.set({ onboarded: true });
  }
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({ id: "noslop-block", title: "Block this site as AI slop", contexts: ["link"] });
  });
  chrome.alarms.create(ALARM, { periodInMinutes: 1440, delayInMinutes: 60 });
});

chrome.contextMenus.onClicked.addListener(async (info) => {
  if (info.menuItemId !== "noslop-block" || !info.linkUrl) return;
  try {
    const host = new URL(info.linkUrl).hostname.replace(/^www\./, "");
    const { blockedDomains } = await store.sync.get(NOSLOP_DEFAULTS);
    if (!blockedDomains.includes(host)) await store.sync.set({ blockedDomains: [...blockedDomains, host] });
  } catch (e) {}
});

chrome.alarms.onAlarm.addListener(a => { if (a.name === ALARM) refreshAll(); });

// ---------- stats (serialised so parallel tabs can't overwrite each other) ----------
let chain = Promise.resolve();
const enqueue = fn => (chain = chain.then(fn, fn));

function addStats(delta) {
  return enqueue(async () => {
    const { stats } = await store.local.get({
      stats: { since: Date.now(), total: { answers: 0, blocked: 0, lists: 0, phrases: 0, ai: 0 }, today: { date: "", n: 0 } }
    });
    let sum = 0;
    for (const k of Object.keys(delta)) { stats.total[k] = (stats.total[k] || 0) + delta[k]; sum += delta[k]; }
    if (stats.today.date !== day()) stats.today = { date: day(), n: 0 };
    stats.today.n += sum;
    await store.local.set({ stats });
  });
}

// ---------- blocklist subscriptions ----------
async function fetchList(url) {
  const ctrl = new AbortController();
  const to = setTimeout(() => ctrl.abort(), 15000);
  try {
    const r = await fetch(url, { cache: "no-store", signal: ctrl.signal });
    if (!r.ok) throw new Error("HTTP " + r.status);
    const text = await r.text();
    if (text.length > 6e6) throw new Error("List is too large");
    const domains = noslopParseList(text);
    if (!domains.length) throw new Error("No usable entries found");
    return domains;
  } finally { clearTimeout(to); }
}

function refreshOne(url) {
  return enqueue(async () => {
    const { subData, subMeta } = await store.local.get({ subData: {}, subMeta: {} });
    try {
      const d = await fetchList(url);
      subData[url] = d;
      subMeta[url] = { count: d.length, updated: Date.now(), error: "" };
      await store.local.set({ subData, subMeta });
      return { ok: true, count: d.length };
    } catch (e) {
      subMeta[url] = { ...(subMeta[url] || {}), error: String(e.message || e) };
      await store.local.set({ subMeta });
      return { error: subMeta[url].error, needPermission: e instanceof TypeError };
    }
  });
}

async function refreshAll() {
  const { subscriptions } = await store.sync.get({ subscriptions: [] });
  for (const s of subscriptions) if (s.enabled) await refreshOne(s.url);
}

async function addSub(url, name) {
  let u;
  try { u = new URL(url); } catch (e) { return { error: "That is not a valid link" }; }
  if (u.protocol !== "https:") return { error: "Only https links are allowed" };
  const res = await refreshOne(u.href);
  if (!res.ok) return res;
  const { subscriptions } = await store.sync.get({ subscriptions: [] });
  if (!subscriptions.some(s => s.url === u.href)) {
    subscriptions.push({ url: u.href, name: (name || u.hostname).slice(0, 60), enabled: true });
    await store.sync.set({ subscriptions });
  }
  return res;
}

function removeSub(url) {
  return enqueue(async () => {
    const { subscriptions } = await store.sync.get({ subscriptions: [] });
    await store.sync.set({ subscriptions: subscriptions.filter(s => s.url !== url) });
    const { subData, subMeta } = await store.local.get({ subData: {}, subMeta: {} });
    delete subData[url]; delete subMeta[url];
    await store.local.set({ subData, subMeta });
  });
}

// ---------- Gemini core ----------
const PROMPT_CLASSIFY = `You judge web search queries. Reply with JSON {"timeless": true|false}.
timeless=true ONLY if the best answer will not change over years: history, science, math, classic how-to, definitions, recipes, literature, grammar.
timeless=false if the user may need recent info: news, prices, products, software/tech/AI, laws, current people or events, sports, health guidance, or anything ambiguous.`;

const PROMPT_SCORE = `You review web search results. For each numbered item, rate 0-100 how likely the page is low-quality AI-generated or SEO-spam content, judging only from domain, title and snippet. Generic filler, stock phrases and listicle fluff score high. Specific, human, authoritative sources score low. When unsure, score below 50. Reply with JSON: [{"i":number,"score":number}].`;

async function getKey() {
  const l = await store.local.get({ geminiKey: "" });
  if (l.geminiKey) return l.geminiKey;
  const s = await store.sync.get({ geminiKeySync: "" });
  return s.geminiKeySync || "";
}

const healthDefault = { fails: 0, lastOk: 0, lastError: "", lastErrorAt: 0, pausedUntil: 0 };
const getHealth = async () => (await store.local.get({ aiHealth: healthDefault })).aiHealth;

async function noteSuccess() {
  const h = await getHealth();
  if (h.fails || h.pausedUntil) chrome.action.setTitle({ title: "NoSlop Search" });
  await store.local.set({ aiHealth: { ...h, fails: 0, pausedUntil: 0, lastOk: Date.now() } });
}

async function noteFailure(msg) {
  const h = await getHealth();
  h.fails++; h.lastError = String(msg).slice(0, 200); h.lastErrorAt = Date.now();
  if (h.fails >= 4) h.pausedUntil = Date.now() + 10 * 60000;  // circuit breaker: stop waiting on a broken API
  await store.local.set({ aiHealth: h });
  chrome.action.setTitle({ title: "NoSlop Search: Gemini problem (" + h.lastError.slice(0, 80) + ")" });
}

async function callGemini(model, key, system, user, schema) {
  const ctrl = new AbortController();
  const to = setTimeout(() => ctrl.abort(), 8000);
  try {
    const r = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        signal: ctrl.signal,
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: "user", parts: [{ text: user }] }],
          generationConfig: { temperature: 0, responseMimeType: "application/json", responseSchema: schema }
        })
      }
    );
    if (!r.ok) {
      const body = (await r.text()).slice(0, 200);
      const e = new Error(model + ": " + r.status + " " + body);
      e.fatal = r.status === 401 || r.status === 403 || /API_KEY_INVALID|API key not valid/i.test(body);
      throw e;
    }
    const j = await r.json();
    const txt = (j.candidates?.[0]?.content?.parts || []).map(p => p.text || "").join("");
    return JSON.parse(txt);
  } finally { clearTimeout(to); }
}

// chosen model first, then the rest; a bad key stops immediately (other models would fail too)
async function runModels(chosen, key, system, user, schema) {
  const order = [chosen, ...AI_MODELS.filter(m => m !== chosen)];
  let last;
  for (const model of order) {
    try { return { out: await callGemini(model, key, system, user, schema), model }; }
    catch (e) { last = e; if (e.fatal) break; }
  }
  throw last;
}

async function aiClassify(q, force) {
  const cfg = await store.local.get({ useAI: false, geminiModel: AI_MODELS[0], aiCache: {} });
  const key = await getKey();
  if (!force && (!cfg.useAI || !key)) return { fallback: true };
  if (!key) return { error: "No API key set" };
  if (!force && (await getHealth()).pausedUntil > Date.now()) return { fallback: true, paused: true };
  const ck = q.toLowerCase().trim();
  if (!force && ck in cfg.aiCache) return { timeless: cfg.aiCache[ck] };
  try {
    const { out, model } = await runModels(cfg.geminiModel, key, PROMPT_CLASSIFY, "Search query: " + q,
      { type: "OBJECT", properties: { timeless: { type: "BOOLEAN" } }, required: ["timeless"] });
    await noteSuccess();
    const timeless = !!out.timeless;
    if (!force) {
      const cache = cfg.aiCache; cache[ck] = timeless;
      const keys = Object.keys(cache);
      if (keys.length > 300) delete cache[keys[0]];
      await store.local.set({ aiCache: cache });
    }
    return { timeless, model };
  } catch (e) {
    await noteFailure(e.message || e);
    return { error: String(e.message || e) };
  }
}

async function aiScore(items) {
  const cfg = await store.local.get({ useAI: false, geminiModel: AI_MODELS[0], scoreCache: {}, aiUsage: { date: "", scoreCalls: 0 } });
  const key = await getKey();
  if (!cfg.useAI || !key) return { fallback: true };
  if ((await getHealth()).pausedUntil > Date.now()) return { fallback: true, paused: true };
  if (cfg.aiUsage.date !== day()) cfg.aiUsage = { date: day(), scoreCalls: 0 };
  const scores = {}, todo = [], cache = cfg.scoreCache;
  const ck = it => it.host + "|" + it.title.slice(0, 80);
  for (const it of items) { if (ck(it) in cache) scores[it.i] = cache[ck(it)]; else todo.push(it); }
  if (!todo.length) return { scores };
  if (cfg.aiUsage.scoreCalls >= NOSLOP_AI_DAILY_CAP) return { scores, capped: true };
  try {
    const user = todo.map(it => `[${it.i}] ${it.host} | ${it.title} | ${it.snippet}`).join("\n");
    const { out } = await runModels(cfg.geminiModel, key, PROMPT_SCORE, user, {
      type: "ARRAY", items: { type: "OBJECT", properties: { i: { type: "INTEGER" }, score: { type: "INTEGER" } }, required: ["i", "score"] }
    });
    await noteSuccess();
    cfg.aiUsage.scoreCalls++;
    for (const r of Array.isArray(out) ? out : []) {
      const it = todo.find(t => t.i === r.i); if (!it) continue;
      const s = Math.max(0, Math.min(100, r.score | 0));
      scores[r.i] = s; cache[ck(it)] = s;
    }
    const keys = Object.keys(cache);
    for (let i = 0; i < keys.length - 400; i++) delete cache[keys[i]];
    await store.local.set({ scoreCache: cache, aiUsage: cfg.aiUsage });
    return { scores };
  } catch (e) {
    await noteFailure(e.message || e);
    return { error: String(e.message || e) };
  }
}

// ---------- messages ----------
chrome.runtime.onMessage.addListener((msg, sender, send) => {
  switch (msg.type) {
    case "count":
      if (sender.tab) {
        chrome.action.setBadgeBackgroundColor({ color: "#d33", tabId: sender.tab.id });
        chrome.action.setBadgeText({ tabId: sender.tab.id, text: msg.n ? String(msg.n) : "" });
      }
      return;
    case "stats": addStats(msg.delta || {}); return;
    case "ai-classify": aiClassify(msg.q, false).then(send); return true;
    case "ai-score": aiScore(msg.items || []).then(send); return true;
    case "ai-test":
      store.local.get({ aiHealth: healthDefault }).then(async ({ aiHealth }) => {
        await store.local.set({ aiHealth: { ...aiHealth, pausedUntil: 0 } });
        send(await aiClassify("history of the roman empire", true));
      });
      return true;
    case "sub-add": addSub(msg.url, msg.name).then(send); return true;
    case "sub-remove": removeSub(msg.url).then(() => send({ ok: true })); return true;
    case "sub-refresh-all": refreshAll().then(() => send({ ok: true })); return true;
  }
});
