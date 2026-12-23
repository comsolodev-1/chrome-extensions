import { login, unlock, fmtTime, addEye } from "./common.js";

const pw = document.getElementById("pw");
const msg = document.getElementById("msg");
addEye(pw);

async function go() {
  const r = await login(pw.value);
  if (r.ok) {
    await unlock();
    await chrome.tabs.create({ url: "chrome://extensions" });
    const tab = await chrome.tabs.getCurrent();
    chrome.tabs.remove(tab.id);
  } else {
    msg.textContent = r.wait
      ? `Too many tries. Try again in ${fmtTime(r.wait)}.`
      : `Wrong password. ${r.left} tries left.`;
    pw.value = "";
  }
}
document.getElementById("go").onclick = go;
pw.addEventListener("keydown", (e) => { if (e.key === "Enter") go(); });
