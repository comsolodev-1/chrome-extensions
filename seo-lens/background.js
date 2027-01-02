// Each tab gets its own audit panel, allowed only on sites switched on
async function apply(tab) {
  if (!tab?.id || !tab.url) return;
  const { sites = [] } = await chrome.storage.local.get("sites");
  const on = /^https?:/.test(tab.url) && sites.includes(new URL(tab.url).origin);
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

// Closing the panel switches that site off. Remember which site each open panel is for.
const originOf = async tabId => new URL((await chrome.tabs.get(tabId)).url).origin;
chrome.sidePanel.onOpened?.addListener(async ({ tabId }) => {
  if (tabId) await chrome.storage.session.set({ [tabId]: await originOf(tabId) });
});
chrome.sidePanel.onClosed?.addListener(async ({ tabId }) => {
  if (!tabId) return;
  try {
    const tab = await chrome.tabs.get(tabId);
    const origin = (await chrome.storage.session.get(String(tabId)))[tabId];
    // Ignore switching tabs or leaving the site; only a close by the user counts
    if (!tab.active || new URL(tab.url).origin !== origin) return;
    const { sites = [] } = await chrome.storage.local.get("sites");
    await chrome.storage.local.set({ sites: sites.filter(s => s !== origin) });
    await apply(tab);
  } catch {} // the tab itself was closed
});
