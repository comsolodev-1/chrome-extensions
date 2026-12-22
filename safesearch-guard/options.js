import { hasPassword, setPassword, checkPassword, isUnlocked, unlock, lock } from "./common.js";

const $ = (id) => document.getElementById(id);
const show = (id) => {
  ["setup", "login", "panel"].forEach((x) => $(x).classList.toggle("hide", x !== id));
};
const say = (t, err) => {
  $("msg").textContent = t;
  $("msg").classList.toggle("err", !!err);
};
const lines = (s) => s.split("\n").map((x) => x.trim().toLowerCase()).filter(Boolean);

async function load() {
  say("");
  if (!(await hasPassword())) return show("setup");
  if (!(await isUnlocked())) return show("login");
  const { words = [], sites = [] } = await chrome.storage.local.get(["words", "sites"]);
  $("words").value = words.join("\n");
  $("sites").value = sites.join("\n");
  const { aiEnabled, apiKey } = await chrome.storage.local.get(["aiEnabled", "apiKey"]);
  $("aienabled").checked = !!aiEnabled;
  $("apikey").placeholder = apiKey ? "Key saved (leave blank to keep it)" : "sk-ant-...";
  show("panel");
}

$("setpw").onclick = async () => {
  if ($("newpw").value.length < 6) return say("Password is too short.", true);
  await setPassword($("newpw").value);
  await unlock(5);
  load();
};

$("loginbtn").onclick = async () => {
  if (await checkPassword($("pw").value)) { await unlock(5); load(); }
  else say("Wrong password.", true);
};

$("save").onclick = async () => {
  if (!(await isUnlocked())) return load();
  await chrome.storage.local.set({ words: lines($("words").value), sites: lines($("sites").value) });
  say("Saved.");
};

$("saveai").onclick = async () => {
  if (!(await isUnlocked())) return load();
  const data = { aiEnabled: $("aienabled").checked };
  const key = $("apikey").value.trim();
  if (key) data.apiKey = key;
  await chrome.storage.local.set(data);
  $("apikey").value = "";
  say("AI settings saved.");
  load();
};

$("changebtn").onclick = async () => {
  if (!(await isUnlocked())) return load();
  if ($("changepw").value.length < 6) return say("Password is too short.", true);
  await setPassword($("changepw").value);
  $("changepw").value = "";
  say("Password changed.");
};

$("lockbtn").onclick = async () => { await lock(); load(); };

load();
