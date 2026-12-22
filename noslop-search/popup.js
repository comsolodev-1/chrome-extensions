const BOOLS = ["enabled", "webOnly", "hideAnswers", "hideSlop", "imageFilter", "preAI", "pagePill"];
const LISTS = ["blockedDomains", "slopPhrases"];
const lists = { blockedDomains: [], slopPhrases: [] };
const LOCAL_DEFAULTS = { useAI: false, geminiKey: "", geminiModel: "gemini-3.1-flash-lite", onboarded: true };
const PRESET_NOTES = {
  light: "Hides AI answer boxes only.",
  balanced: "Also hides AI-sounding results and AI art.",
  strict: "Web tab only, plus older results for timeless topics.",
  custom: "Custom mix of the switches below."
};
const THEMES = ["auto", "light", "dark"];
let theme = "auto";
const $ = id => document.getElementById(id);

// ----- tabs -----
document.querySelectorAll("nav button").forEach(b => b.addEventListener("click", () => {
  document.querySelectorAll("nav button").forEach(x => x.classList.toggle("on", x === b));
  document.querySelectorAll(".panel").forEach(p => p.classList.toggle("on", p.id === "tab-" + b.dataset.tab));
}));

// ----- theme -----
function applyTheme() {
  if (theme === "auto") document.documentElement.removeAttribute("data-theme");
  else document.documentElement.setAttribute("data-theme", theme);
  $("theme").textContent = "Theme: " + theme[0].toUpperCase() + theme.slice(1);
}
$("theme").addEventListener("click", () => {
  theme = THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length];
  applyTheme(); save();
});

// ----- state -> UI -----
function currentPreset() {
  for (const [name, p] of Object.entries(NOSLOP_PRESETS)) {
    if (Object.keys(p).every(k => $(k).checked === p[k])) return name;
  }
  return "custom";
}

function paintState() {
  document.body.classList.toggle("off", !$("enabled").checked);
  const on = $("useAI").checked && $("geminiKey").value.trim();
  const pill = $("aipill");
  pill.textContent = on ? "Connected" : ($("geminiKey").value.trim() ? "Off" : "No key");
  pill.className = "pill" + (on ? " ok" : "");
  $("aidot").hidden = !on;
  const cp = currentPreset();
  document.querySelectorAll("#presets button").forEach(b => b.classList.toggle("on", b.dataset.preset === cp));
  $("presetnote").textContent = PRESET_NOTES[cp];
}

function fill(s) {
  BOOLS.forEach(k => $(k).checked = !!s[k]);
  LISTS.forEach(k => lists[k] = [...(s[k] || [])]);
  theme = THEMES.includes(s.theme) ? s.theme : "auto";
  applyTheme(); renderLists(); paintState();
}

function applyPreset(name) {
  const p = NOSLOP_PRESETS[name];
  Object.keys(p).forEach(k => $(k).checked = p[k]);
  paintState(); save();
}
document.querySelectorAll("#presets button").forEach(b => b.addEventListener("click", () => applyPreset(b.dataset.preset)));

async function load() {
  fill(await chrome.storage.sync.get(NOSLOP_DEFAULTS));
  const l = await chrome.storage.local.get(LOCAL_DEFAULTS);
  $("useAI").checked = l.useAI;
  $("geminiKey").value = l.geminiKey;
  if (![...$("geminiModel").options].some(o => o.value === l.geminiModel)) {
    $("geminiModel").add(new Option(l.geminiModel, l.geminiModel));
  }
  $("geminiModel").value = l.geminiModel;
  paintState();
  return l;
}

// ----- hidden count for the current tab -----
chrome.tabs.query({ active: true, currentWindow: true }).then(async ([tab]) => {
  if (!tab) return;
  const n = parseInt(await chrome.action.getBadgeText({ tabId: tab.id }), 10) || 0;
  $("stat").innerHTML = n ? `<b>${n}</b> hidden on this page` : "Nothing hidden on this page";
});

// ----- saving -----
function saveNow() {
  const out = { theme };
  BOOLS.forEach(k => out[k] = $(k).checked);
  LISTS.forEach(k => out[k] = [...lists[k]]);
  const p = Promise.all([
    chrome.storage.sync.set(out),
    chrome.storage.local.set({
      useAI: $("useAI").checked,
      geminiKey: $("geminiKey").value.trim(),
      geminiModel: $("geminiModel").value || LOCAL_DEFAULTS.geminiModel
    })
  ]);
  p.then(() => { $("saved").classList.add("show"); setTimeout(() => $("saved").classList.remove("show"), 1100); });
  return p;
}
let t;
const save = () => { paintState(); clearTimeout(t); t = setTimeout(saveNow, 300); };
[...BOOLS, "useAI", "geminiKey", "geminiModel"].forEach(k => $(k).addEventListener("input", save));

// ----- AI helpers -----
$("eye").addEventListener("click", () => {
  const show = $("geminiKey").type === "password";
  $("geminiKey").type = show ? "text" : "password";
  $("eye").textContent = show ? "Hide" : "Show";
});

$("test").addEventListener("click", async () => {
  const st = $("status");
  st.hidden = false; st.className = "pill"; st.textContent = "Testing...";
  await saveNow();
  const r = await chrome.runtime.sendMessage({ type: "ai-test" });
  if (r && typeof r.timeless === "boolean") { st.className = "pill ok"; st.textContent = "Working · " + r.model; }
  else { st.className = "pill bad"; st.textContent = ((r && r.error) || "Failed").slice(0, 60); st.title = (r && r.error) || ""; }
});

$("reset").addEventListener("click", () => {
  chrome.storage.sync.set(NOSLOP_DEFAULTS).then(() => fill(NOSLOP_DEFAULTS));
});

// ----- lists: add box + chips -----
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
    if (!lists[k].length) {
      const e = document.createElement("span");
      e.className = "empty"; e.textContent = "Nothing added yet";
      box.appendChild(e);
    }
    lists[k].forEach((item, i) => {
      const chip = document.createElement("span");
      chip.className = "chip";
      chip.append(item);
      const x = document.createElement("button");
      x.type = "button"; x.title = "Remove"; x.textContent = "×";
      x.addEventListener("click", () => { lists[k].splice(i, 1); renderLists(); save(); });
      chip.appendChild(x);
      box.appendChild(chip);
    });
  });
}

function addItem(kind) {
  const input = $("in-" + kind);
  if (!input.value.trim()) return;
  const v = normalize(kind, input.value);
  if (!v) {
    input.classList.add("err");
    setTimeout(() => input.classList.remove("err"), 900);
    return;
  }
  if (!lists[kind].includes(v)) lists[kind].unshift(v);
  input.value = "";
  renderLists(); save();
}
document.querySelectorAll("[data-add]").forEach(b => b.addEventListener("click", () => addItem(b.dataset.add)));
LISTS.forEach(k => $("in-" + k).addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); addItem(k); } }));

// ----- first-run welcome -----
let wPreset = "balanced";
document.querySelectorAll(".pcard").forEach(c => c.addEventListener("click", () => {
  wPreset = c.dataset.wp;
  document.querySelectorAll(".pcard").forEach(x => x.classList.toggle("sel", x === c));
}));
$("wnext").addEventListener("click", () => { applyPreset(wPreset); $("w1").hidden = true; $("w2").hidden = false; });

async function finishWelcome(withKey) {
  const key = $("wkey").value.trim();
  if (withKey && key) { $("geminiKey").value = key; $("useAI").checked = true; }
  await saveNow();
  await chrome.storage.local.set({ onboarded: true });
  chrome.action.setBadgeText({ text: "" });
  document.body.classList.remove("welcoming");
  $("welcome").hidden = true;
  paintState();
}
$("wfinish").addEventListener("click", () => finishWelcome(true));
$("wskip").addEventListener("click", () => finishWelcome(false));

load().then(l => {
  if (!l.onboarded) { document.body.classList.add("welcoming"); $("welcome").hidden = false; }
});
