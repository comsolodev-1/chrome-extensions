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
  const s = await chrome.storage.local.get(['ai', 'model', 'key', 'theme']);
  $('ai').checked = !!s.ai;
  if (s.model) $('model').value = s.model;
  showKey(!!s.key);
  $('theme').value = s.theme || 'auto';
  applyTheme();
  const saved = (await chrome.storage.session.get('tab' + tab.id))['tab' + tab.id];
  saved ? show(saved) : rescan(false);
})();

$('ai').onchange = () => chrome.storage.local.set({ ai: $('ai').checked });
$('model').onchange = () => chrome.storage.local.set({ model: $('model').value });

function showKey(saved) {
  $('keySaved').hidden = !saved;
  $('keyEntry').hidden = saved;
  $('key').value = '';
  $('key').type = 'password';
}
$('eye').onclick = () => { $('key').type = $('key').type === 'password' ? 'text' : 'password'; };
$('change').onclick = () => { showKey(false); $('keyMsg').textContent = ''; $('key').focus(); };
$('save').onclick = async () => {
  const key = $('key').value.trim();
  if (!key) { $('keyMsg').textContent = 'Paste a key first.'; return; }
  $('keyMsg').textContent = 'Checking key…';
  try {
    const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models', { headers: { 'x-goog-api-key': key } });
    if (!res.ok) { $('keyMsg').textContent = `Key not accepted (error ${res.status}).`; return; }
  } catch { $('keyMsg').textContent = 'Could not check the key. Check your connection.'; return; }
  await chrome.storage.local.set({ key });
  showKey(true);
  $('keyMsg').textContent = '';
};
$('check').onclick = async () => {
  $('verdict').textContent = 'Checking…';
  rescan(true);
};
$('trust').onclick = async () => {
  const { trusted = [] } = await chrome.storage.local.get('trusted');
  if (host && !trusted.includes(host)) await chrome.storage.local.set({ trusted: [...trusted, host] });
  rescan(false);
};

const darkMode = matchMedia('(prefers-color-scheme: dark)');
function applyTheme() {
  const t = $('theme').value;
  document.documentElement.dataset.theme = t === 'auto' ? (darkMode.matches ? 'dark' : 'light') : t;
}
darkMode.onchange = applyTheme;
$('theme').onchange = () => { applyTheme(); chrome.storage.local.set({ theme: $('theme').value }); };
