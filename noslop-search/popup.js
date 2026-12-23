const BOOLS = ["enabled", "webOnly", "hideAnswers", "hideSlop", "imageFilter", "preAI", "pagePill", "syncKey"];
const LISTS = ["blockedDomains", "slopPhrases"];
const lists = { blockedDomains: [], slopPhrases: [] };
let subs = [], scoreMode = "off", theme = "auto";
const LOCAL_DEFAULTS = { useAI: false, geminiKey: "", geminiModel: "gemini-3.1-flash-lite", onboarded: true };
const PRESET_NOTES = {
  light: "Hides AI answer boxes only.",
  balanced: "Also hides AI-sounding results and AI art.",
  strict: "Web tab only, plus older results for timeless topics.",
  custom: "Custom mix of the switches below."
};
const THEMES = ["auto", "light", "dark"];
const $ = id => document.getElementById(id);
const ago = ts => {
  const s = Math.max(1, (Date.now() - ts) / 1000);
  return s < 90 ? "just now" : s < 5400 ? Math.round(s / 60) + " min ago" : s < 129600 ? Math.round(s / 3600) + " h ago" : Math.round(s / 86400) + " d ago";
};

// ================= tabs =================
document.querySelectorAll("nav button").forEach(b => b.addEventListener("click", () => {
  document.querySelectorAll("nav button").forEach(x => x.classList.toggle("on", x === b));
  document.querySelectorAll(".panel").forEach(p => p.classList.toggle("on", p.id === "tab-" + b.dataset.tab));
  if (b.dataset.tab === "more") paintStats();
  if (b.dataset.tab === "ai") paintHealth();
}));

// ================= theme =================
function applyTheme() {
  if (theme === "auto") document.documentElement.removeAttribute("data-theme");
  else document.documentElement.setAttribute("data-theme", theme);
  $("theme").textContent = "Theme: " + theme[0].toUpperCase() + theme.slice(1);
}
$("theme").addEventListener("click", () => { theme = THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length]; applyTheme(); save(); });

// ================= presets / state =================
function currentPreset() {
  for (const [name, p] of Object.entries(NOSLOP_PRESETS)) if (Object.keys(p).every(k => $(k).checked === p[k])) return name;
  return "custom";
}

function paintState() {
  document.body.classList.toggle("off", !$("enabled").checked);
  const cp = currentPreset();
  document.querySelectorAll("#presets button").forEach(b => b.classList.toggle("on", b.dataset.preset === cp));
  $("presetnote").textContent = PRESET_NOTES[cp];
  document.querySelectorAll("#scoreMode button").forEach(b => b.classList.toggle("on", b.dataset.mode === scoreMode));
  $("scoreNote").textContent = scoreMode === "off"
    ? "Gemini can rate how AI-written each result looks. Uses 1 call per results page, up to " + NOSLOP_AI_DAILY_CAP + " a day."
    : (scoreMode === "label" ? "Flags likely AI-written results with a small label." : "Hides likely AI-written results (you can still peek).") +
      " Up to " + NOSLOP_AI_DAILY_CAP + " calls a day.";
}

function fill(s) {
  BOOLS.forEach(k => $(k).checked = !!s[k]);
  LISTS.forEach(k => lists[k] = [...(s[k] || [])]);
  subs = Array.isArray(s.subscriptions) ? s.subscriptions.map(x => ({ ...x })) : [];
  scoreMode = ["off", "label", "hide"].includes(s.aiScoreMode) ? s.aiScoreMode : "off";
  theme = THEMES.includes(s.theme) ? s.theme : "auto";
  applyTheme(); renderLists(); renderSubs(); paintState();
}

function applyPreset(name) {
  const p = NOSLOP_PRESETS[name];
  Object.keys(p).forEach(k => $(k).checked = p[k]);
  paintState(); save();
}
document.querySelectorAll("#presets button").forEach(b => b.addEventListener("click", () => applyPreset(b.dataset.preset)));
document.querySelectorAll("#scoreMode button").forEach(b => b.addEventListener("click", () => { scoreMode = b.dataset.mode; paintState(); save(); }));

// ================= saving =================
function saveNow() {
  const out = { theme, aiScoreMode: scoreMode, subscriptions: subs };
  BOOLS.forEach(k => out[k] = $(k).checked);
  LISTS.forEach(k => out[k] = [...lists[k]]);
  const p = Promise.all([
    chrome.storage.sync.set(out),
    chrome.storage.local.set({ useAI: $("useAI").checked, geminiModel: $("geminiModel").value || LOCAL_DEFAULTS.geminiModel })
  ]);
  p.then(() => { $("saved").classList.add("show"); setTimeout(() => $("saved").classList.remove("show"), 1100); });
  return p;
}
let t;
const save = () => { paintState(); paintAI(); clearTimeout(t); t = setTimeout(saveNow, 300); };
[...BOOLS.filter(k => k !== "syncKey"), "useAI", "geminiModel"].forEach(k => $(k).addEventListener("input", save));

// ================= API key =================
let keyNow = "";
const mask = k => k.slice(0, 4) + "\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022" + k.slice(-4);

function showKeyView() {
  const has = !!keyNow;
  $("keyView").hidden = !has;
  $("keyEdit").hidden = has;
  $("keyMask").textContent = has ? mask(keyNow) : "";
  $("keyCancel").hidden = true;
  $("geminiKey").value = "";
  $("geminiKey").type = "password"; $("eye").textContent = "Show";
}

async function setKey(k) {
  keyNow = k;
  await chrome.storage.local.set({ geminiKey: k });
  if ($("syncKey").checked) await chrome.storage.sync.set({ geminiKeySync: k });
  showKeyView(); paintAI();
}

$("keyChange").addEventListener("click", () => {
  $("keyView").hidden = true; $("keyEdit").hidden = false; $("keyCancel").hidden = false;
  $("geminiKey").focus();
});
$("keyCancel").addEventListener("click", showKeyView);
$("keyRemove").addEventListener("click", async () => {
  keyNow = "";
  await chrome.storage.local.remove("geminiKey");
  await chrome.storage.sync.remove("geminiKeySync");
  $("useAI").checked = false; $("status").hidden = true;
  showKeyView(); save();
});
$("keySave").addEventListener("click", async () => {
  const k = $("geminiKey").value.trim();
  const st = $("status");
  if (k.length < 20) { st.hidden = false; st.className = "pill bad"; st.textContent = "That does not look like a key"; return; }
  await setKey(k);
  $("useAI").checked = true;
  await saveNow();
  runTest();
});
$("eye").addEventListener("click", () => {
  const show = $("geminiKey").type === "password";
  $("geminiKey").type = show ? "text" : "password"; $("eye").textContent = show ? "Hide" : "Show";
});
$("syncKey").addEventListener("input", async () => {
  if ($("syncKey").checked && keyNow) await chrome.storage.sync.set({ geminiKeySync: keyNow });
  else if (!$("syncKey").checked) await chrome.storage.sync.remove("geminiKeySync");
  save();
});

// ================= AI status =================
async function paintHealth() {
  const { aiHealth: h, aiUsage: u } = await chrome.storage.local.get({
    aiHealth: { fails: 0, lastOk: 0, lastError: "", pausedUntil: 0 }, aiUsage: { date: "", scoreCalls: 0 }
  });
  const on = $("useAI").checked && keyNow;
  const pill = $("aipill"), dot = $("aidot"), line = $("aihealth");
  const paused = h.pausedUntil > Date.now();
  if (!keyNow) { pill.textContent = "No key"; pill.className = "pill"; line.textContent = "Add a key to enable"; dot.hidden = true; return; }
  if (!on) { pill.textContent = "Off"; pill.className = "pill"; line.textContent = "Key saved. Turn on Use Gemini"; dot.hidden = true; return; }
  dot.hidden = false;
  if (paused) {
    pill.textContent = "Paused"; pill.className = "pill bad"; dot.classList.add("warn");
    line.textContent = "Too many errors. Using keywords until " + new Date(h.pausedUntil).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) + ". " + h.lastError.slice(0, 70);
  } else if (h.fails > 0) {
    pill.textContent = "Issue"; pill.className = "pill bad"; dot.classList.add("warn");
    line.textContent = "Failing (" + h.fails + "x): " + h.lastError.slice(0, 80);
  } else {
    pill.textContent = "Connected"; pill.className = "pill ok"; dot.classList.remove("warn");
    line.textContent = h.lastOk ? "Working. Last success " + ago(h.lastOk) : "Ready. Not used yet";
  }
  const used = u.date === new Date().toISOString().slice(0, 10) ? u.scoreCalls : 0;
  if (scoreMode !== "off") $("scoreNote").textContent += " Today: " + used + "/" + NOSLOP_AI_DAILY_CAP + ".";
}
const paintAI = () => paintHealth();

async function runTest() {
  const st = $("status");
  st.hidden = false; st.className = "pill"; st.textContent = "Testing...";
  await saveNow();
  const r = await chrome.runtime.sendMessage({ type: "ai-test" });
  if (r && typeof r.timeless === "boolean") { st.className = "pill ok"; st.textContent = "Working \u00b7 " + r.model; }
  else { st.className = "pill bad"; st.textContent = ((r && r.error) || "Failed").slice(0, 60); st.title = (r && r.error) || ""; }
  paintHealth();
}
$("test").addEventListener("click", runTest);

// ================= lists: add box + chips =================
function normalize(kind, raw) {
  let v = raw.trim().toLowerCase();
  if (!v) return null;
  if (kind === "blockedDomains") {
    try { v = new URL(v.includes("://") ? v : "https://" + v).hostname.replace(/^www\./, ""); } catch (e) { return null; }
    return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(v) ? v : null;
  }
  return v.length >= 2 ? v : null;
}

function renderLists() {
  LISTS.forEach(k => {
    const box = $("chips-" + k);
    box.textContent = "";
    $("cnt-" + k).textContent = lists[k].length ? lists[k].length + " added" : "";
    if (!lists[k].length) { const e = document.createElement("span"); e.className = "empty"; e.textContent = "Nothing added yet"; box.appendChild(e); }
    lists[k].forEach((item, i) => {
      const chip = document.createElement("span"); chip.className = "chip"; chip.append(item);
      const x = document.createElement("button"); x.type = "button"; x.title = "Remove"; x.textContent = "\u00d7";
      x.addEventListener("click", () => { lists[k].splice(i, 1); renderLists(); save(); });
      chip.appendChild(x); box.appendChild(chip);
    });
  });
}

function addItem(kind) {
  const input = $("in-" + kind);
  if (!input.value.trim()) return;
  const v = normalize(kind, input.value);
  if (!v) { input.classList.add("err"); setTimeout(() => input.classList.remove("err"), 900); return; }
  if (!lists[kind].includes(v)) lists[kind].unshift(v);
  input.value = ""; renderLists(); save();
}
document.querySelectorAll("[data-add]").forEach(b => b.addEventListener("click", () => addItem(b.dataset.add)));
LISTS.forEach(k => $("in-" + k).addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); addItem(k); } }));

// ================= subscriptions =================
async function renderSubs() {
  const { subMeta } = await chrome.storage.local.get({ subMeta: {} });
  $("cnt-subs").textContent = subs.length ? subs.length + " subscribed" : "";
  const box = $("sublist"); box.textContent = "";
  subs.forEach((s, i) => {
    const m = subMeta[s.url] || {};
    const row = document.createElement("div"); row.className = "subrow";
    const tx = document.createElement("div"); tx.className = "t";
    const b = document.createElement("b"); b.textContent = s.name; b.title = s.url;
    const sp = document.createElement("span");
    if (m.error) { sp.className = "bad"; sp.textContent = "Update failed: " + m.error.slice(0, 50); }
    else sp.textContent = (m.count || 0).toLocaleString() + " sites" + (m.updated ? " \u00b7 updated " + ago(m.updated) : "");
    tx.append(b, sp);
    const sw = document.createElement("input"); sw.type = "checkbox"; sw.className = "sw"; sw.checked = !!s.enabled;
    sw.addEventListener("input", () => { subs[i].enabled = sw.checked; save(); });
    const x = document.createElement("button"); x.className = "xbtn"; x.type = "button"; x.title = "Remove"; x.textContent = "\u00d7";
    x.addEventListener("click", async () => { await chrome.runtime.sendMessage({ type: "sub-remove", url: s.url }); subs.splice(i, 1); renderSubs(); });
    row.append(tx, sw, x); box.appendChild(row);
  });
  const sg = $("suggest"); sg.textContent = "";
  NOSLOP_SUGGESTED.filter(x => !subs.some(s => s.url === x.url)).forEach(x => {
    const c = document.createElement("button"); c.type = "button"; c.className = "chip"; c.style.cursor = "pointer";
    c.textContent = "+ " + x.name; c.title = x.note;
    c.addEventListener("click", () => addSub(x.url, x.name));
    sg.appendChild(c);
  });
}

async function addSub(url, name) {
  const msg = $("submsg");
  msg.textContent = "Fetching list...";
  let r = await chrome.runtime.sendMessage({ type: "sub-add", url, name });
  if (r && r.needPermission) {
    let ok = false;
    try { ok = await chrome.permissions.request({ origins: [new URL(url).origin + "/*"] }); } catch (e) {}
    if (ok) r = await chrome.runtime.sendMessage({ type: "sub-add", url, name });
    else { msg.textContent = "Permission is needed to download this list."; return; }
  }
  if (r && r.ok) { msg.textContent = "Added " + r.count.toLocaleString() + " sites."; $("in-sub").value = ""; }
  else msg.textContent = "Could not add: " + ((r && r.error) || "unknown error");
  const s = await chrome.storage.sync.get({ subscriptions: [] });
  subs = s.subscriptions.map(x => ({ ...x }));
  renderSubs();
}
$("subAdd").addEventListener("click", () => { const u = $("in-sub").value.trim(); if (u) addSub(u, ""); });
$("in-sub").addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); $("subAdd").click(); } });

// ================= stats =================
async function paintStats() {
  const { stats } = await chrome.storage.local.get({
    stats: { since: Date.now(), total: { answers: 0, blocked: 0, lists: 0, phrases: 0, ai: 0 }, today: { date: "", n: 0 } }
  });
  const tot = Object.values(stats.total).reduce((a, b) => a + b, 0);
  const today = stats.today.date === new Date().toISOString().slice(0, 10) ? stats.today.n : 0;
  $("st-total").textContent = tot.toLocaleString(); $("st-today").textContent = today.toLocaleString();
  ["answers", "blocked", "lists", "phrases", "ai"].forEach(k => $("st-" + k).textContent = (stats.total[k] || 0).toLocaleString());
  $("since").textContent = "since " + new Date(stats.since).toLocaleDateString();
}
$("statsReset").addEventListener("click", async () => { await chrome.storage.local.remove("stats"); paintStats(); });
$("about").textContent = "NoSlop Search v" + chrome.runtime.getManifest().version + ". Your searches stay in your browser unless you turn on Gemini.";

// ================= backup =================
async function buildExport() {
  const s = await chrome.storage.sync.get(NOSLOP_DEFAULTS);
  const out = { noslop: 1 };
  Object.keys(NOSLOP_DEFAULTS).forEach(k => out[k] = s[k]);
  return JSON.stringify(out, null, 2);
}
$("expCopy").addEventListener("click", async () => {
  try { await navigator.clipboard.writeText(await buildExport()); $("impMsg").textContent = "Copied."; } catch (e) { $("impMsg").textContent = "Copy failed. Use Download."; }
});
$("expDl").addEventListener("click", async () => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([await buildExport()], { type: "application/json" }));
  a.download = "noslop-settings.json"; a.click();
});

function sanitizeImport(o) {
  const clean = {};
  for (const [k, def] of Object.entries(NOSLOP_DEFAULTS)) {
    if (!(k in o)) continue;
    const v = o[k];
    if (k === "subscriptions") {
      if (Array.isArray(v)) clean[k] = v.filter(x => x && typeof x.url === "string" && x.url.startsWith("https://"))
        .map(x => ({ url: x.url, name: String(x.name || x.url).slice(0, 60), enabled: !!x.enabled })).slice(0, 20);
    } else if (Array.isArray(def)) {
      if (Array.isArray(v)) clean[k] = v.filter(x => typeof x === "string").map(x => x.trim().toLowerCase())
        .filter(x => k === "blockedDomains" ? /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(x) : x.length >= 2).slice(0, 2000);
    } else if (typeof v === typeof def) clean[k] = v;
  }
  if (clean.theme && !THEMES.includes(clean.theme)) delete clean.theme;
  if (clean.aiScoreMode && !["off", "label", "hide"].includes(clean.aiScoreMode)) delete clean.aiScoreMode;
  return clean;
}
$("impGo").addEventListener("click", async () => {
  const msg = $("impMsg");
  try {
    const o = JSON.parse($("importBox").value);
    if (!o || o.noslop !== 1) throw new Error("not a NoSlop export");
    const clean = sanitizeImport(o);
    if (!Object.keys(clean).length) throw new Error("nothing to import");
    await chrome.storage.sync.set(clean);
    fill(await chrome.storage.sync.get(NOSLOP_DEFAULTS));
    if (clean.subscriptions && clean.subscriptions.length) chrome.runtime.sendMessage({ type: "sub-refresh-all" });
    $("importBox").value = ""; msg.textContent = "Imported " + Object.keys(clean).length + " settings.";
  } catch (e) { msg.textContent = "Import failed: " + e.message; }
});

$("reset").addEventListener("click", () => chrome.storage.sync.set(NOSLOP_DEFAULTS).then(() => fill(NOSLOP_DEFAULTS)));

// ================= hidden count =================
chrome.tabs.query({ active: true, currentWindow: true }).then(async ([tab]) => {
  if (!tab) return;
  const n = parseInt(await chrome.action.getBadgeText({ tabId: tab.id }), 10) || 0;
  const st = $("stat");
  st.textContent = "";
  if (n) { const b = document.createElement("b"); b.textContent = n; st.append(b, " hidden on this page"); }
  else st.textContent = "Nothing hidden on this page";
});

// ================= welcome =================
let wPreset = "balanced";
document.querySelectorAll(".pcard").forEach(c => c.addEventListener("click", () => {
  wPreset = c.dataset.wp;
  document.querySelectorAll(".pcard").forEach(x => x.classList.toggle("sel", x === c));
}));
$("wnext").addEventListener("click", () => { applyPreset(wPreset); $("w1").hidden = true; $("w2").hidden = false; });

async function finishWelcome(withKey) {
  const k = $("wkey").value.trim();
  if (withKey && k.length >= 20) { await setKey(k); $("useAI").checked = true; }
  await saveNow();
  await chrome.storage.local.set({ onboarded: true });
  chrome.action.setBadgeText({ text: "" });
  document.body.classList.remove("welcoming"); $("welcome").hidden = true;
  paintState(); paintHealth();
}
$("wfinish").addEventListener("click", () => finishWelcome(true));
$("wskip").addEventListener("click", () => finishWelcome(false));

// ================= load =================
(async () => {
  fill(await chrome.storage.sync.get(NOSLOP_DEFAULTS));
  const l = await chrome.storage.local.get(LOCAL_DEFAULTS);
  const sk = await chrome.storage.sync.get({ geminiKeySync: "" });
  keyNow = l.geminiKey || sk.geminiKeySync || "";
  $("useAI").checked = l.useAI;
  if (![...$("geminiModel").options].some(o => o.value === l.geminiModel)) $("geminiModel").add(new Option(l.geminiModel, l.geminiModel));
  $("geminiModel").value = l.geminiModel;
  showKeyView(); paintState(); paintHealth();
  if (!l.onboarded) { document.body.classList.add("welcoming"); $("welcome").hidden = false; }
})();
