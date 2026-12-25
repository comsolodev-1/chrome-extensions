const $ = (id) => document.getElementById(id);
const GEMINI = 'https://generativelanguage.googleapis.com/v1beta';
const ui = { host: '', tabId: null, changingKey: false };

async function render() {
  const s = await chrome.storage.local.get(['enabled', 'whitelist', 'total', 'aiEnabled', 'aiKeySet',
    'aiStatus', 'aiModel', 'aiModels', 'safeSites']);
  const { enabled = true, whitelist = [], total = 0, aiEnabled = false, aiKeySet = false, safeSites = [] } = s;

  const isSafe = !!ui.host && safeSites.some(d => ui.host === d || ui.host.endsWith('.' + d));
  const paused = whitelist.includes(ui.host);

  $('enabled').checked = enabled;
  $('statusLine').textContent = enabled ? 'Blocking ads and popups' : 'Turned off everywhere';
  $('total').textContent = total;
  $('host').textContent = ui.host || 'This page can\u2019t be changed';

  const chip = $('chip');
  chip.className = 'chip';
  if (!ui.host) { chip.textContent = 'Not a website'; chip.classList.add('paused'); }
  else if (isSafe) { chip.textContent = 'Safe site'; chip.classList.add('safe'); }
  else if (!enabled || paused) { chip.textContent = 'Paused'; chip.classList.add('paused'); }
  else chip.textContent = 'Protected';

  $('safeNote').classList.toggle('hide', !isSafe);
  $('site').classList.toggle('hide', isSafe || !ui.host);
  $('site').textContent = paused ? 'Resume on this site' : 'Pause on this site';
  $('site').className = paused ? 'primary' : '';

  // AI section
  $('aiEnabled').checked = aiEnabled;
  $('aiBody').classList.toggle('hide', !aiEnabled);
  const showForm = aiEnabled && (!aiKeySet || ui.changingKey);
  $('keyForm').classList.toggle('hide', !showForm);
  $('keyOk').classList.toggle('hide', !(aiEnabled && aiKeySet && !ui.changingKey));
  $('cancelKey').classList.toggle('hide', !(aiKeySet && ui.changingKey));
  $('aiStatus').textContent = s.aiStatus || 'Ready';

  const models = s.aiModels && s.aiModels.length ? s.aiModels : ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'];
  const sel = $('model');
  if (sel.options.length !== models.length) {
    sel.innerHTML = '';
    models.forEach(m => sel.add(new Option(m, m)));
  }
  sel.value = s.aiModel && models.includes(s.aiModel) ? s.aiModel : models[0];
}

function showKeyError(text) {
  const el = $('keyMsg');
  el.textContent = text || '';
  el.classList.toggle('hide', !text);
}

chrome.tabs.query({ active: true, currentWindow: true }).then(([tab]) => {
  ui.tabId = tab && tab.id;
  try {
    const u = new URL(tab.url);
    if (u.protocol.startsWith('http')) ui.host = u.hostname.replace(/^www\./, '');
  } catch (e) {}
  render();
});

chrome.storage.onChanged.addListener(render);

$('enabled').addEventListener('change', (e) => chrome.storage.local.set({ enabled: e.target.checked }));

$('site').addEventListener('click', async () => {
  const { whitelist = [] } = await chrome.storage.local.get('whitelist');
  const next = whitelist.includes(ui.host) ? whitelist.filter(h => h !== ui.host) : [...whitelist, ui.host];
  await chrome.storage.local.set({ whitelist: next });
  setTimeout(() => chrome.tabs.reload(ui.tabId), 300);
});

$('aiEnabled').addEventListener('change', (e) => {
  ui.changingKey = false;
  showKeyError('');
  chrome.storage.local.set({ aiEnabled: e.target.checked });
});

async function verifyKey(key) {
  if (key.length < 20) return { ok: false, error: "That doesn't look like a Gemini key." };
  try {
    const r = await fetch(`${GEMINI}/models?pageSize=1`, { headers: { 'x-goog-api-key': key } });
    if (r.ok) return { ok: true };
    if (r.status === 400 || r.status === 401 || r.status === 403) {
      return { ok: false, error: 'Google rejected this key. Check it and try again.' };
    }
    return { ok: false, error: "Couldn't verify the key (error " + r.status + '). Try again.' };
  } catch (e) {
    return { ok: false, error: 'No connection to Google. Check your internet and try again.' };
  }
}

function resetEye() {
  $('apiKey').type = 'password';
  $('eye').textContent = '\u{1F441}';
  $('eye').title = 'Show key';
}

$('eye').addEventListener('click', () => {
  const input = $('apiKey');
  const show = input.type === 'password';
  input.type = show ? 'text' : 'password';
  $('eye').textContent = show ? '\u{1F648}' : '\u{1F441}';
  $('eye').title = show ? 'Hide key' : 'Show key';
});

$('apiKey').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('saveKey').click(); });

$('saveKey').addEventListener('click', async () => {
  const key = $('apiKey').value.replace(/^[\s"']+|[\s"']+$/g, '');
  if (!key) { showKeyError('Paste your key first.'); return; }
  const btn = $('saveKey');
  btn.disabled = true;
  btn.textContent = 'Checking key\u2026';
  showKeyError('');
  const res = await verifyKey(key);
  btn.disabled = false;
  btn.textContent = 'Save key';
  if (res.ok) {
    await chrome.storage.local.set({ geminiKey: key, aiKeySet: true, aiStatus: 'Ready' });
    $('apiKey').value = '';
    resetEye();
    ui.changingKey = false;
    render();
  } else {
    showKeyError(res.error);
  }
});

$('changeKey').addEventListener('click', () => { ui.changingKey = true; showKeyError(''); render(); });
$('cancelKey').addEventListener('click', () => { ui.changingKey = false; $('apiKey').value = ''; resetEye(); showKeyError(''); render(); });
$('removeKey').addEventListener('click', async () => {
  await chrome.storage.local.remove('geminiKey');
  await chrome.storage.local.set({ aiKeySet: false, aiEnabled: false, aiStatus: '' });
  ui.changingKey = false;
  render();
});

$('model').addEventListener('change', (e) => chrome.storage.local.set({ aiModel: e.target.value }));

$('getKey').addEventListener('click', (e) => {
  e.preventDefault();
  chrome.tabs.create({ url: 'https://aistudio.google.com/apikey' });
});

$('restore').addEventListener('click', () => {
  if (ui.tabId != null) chrome.tabs.sendMessage(ui.tabId, { type: 'ab-restore' }).catch(() => {});
});
