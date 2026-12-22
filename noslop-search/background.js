importScripts("defaults.js");

chrome.runtime.onInstalled.addListener(async (details) => {
  const cur = await chrome.storage.sync.get(null);
  await chrome.storage.sync.set({ ...NOSLOP_DEFAULTS, ...cur });

  if (details.reason === "install") {
    await chrome.storage.local.set({ onboarded: false });
    chrome.action.setBadgeBackgroundColor({ color: "#e5484d" });
    chrome.action.setBadgeText({ text: "NEW" });
  } else {
    const l = await chrome.storage.local.get({ onboarded: null });
    if (l.onboarded === null) await chrome.storage.local.set({ onboarded: true });
  }

  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: "noslop-block",
      title: "Block this site as AI slop",
      contexts: ["link"]
    });
  });
});

chrome.contextMenus.onClicked.addListener(async (info) => {
  if (info.menuItemId !== "noslop-block" || !info.linkUrl) return;
  try {
    const host = new URL(info.linkUrl).hostname.replace(/^www\./, "");
    const { blockedDomains } = await chrome.storage.sync.get(NOSLOP_DEFAULTS);
    if (!blockedDomains.includes(host)) {
      await chrome.storage.sync.set({ blockedDomains: [...blockedDomains, host] });
    }
  } catch (e) {}
});

// ---------- AI core (Gemini) ----------
const AI_PROMPT = `You judge web search queries. Reply with JSON {"timeless": true|false}.
timeless=true ONLY if the best answer will not change over years: history, science, math, classic how-to, definitions, recipes, literature, grammar.
timeless=false if the user may need recent info: news, prices, products, software/tech/AI, laws, current people or events, sports, health guidance, or anything ambiguous.`;

const AI_MODELS = ["gemini-3.1-flash-lite", "gemini-3.5-flash-lite", "gemini-3.5-flash", "gemini-3.6-flash"];

async function callModel(model, key, q) {
  const ctrl = new AbortController();
  const to = setTimeout(() => ctrl.abort(), 6000);
  try {
    const r = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        signal: ctrl.signal,
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: AI_PROMPT }] },
          contents: [{ role: "user", parts: [{ text: "Search query: " + q }] }],
          generationConfig: {
            temperature: 0,
            responseMimeType: "application/json",
            responseSchema: { type: "OBJECT", properties: { timeless: { type: "BOOLEAN" } }, required: ["timeless"] }
          }
        })
      }
    );
    if (!r.ok) throw new Error(model + ": " + r.status + " " + (await r.text()).slice(0, 120));
    const j = await r.json();
    const txt = (j.candidates?.[0]?.content?.parts || []).map(p => p.text || "").join("");
    return !!JSON.parse(txt).timeless;
  } finally {
    clearTimeout(to);
  }
}

async function aiClassify(q, force) {
  const cfg = await chrome.storage.local.get({ useAI: false, geminiKey: "", geminiModel: AI_MODELS[0], aiCache: {} });
  if (!force && (!cfg.useAI || !cfg.geminiKey)) return { fallback: true };
  if (!cfg.geminiKey) return { error: "No API key set" };
  const key = q.toLowerCase().trim();
  if (!force && key in cfg.aiCache) return { timeless: cfg.aiCache[key] };

  // chosen model first, then the rest of the list as fallbacks
  const order = [cfg.geminiModel, ...AI_MODELS.filter(m => m !== cfg.geminiModel)];
  let lastErr = "";
  for (const model of order) {
    try {
      const timeless = await callModel(model, cfg.geminiKey, q);
      if (!force) {
        const cache = cfg.aiCache;
        cache[key] = timeless;
        const keys = Object.keys(cache);
        if (keys.length > 300) delete cache[keys[0]];
        await chrome.storage.local.set({ aiCache: cache });
      }
      return { timeless, model };
    } catch (e) {
      lastErr = String(e.message || e);
    }
  }
  return { error: lastErr };
}

chrome.runtime.onMessage.addListener((msg, sender, send) => {
  if (msg.type === "count" && sender.tab) {
    chrome.action.setBadgeBackgroundColor({ color: "#d33", tabId: sender.tab.id });
    chrome.action.setBadgeText({ tabId: sender.tab.id, text: msg.n ? String(msg.n) : "" });
  } else if (msg.type === "ai-classify") {
    aiClassify(msg.q, false).then(send);
    return true;
  } else if (msg.type === "ai-test") {
    aiClassify("history of the roman empire", true).then(send);
    return true;
  }
});
