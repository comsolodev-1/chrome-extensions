import {
  hasPassword, setPassword, login, newRecoveryCode, resetWithRecovery,
  changePassword, regenerateCode, passwordProblem, passwordScore,
  lockoutLeft, fmtTime, isUnlockedUntil, isUnlocked, unlock, lock,
  geminiCall, addEye, DEFAULT_MODELS, DEFAULT_WORDS, DEFAULT_SITES
} from "./common.js";

const $ = (id) => document.getElementById(id);

// Eye button to show / hide what you type
["pw", "rpw", "authinput", "changepw"].forEach((id) => addEye($(id)));

/* ---------- remembers what you were doing if the popup closes ---------- */
let draft = {};
function setDraft(patch) {
  Object.assign(draft, patch);
  chrome.storage.session.set({ draft });
}

/* ---------- small helpers ---------- */
let toastTimer;
function toast(text, err) {
  const t = $("toast");
  t.textContent = text;
  t.classList.toggle("err", !!err);
  t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("show"), 2600);
}
const view = (name) =>
  ["setup", "login", "settings"].forEach((v) => $(v).classList.toggle("hide", v !== name));
function step(n) {
  [1, 2].forEach((i) => {
    $("s" + i).classList.toggle("hide", i !== n);
    $("d" + i).classList.toggle("on", i <= n);
  });
}
function tab(id) {
  document.querySelectorAll(".tab").forEach((b) => b.classList.toggle("active", b.dataset.tab === id));
  ["t-block", "t-ai", "t-sec"].forEach((t) => $(t).classList.toggle("hide", t !== id));
  setDraft({ tab: id });
}
document.querySelectorAll(".tab").forEach((b) => (b.onclick = () => tab(b.dataset.tab)));

const failText = (r) =>
  r.wait ? `Too many tries. Try again in ${fmtTime(r.wait)}.` : `Wrong. ${r.left} tries left.`;

let cdTimer;
function countdown(secs) {
  clearInterval(cdTimer);
  let s = secs;
  const tick = () => {
    if (s <= 0) { clearInterval(cdTimer); $("m2").textContent = ""; $("loginbtn").disabled = false; return; }
    $("m2").textContent = `Too many tries. Try again in ${fmtTime(s)}.`;
    $("loginbtn").disabled = true;
    s--;
  };
  tick();
  cdTimer = setInterval(tick, 1000);
}

/* ---------- password strength meters ---------- */
const COLORS = ["#dc2626", "#f97316", "#eab308", "#22c55e", "#16a34a"];
const LABELS = ["Too weak", "Weak", "Okay", "Good", "Strong"];
function resetMeters() {
  document.querySelectorAll(".meter").forEach((m) => {
    m.querySelector("i").style.width = "0";
    m.querySelector("span").textContent = "";
  });
}
document.querySelectorAll(".meter").forEach((m) => {
  const input = $(m.dataset.for);
  const bar = m.querySelector("i");
  const label = m.querySelector("span");
  input.addEventListener("input", () => {
    const v = input.value;
    if (!v) { bar.style.width = "0"; label.textContent = ""; return; }
    const s = passwordScore(v);
    bar.style.width = ((s + 1) / 5) * 100 + "%";
    bar.style.background = COLORS[s];
    label.textContent = passwordProblem(v) || LABELS[s];
  });
});

/* ---------- copy icon buttons ---------- */
const ICON_COPY = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>';
const ICON_OK = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
function wireCopy(btnId, textId) {
  const b = $(btnId);
  b.innerHTML = ICON_COPY;
  b.onclick = async () => {
    await navigator.clipboard.writeText($(textId).textContent);
    b.innerHTML = ICON_OK;
    b.classList.add("done");
    setTimeout(() => { b.innerHTML = ICON_COPY; b.classList.remove("done"); }, 1500);
  };
}
wireCopy("copy1", "code1");
wireCopy("copy2", "code2");

/* ---------- theme ---------- */
async function markTheme() {
  const { theme = "auto" } = await chrome.storage.local.get("theme");
  document.querySelectorAll("#themeseg button").forEach((b) =>
    b.classList.toggle("on", b.dataset.mode === theme));
}
document.querySelectorAll("#themeseg button").forEach((b) => {
  b.onclick = async () => { await chrome.storage.local.set({ theme: b.dataset.mode }); markTheme(); };
});

/* ---------- "confirm it's you" dialog ---------- */
// Runs action(value) with what the user types. Stays open until it works or is cancelled.
function withAuth(title, action) {
  return new Promise((resolve) => {
    const modal = $("authmodal"), input = $("authinput"), err = $("autherr");
    $("authtitle").textContent = title;
    input.value = ""; err.textContent = "";
    modal.classList.remove("hide");
    input.focus();
    const close = (val) => { modal.classList.add("hide"); resolve(val); };
    const ok = async () => {
      if (!input.value) return;
      const r = await action(input.value);
      if (r.ok) close(r);
      else { err.textContent = failText(r); input.value = ""; }
    };
    $("authok").onclick = ok;
    $("authcancel").onclick = () => close(null);
    input.onkeydown = (e) => {
      if (e.key === "Enter") ok();
      if (e.key === "Escape") close(null);
    };
  });
}

/* ---------- main view ---------- */
async function header(setupDone) {
  const d = await chrome.storage.local.get(["blockedCount", "aiEnabled", "geminiKey"]);
  $("status").textContent = setupDone ? "Protection is on" : "Setup not finished";
  $("shield").setAttribute("stroke", setupDone ? "#16a34a" : "#f59e0b");
  $("stats").textContent =
    `${d.blockedCount || 0} blocked · AI ${d.aiEnabled && d.geminiKey ? "on" : "off"}`;
}

let lists = { words: [], sites: [] };

async function load() {
  markTheme();
  const has = await hasPassword();
  const { step: pending, pendingCode } = await chrome.storage.session.get(["step", "pendingCode"]);
  const unlocked = await isUnlocked();
  if (has && pending && !pendingCode) await chrome.storage.session.remove("step");
  const settingUp = has && pending && pendingCode;
  await header(has && !settingUp);

  if (!has) { view("setup"); step(1); return; }
  if (settingUp && unlocked) { view("setup"); $("code1").textContent = pendingCode; step(2); return; }
  if (!unlocked) {
    view("login");
    const left = await lockoutLeft();
    if (left) countdown(left); else $("pw").focus();
    return;
  }

  const d = await chrome.storage.local.get(
    ["words", "sites", "aiEnabled", "geminiKey", "geminiModels", "lockMinutes"]);
  draft = (await chrome.storage.session.get("draft")).draft || {};

  lists = { words: d.words || [], sites: d.sites || [] };
  $("wordin").value = draft.word || "";
  $("sitein").value = draft.site || "";
  renderChips();

  $("aienabled").checked = !!d.aiEnabled;
  $("apikey").value = draft.key || "";
  $("apikey").placeholder = d.geminiKey ? "Key saved. Leave blank to keep it." : "AIza...";
  $("models").value = draft.models || (d.geminiModels?.length ? d.geminiModels : DEFAULT_MODELS).join("\n");
  $("lockmin").value = String(d.lockMinutes || 10);
  const until = await isUnlockedUntil();
  $("until").textContent = "Unlocked until " +
    new Date(until).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  view("settings");
  tab(draft.tab || "t-block");
}
const guard = async () => { if (await isUnlocked()) return true; load(); return false; };

/* ---------- setup ---------- */
$("showpw").onchange = (e) => { $("pw1").type = $("pw2").type = e.target.checked ? "text" : "password"; };
$("next1").onclick = async () => {
  const problem = passwordProblem($("pw1").value);
  if (problem) return ($("m1").textContent = problem);
  if ($("pw1").value !== $("pw2").value) return ($("m1").textContent = "The passwords do not match.");
  $("m1").textContent = "";
  await setPassword($("pw1").value);
  const code = await newRecoveryCode();
  await unlock();
  // Kept in memory so the code is not lost if the popup closes
  await chrome.storage.session.set({ step: 2, pendingCode: code });
  $("code1").textContent = code;
  step(2);
};
$("saved").onchange = (e) => ($("next2").disabled = !e.target.checked);
$("next2").onclick = async () => {
  await chrome.storage.session.remove(["step", "pendingCode"]);
  chrome.action.setBadgeText({ text: "" });
  await load();
  toast("You are protected. Turn on the AI check in the AI tab.");
};

/* ---------- login ---------- */
async function doLogin() {
  const r = await login($("pw").value);
  $("pw").value = "";
  if (r.ok) { await unlock(); $("m2").textContent = ""; load(); }
  else if (r.wait) countdown(r.wait);
  else $("m2").textContent = failText(r);
}
$("loginbtn").onclick = doLogin;
$("pw").addEventListener("keydown", (e) => { if (e.key === "Enter") doLogin(); });
$("forgot").onclick = () => $("resetbox").classList.toggle("hide");
$("resetbtn").onclick = async () => {
  const problem = passwordProblem($("rpw").value);
  if (problem) return ($("m3").textContent = problem);
  const r = await resetWithRecovery($("rc").value, $("rpw").value);
  if (!r.ok) return ($("m3").textContent = failText(r));
  await unlock();
  await load();
  tab("t-sec");
  $("code2").textContent = r.code;
  $("box2").classList.remove("hide");
  toast("Password reset. Save the new recovery code.");
};

/* ---------- blocking: words and websites ---------- */
const GLOBE = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18"/></svg>';
const BOXES = { words: "wordchips", sites: "sitechips" };

function renderChips() {
  ["words", "sites"].forEach((type) => {
    const box = $(BOXES[type]);
    box.innerHTML = "";
    if (!lists[type].length) {
      const e = document.createElement("div");
      e.className = "hint";
      e.textContent = "Nothing added yet.";
      box.appendChild(e);
    }
    lists[type].forEach((v) => {
      const c = document.createElement("span");
      c.className = "chip";
      if (type === "sites") c.insertAdjacentHTML("beforeend", GLOBE);
      c.appendChild(document.createTextNode(v));
      const x = document.createElement("button");
      x.textContent = "×";
      x.title = "Remove";
      x.setAttribute("aria-label", "Remove " + v);
      x.onclick = async () => {
        if (!(await guard())) return;
        lists[type] = lists[type].filter((i) => i !== v);
        await persistLists();
        renderChips();
      };
      c.appendChild(x);
      box.appendChild(c);
    });
  });
  $("builtin").textContent =
    `${DEFAULT_WORDS.length} words and ${DEFAULT_SITES.length} websites are already blocked.`;
}
const persistLists = () => chrome.storage.local.set({ words: lists.words, sites: lists.sites });

async function addItem(type, inputId, draftKey) {
  if (!(await guard())) return;
  let v = $(inputId).value.trim().toLowerCase();
  if (!v) return;
  if (type === "sites") {
    // accepts https://www.example.com/page and keeps just example.com
    v = v.replace(/^[a-z]+:\/\//, "").replace(/^www\./, "").split(/[/?#]/)[0];
    if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(v)) return toast("Enter a site like example.com", true);
  } else if (v.length < 2) {
    return toast("That word is too short", true);
  }
  if (lists[type].includes(v)) return toast("Already added", true);
  lists[type].push(v);
  await persistLists();
  $(inputId).value = "";
  setDraft({ [draftKey]: "" });
  renderChips();
}
[["words", "wordin", "wordadd", "word"], ["sites", "sitein", "siteadd", "site"]].forEach(
  ([type, inputId, btnId, draftKey]) => {
    $(btnId).onclick = () => addItem(type, inputId, draftKey);
    $(inputId).addEventListener("keydown", (e) => { if (e.key === "Enter") addItem(type, inputId, draftKey); });
    $(inputId).addEventListener("input", () => setDraft({ [draftKey]: $(inputId).value }));
  });

/* ---------- AI tab ---------- */
const modelList = () => {
  const list = $("models").value.split("\n").map((x) => x.trim()).filter(Boolean);
  return list.length ? list : DEFAULT_MODELS;
};
async function saveAi() {
  if (!(await guard())) return;
  const typed = $("apikey").value.trim();
  const { geminiKey } = await chrome.storage.local.get("geminiKey");
  const want = $("aienabled").checked;
  if (want && !(typed || geminiKey)) {
    $("aienabled").checked = false;
    return toast("Add your API key first", true);
  }
  const data = { aiEnabled: want, geminiModels: modelList() };
  if (typed) data.geminiKey = typed;
  await chrome.storage.local.set(data);
  setDraft({ key: "", models: "" });
  $("apikey").value = "";
  $("apikey").placeholder = "Key saved. Leave blank to keep it.";
  await header(true);
  toast("Saved");
}
$("aienabled").onchange = saveAi;
$("saveai").onclick = saveAi;
$("apikey").addEventListener("input", () => setDraft({ key: $("apikey").value }));
$("models").addEventListener("input", () => setDraft({ models: $("models").value }));

$("testai").onclick = async () => {
  if (!(await guard())) return;
  const { geminiKey } = await chrome.storage.local.get("geminiKey");
  const key = $("apikey").value.trim() || geminiKey;
  if (!key) return toast("Enter an API key first", true);
  const out = $("testout");
  out.innerHTML = "";
  for (const model of modelList()) {
    const row = document.createElement("div");
    row.textContent = "… " + model;
    out.appendChild(row);
    try {
      const res = await geminiCall(key, model,
        { contents: [{ role: "user", parts: [{ text: "Reply with the word OK" }] }] });
      row.className = res.ok ? "ok" : "bad";
      row.textContent = (res.ok ? "✓ " : "✗ ") + model + (res.ok ? "" : ` (${res.status})`);
    } catch {
      row.className = "bad";
      row.textContent = "✗ " + model + " (no answer)";
    }
  }
};

/* ---------- security tab ---------- */
$("changebtn").onclick = async () => {
  if (!(await guard())) return;
  const pw = $("changepw").value;
  const problem = passwordProblem(pw);
  if (problem) return toast(problem, true);
  const r = await withAuth("Change password", (v) => changePassword(v, pw));
  if (!r) return;
  $("changepw").value = "";
  resetMeters();
  $("pwacc").open = false;
  if (r.code) { $("code2").textContent = r.code; $("box2").classList.remove("hide"); }
  toast(r.code ? "Password changed. Save your new recovery code." : "Password changed");
};
$("newcode").onclick = async () => {
  if (!(await guard())) return;
  const r = await withAuth("Make a new recovery code", regenerateCode);
  if (!r) return;
  $("code2").textContent = r.code;
  $("box2").classList.remove("hide");
  toast("Save this code now. It is shown once.");
};
$("lockmin").onchange = async () => {
  if (!(await guard())) return;
  await chrome.storage.local.set({ lockMinutes: Number($("lockmin").value) });
  toast("Saved");
};
$("lockbtn").onclick = async () => { await lock(); load(); };

load();
