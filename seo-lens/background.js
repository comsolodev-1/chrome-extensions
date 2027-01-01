// Each tab gets its own audit panel, allowed unless the site is switched off
async function apply(tab) {
  if (!tab?.id || !tab.url) return;
  const { off = [] } = await chrome.storage.local.get("off");
  const on = /^https?:/.test(tab.url) && !off.includes(new URL(tab.url).origin);
  await chrome.sidePanel.setOptions({ tabId: tab.id, path: `popup.html?tab=${tab.id}`, enabled: on });
}
async function setup() {
  await chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: false });
  for (const tab of await chrome.tabs.query({})) await apply(tab).catch(() => {});
}
chrome.runtime.onInstalled.addListener(setup);
chrome.runtime.onStartup.addListener(setup);
chrome.tabs.onUpdated.addListener((id, change, tab) => { if (change.url || change.status === "loading") apply(tab).catch(() => {}); });
// Sent by content.js on a click; open() must run before anything is awaited
chrome.runtime.onMessage.addListener((msg, sender) => {
  if (msg === "open-panel" && sender.tab) chrome.sidePanel.open({ tabId: sender.tab.id }).catch(() => {});
});
