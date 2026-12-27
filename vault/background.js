const clearPending = async () => {
  await chrome.storage.session.remove('pending');
  await chrome.action.setBadgeText({ text: '' });
};

chrome.alarms.onAlarm.addListener(a => {
  if (a.name === 'lock') chrome.storage.session.remove('key');
  if (a.name === 'pending') clearPending();
});

chrome.runtime.onMessage.addListener((msg, sender) => {
  if (msg.type === 'login' && sender.tab && !sender.tab.incognito) handle(msg, sender);
});

async function handle({ user, pass }, sender) {
  const url = sender.origin; // set by Chrome, not by the page
  const { never = [] } = await chrome.storage.local.get('never');
  if (never.includes(url) || !(await chrome.storage.local.get('vault')).vault) return;
  const slot = 'user' + sender.tab.id;
  // Two-step logins: remember the username until the password page.
  if (!pass) return chrome.storage.session.set({ [slot]: { url, user } });
  const seen = (await chrome.storage.session.get(slot))[slot];
  if (!user && seen?.url === url) user = seen.user;
  await chrome.storage.session.set({ pending: { url, user, pass } });
  await chrome.action.setBadgeBackgroundColor({ color: '#e3b04b' });
  await chrome.action.setBadgeText({ text: '1' });
  chrome.alarms.create('pending', { delayInMinutes: 5 });
}
