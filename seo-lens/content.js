// Opens the panel on the first click on a page, only if this site is switched on
let on = false;
const read = () => chrome.storage.local.get("sites").then(s => { on = (s.sites || []).includes(location.origin); });
const open = e => {
  if (!on || !e.isTrusted) return;
  removeEventListener("pointerdown", open, true);
  chrome.runtime.sendMessage("open-panel");
};
read().then(() => addEventListener("pointerdown", open, true));
chrome.storage.onChanged.addListener(changes => { if (changes.sites) read(); });
