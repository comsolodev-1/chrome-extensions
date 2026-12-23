const r = new URLSearchParams(location.search).get("r");
const msgs = {
  site: ["Website blocked", "This website is on the blocked list."],
  word: ["Search blocked", "This search contains a blocked word."],
  ai: ["Search blocked", "The AI check flagged this search."]
};
const [title, text] = msgs[r] || ["Blocked", "This is not allowed."];
document.getElementById("title").textContent = title;
document.getElementById("text").textContent = text;
document.getElementById("close").onclick = async () => {
  const tab = await chrome.tabs.getCurrent();
  chrome.tabs.remove(tab.id);
};
