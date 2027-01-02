// Opens the panel on the first click on a page, only if this site is switched on
let on = false;
const alive = () => !!globalThis.chrome?.runtime?.id; // false once the extension was reloaded or removed
const read = async () => {
  if (!alive()) return;
  try { on = ((await chrome.storage.local.get("sites")).sites || []).includes(location.origin); } catch {}
};
const open = e => {
  if (!on || !e.isTrusted) return;
  removeEventListener("pointerdown", open, true);
  if (alive()) chrome.runtime.sendMessage("open-panel").catch(() => {});
};
read().then(() => addEventListener("pointerdown", open, true));
chrome.storage.onChanged.addListener(changes => { if (changes.sites) read(); });
