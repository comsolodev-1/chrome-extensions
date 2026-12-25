const $ = id => document.getElementById(id);
let tab, host;

function show(r) {
  if (!r) {
    $('verdict').textContent = 'Not checked';
    $('reasons').textContent = 'Reload the page, then open this again.';
    return;
  }
  $('head').className = r.level;
  $('verdict').textContent = { safe: 'No warning signs', caution: 'Be careful', danger: 'Likely scam' }[r.level];
  $('reasons').replaceChildren(...[...r.reasons, r.note].filter(Boolean).map(t => {
    const li = document.createElement('li'); li.textContent = t; return li;
  }));
}

const rescan = force => chrome.tabs.sendMessage(tab.id, { type: 'rescan', force }).then(show, () => show(null));

(async () => {
  [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  host = tab.url?.startsWith('http') ? new URL(tab.url).hostname : '';
  $('site').textContent = host;
  const s = await chrome.storage.local.get(['ai', 'model', 'key']);
  $('ai').checked = !!s.ai;
  if (s.model) $('model').value = s.model;
  $('key').value = s.key || '';
  const saved = (await chrome.storage.session.get('tab' + tab.id))['tab' + tab.id];
  saved ? show(saved) : rescan(false);
})();

$('ai').onchange = () => chrome.storage.local.set({ ai: $('ai').checked });
$('model').onchange = () => chrome.storage.local.set({ model: $('model').value });
$('key').onchange = () => chrome.storage.local.set({ key: $('key').value.trim() });
$('check').onclick = async () => {
  $('verdict').textContent = 'Checking…';
  await chrome.storage.local.set({ key: $('key').value.trim() });
  rescan(true);
};
$('trust').onclick = async () => {
  const { trusted = [] } = await chrome.storage.local.get('trusted');
  if (host && !trusted.includes(host)) await chrome.storage.local.set({ trusted: [...trusted, host] });
  rescan(false);
};
