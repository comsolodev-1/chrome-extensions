// Opens the panel on the first click on a page, unless this site is switched off
let off = true;
const read = () => chrome.storage.local.get("off").then(s => { off = (s.off || []).includes(location.origin); });
const open = e => {
  if (off || !e.isTrusted) return;
  removeEventListener("pointerdown", open, true);
  chrome.runtime.sendMessage("open-panel");
};
read().then(() => addEventListener("pointerdown", open, true));
chrome.storage.onChanged.addListener(changes => { if (changes.off) read(); });
