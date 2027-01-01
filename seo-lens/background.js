// Shows the side panel only on sites switched on in the popup
async function apply(tab) {
  if (!tab?.id || !tab.url) return;
  const { sites = [] } = await chrome.storage.local.get("sites");
  const on = /^https?:/.test(tab.url) && sites.includes(new URL(tab.url).origin);
  await chrome.sidePanel.setOptions({ tabId: tab.id, path: `popup.html?panel&tab=${tab.id}`, enabled: on });
}
const all = async () => {
  await chrome.sidePanel.setOptions({ enabled: false });
  for (const tab of await chrome.tabs.query({})) await apply(tab).catch(() => {});
};
chrome.runtime.onInstalled.addListener(all);
chrome.runtime.onStartup.addListener(all);
chrome.tabs.onUpdated.addListener((id, change, tab) => { if (change.url || change.status === "loading") apply(tab).catch(() => {}); });
chrome.tabs.onActivated.addListener(({ tabId }) => chrome.tabs.get(tabId).then(apply).catch(() => {}));
