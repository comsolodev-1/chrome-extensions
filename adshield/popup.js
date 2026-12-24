const $ = (id) => document.getElementById(id);
let host = '';
let tabId = null;

async function render() {
  const s = await chrome.storage.local.get(['enabled', 'whitelist', 'total', 'aiEnabled', 'apiKey', 'aiStatus']);
  const { enabled = true, whitelist = [], total = 0, aiEnabled = false, safeSites = [] } = s;
  const isSafe = safeSites.some(d => host === d || host.endsWith('.' + d));
  $('safeNote').style.display = isSafe ? 'block' : 'none';
  $('enabled').checked = enabled;
  $('total').textContent = total;
  $('host').textContent = host || 'No site';
  const off = whitelist.includes(host);
  $('site').textContent = off ? 'Enable on this site' : 'Disable on this site';
  $('site').className = off ? '' : 'off';
  $('site').disabled = !host || isSafe;
  $('aiEnabled').checked = aiEnabled;
  $('aiBox').style.display = aiEnabled ? 'block' : 'none';
  $('aiStatus').textContent = !s.apiKey ? 'Add your API key' : (s.aiStatus || 'Ready');
}

chrome.tabs.query({ active: true, currentWindow: true }).then(([tab]) => {
  tabId = tab && tab.id;
  try {
    const u = new URL(tab.url);
    if (u.protocol.startsWith('http')) host = u.hostname.replace(/^www\./, '');
  } catch (e) {}
  render();
});

chrome.storage.onChanged.addListener(render);

$('enabled').addEventListener('change', async (e) => {
  await chrome.storage.local.set({ enabled: e.target.checked });
});

$('site').addEventListener('click', async () => {
  const { whitelist = [] } = await chrome.storage.local.get('whitelist');
  const next = whitelist.includes(host) ? whitelist.filter(h => h !== host) : [...whitelist, host];
  await chrome.storage.local.set({ whitelist: next });
  setTimeout(() => chrome.tabs.reload(tabId), 300);
});

$('aiEnabled').addEventListener('change', async (e) => {
  await chrome.storage.local.set({ aiEnabled: e.target.checked });
});

$('saveKey').addEventListener('click', async () => {
  const key = $('apiKey').value.trim();
  if (!key) return;
  await chrome.storage.local.set({ apiKey: key, aiStatus: 'Key saved' });
  $('apiKey').value = '';
});

$('restore').addEventListener('click', () => {
  if (tabId != null) chrome.tabs.sendMessage(tabId, { type: 'ab-restore' }).catch(() => {});
});
