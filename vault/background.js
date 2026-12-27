// Auto-lock: forget the key when the timer fires.
chrome.alarms.onAlarm.addListener(a => {
  if (a.name === 'lock') chrome.storage.session.remove('key');
});
