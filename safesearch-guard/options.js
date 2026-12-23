import {
  hasPassword, setPassword, login, newRecoveryCode, resetWithRecovery,
  isUnlocked, unlock, lock
} from "./common.js";

const $ = (id) => document.getElementById(id);
const DEFAULT_MODEL = "gemini-2.5-flash";
const lines = (s) => s.split("\n").map((x) => x.trim().toLowerCase()).filter(Boolean);

let toastTimer;
function toast(text, err) {
  const t = $("toast");
  t.textContent = text;
  t.classList.toggle("err", !!err);
  t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("show"), 2500);
}

function view(name) {
  ["setup", "login", "settings"].forEach((v) => $(v).classList.toggle("hide", v !== name));
}
function step(n) {
  [1, 2, 3].forEach((i) => {
    $("s" + i).classList.toggle("hide", i !== n);
    $("d" + i).classList.toggle("on", i <= n);
  });
}
function tab(id) {
  document.querySelectorAll(".tab").forEach((b) => b.classList.toggle("active", b.dataset.tab === id));
  ["t-block", "t-ai", "t-sec"].forEach((t) => $(t).classList.toggle("hide", t !== id));
}
document.querySelectorAll(".tab").forEach((b) => (b.onclick = () => tab(b.dataset.tab)));

const tryText = (r) =>
  r.wait ? `Too many tries. Wait ${r.wait} seconds.` : `Wrong. ${r.left} tries left.`;

async function load() {
  if (!(await hasPassword())) { view("setup"); step(1); return; }
  if (!(await isUnlocked())) { view("login"); $("pw").focus(); return; }
  const d = await chrome.storage.local.get(
    ["words", "sites", "aiEnabled", "geminiKey", "geminiModel", "lockMinutes"]);
  $("words").value = (d.words || []).join("\n");
  $("sites").value = (d.sites || []).join("\n");
  $("aienabled").checked = !!d.aiEnabled;
  $("apikey").value = "";
  $("apikey").placeholder = d.geminiKey ? "Key saved. Leave blank to keep it." : "AIza...";
  $("model").value = d.geminiModel || DEFAULT_MODEL;
  $("lockmin").value = String(d.lockMinutes || 10);
  view("settings");
}
const guard = async () => { if (await isUnlocked()) return true; load(); return false; };

// ---- setup ----
$("showpw").onchange = (e) => {
  $("pw1").type = $("pw2").type = e.target.checked ? "text" : "password";
};
$("next1").onclick = async () => {
  if ($("pw1").value.length < 6) return ($("m1").textContent = "Use at least 6 characters.");
  if ($("pw1").value !== $("pw2").value) return ($("m1").textContent = "The passwords do not match.");
  await setPassword($("pw1").value);
  $("code1").textContent = await newRecoveryCode();
  await unlock();
  step(2);
};
$("copy1").onclick = async () => {
  await navigator.clipboard.writeText($("code1").textContent);
  toast("Copied");
};
$("saved").onchange = (e) => ($("next2").disabled = !e.target.checked);
$("next2").onclick = () => step(3);
$("finish").onclick = async () => {
  const key = $("key3").value.trim();
  if (key) await chrome.storage.local.set({ geminiKey: key, geminiModel: DEFAULT_MODEL, aiEnabled: true });
  toast("You are protected");
  load();
};
$("skip").onclick = () => { toast("You are protected"); load(); };

// ---- login ----
async function doLogin() {
  const r = await login($("pw").value);
  if (r.ok) { await unlock(); $("m2").textContent = ""; $("pw").value = ""; load(); }
  else { $("m2").textContent = tryText(r); $("pw").value = ""; }
}
$("loginbtn").onclick = doLogin;
$("pw").addEventListener("keydown", (e) => { if (e.key === "Enter") doLogin(); });
$("forgot").onclick = () => $("resetbox").classList.toggle("hide");
$("resetbtn").onclick = async () => {
  if ($("rpw").value.length < 6) return ($("m3").textContent = "Use at least 6 characters.");
  const r = await resetWithRecovery($("rc").value, $("rpw").value);
  if (!r.ok) return ($("m3").textContent = tryText(r));
  await unlock();
  await load();
  tab("t-sec");
  $("code2").textContent = r.code;
  $("code2").classList.remove("hide");
  toast("Password reset. Save your new recovery code.");
};

// ---- settings ----
$("save").onclick = async () => {
  if (!(await guard())) return;
  await chrome.storage.local.set({ words: lines($("words").value), sites: lines($("sites").value) });
  toast("Saved");
};
$("saveai").onclick = async () => {
  if (!(await guard())) return;
  const data = { aiEnabled: $("aienabled").checked, geminiModel: $("model").value.trim() || DEFAULT_MODEL };
  const key = $("apikey").value.trim();
  if (key) data.geminiKey = key;
  await chrome.storage.local.set(data);
  toast("Saved");
  load(); tab("t-ai");
};
$("testai").onclick = async () => {
  if (!(await guard())) return;
  const { geminiKey } = await chrome.storage.local.get("geminiKey");
  const key = $("apikey").value.trim() || geminiKey;
  const model = $("model").value.trim() || DEFAULT_MODEL;
  if (!key) return toast("Enter an API key first", true);
  toast("Testing...");
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: "Reply with the word OK" }] }] })
      });
    res.ok ? toast("Works with " + model) : toast("Failed (" + res.status + "). Check the key and model name.", true);
  } catch { toast("Could not connect", true); }
};
$("lockmin").onchange = async () => {
  if (!(await guard())) return;
  await chrome.storage.local.set({ lockMinutes: Number($("lockmin").value) });
  toast("Saved");
};
$("changebtn").onclick = async () => {
  if (!(await guard())) return;
  if ($("changepw").value.length < 6) return toast("Use at least 6 characters", true);
  await setPassword($("changepw").value);
  $("changepw").value = "";
  toast("Password changed");
};
$("newcode").onclick = async () => {
  if (!(await guard())) return;
  $("code2").textContent = await newRecoveryCode();
  $("code2").classList.remove("hide");
  toast("Save this code now. It is shown once.");
};
$("lockbtn").onclick = async () => { await lock(); load(); };

// If the unlock time runs out while the page is open, show the login
setInterval(async () => {
  if (!$("settings").classList.contains("hide") && !(await isUnlocked())) load();
}, 10000);

load();
