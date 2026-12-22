import { checkPassword, unlock } from "./common.js";

const pw = document.getElementById("pw");
const msg = document.getElementById("msg");

async function go() {
  if (await checkPassword(pw.value)) {
    await unlock(5);
    await chrome.tabs.create({ url: "chrome://extensions" });
    const tab = await chrome.tabs.getCurrent();
    chrome.tabs.remove(tab.id);
  } else {
    msg.textContent = "Wrong password.";
    pw.value = "";
  }
}

document.getElementById("go").onclick = go;
pw.addEventListener("keydown", (e) => { if (e.key === "Enter") go(); });
