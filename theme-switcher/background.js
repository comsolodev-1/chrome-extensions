// Add the theme scripts to tabs that were open before install or reload.
chrome.runtime.onInstalled.addListener(async () => {
  const tabs = await chrome.tabs.query({ url: ["http://*/*", "https://*/*"] });
  for (const tab of tabs) {
    chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["themes.js", "extras.js", "detect.js", "content.js"] })
      .catch(() => {}); // Chrome blocks some pages, such as the Web Store
  }
});
