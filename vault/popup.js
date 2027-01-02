import { deriveKey, seal, open, exportKey, importKey, generate, unb64 } from './crypto.js';

const $ = id => document.getElementById(id);
const LOCK_MINUTES = 5;
let key, salt, entries = [], editingId = null;

const say = text => { $('msg').textContent = text; };
const show = view => {
  for (const v of ['auth', 'list', 'edit']) $(v).hidden = v !== view;
  $('lock').hidden = view === 'auth';
};
const getVault = async () => (await chrome.storage.local.get('vault')).vault;
const activeTab = async () => (await chrome.tabs.query({ active: true, currentWindow: true }))[0];
const originOf = url => { try { const u = new URL(url); return /^https?:$/.test(u.protocol) ? u.origin : ''; } catch { return ''; } };
const touch = () => chrome.alarms.create('lock', { delayInMinutes: LOCK_MINUTES });

async function save() {
  await chrome.storage.local.set({ vault: await seal(key, salt, entries) });
}
async function lock() {
  await chrome.storage.session.remove('key');
  location.reload();
}
async function start() {
  const vault = await getVault();
  const stored = (await chrome.storage.session.get('key')).key;
  if (vault && stored) {
    salt = unb64(vault.salt);
    key = await importKey(stored);
    entries = await open(key, vault);
    touch();
    return render();
  }
  show('auth');
  $('hint').textContent = vault ? 'Enter your master password to unlock.'
    : 'Create a master password (12+ characters). It cannot be recovered if you forget it.';
  $('authBtn').textContent = vault ? 'Unlock' : 'Create vault';
  $('confirm').hidden = $('restoreRow').hidden = !!vault;
}

$('auth').onsubmit = async e => {
  e.preventDefault();
  const vault = await getVault(), pw = $('master').value;
  if (!vault && (pw.length < 12 || pw !== $('confirm').value)) return say('Use 12+ characters and make both fields match.');
  say('Working…');
  salt = vault ? unb64(vault.salt) : crypto.getRandomValues(new Uint8Array(16));
  key = await deriveKey(pw, salt);
  try { entries = vault ? await open(key, vault) : []; }
  catch { return say('Wrong master password. Try again.'); }
  if (!vault) await save();
  await chrome.storage.session.set({ key: await exportKey(key) });
  touch(); say(''); $('auth').reset(); setEye($('master'), false); setEye($('confirm'), false); render();
};

async function render() {
  show('list');
  await offer();
  const here = originOf((await activeTab())?.url);
  const q = $('search').value.toLowerCase();
  const found = entries.filter(x => (x.url + x.user).toLowerCase().includes(q))
    .sort((a, b) => (b.url === here) - (a.url === here) || a.url.localeCompare(b.url));
  $('items').replaceChildren(...found.map(x => {
    const li = document.createElement('li'), row = document.createElement('div');
    const reused = entries.some(y => y.id !== x.id && y.pass === x.pass);
    const add = (tag, text) => li.appendChild(Object.assign(document.createElement(tag), { textContent: text }));
    const host = new URL(x.url).host;
    li.dataset.letter = host.replace(/^www\./, '')[0].toUpperCase();
    add('strong', host);
    add('small', x.user || '(no username)');
    if (reused) { add('em', '⚠ Reused password').style.gridColumn = '2'; }
    row.className = 'row';
    const btn = (label, fn) => {
      const b = document.createElement('button');
      setIcon(b, label);
      b.onclick = () => { touch(); fn(); };
      row.append(b);
    };
    if (x.url === here) btn('Fill', () => fill(x));
    btn('User', () => copy(x.user, 'Username copied.'));
    btn('Password', () => copy(x.pass, 'Password copied. Clear your clipboard after pasting.'));
    btn('Edit', () => editEntry(x));
    btn('Delete', async () => {
      const b = row.lastChild;
      if (b.textContent !== 'Confirm') return void (b.textContent = 'Confirm');
      entries = entries.filter(y => y.id !== x.id); await save(); render();
    });
    li.append(row);
    return li;
  }));
  if (!found.length) $('items').textContent = entries.length ? 'No matches.' : 'No logins yet. Add one below.';
}
async function dropOffer() {
  await chrome.storage.session.remove('pending');
  await chrome.action.setBadgeText({ text: '' });
  $('offer').hidden = true;
}
async function offer() {
  const { pending: p } = await chrome.storage.session.get('pending');
  $('offer').hidden = !p;
  if (!p) return;
  const same = entries.filter(x => x.url === p.url);
  const old = same.find(x => x.user === p.user) || (!p.user && same.length === 1 ? same[0] : null);
  if (old?.pass === p.pass) return dropOffer(); // already saved
  const host = new URL(p.url).host, who = old?.user || p.user || 'this login';
  $('offerText').textContent = old ? `Update the password for ${who} on ${host}?` : `Save ${who} for ${host}?`;
  $('accept').textContent = old ? 'Update' : 'Save';
  $('accept').onclick = async () => {
    const item = { id: old?.id || crypto.randomUUID(), url: p.url, user: old?.user || p.user, pass: p.pass };
    entries = [...entries.filter(x => x.id !== item.id), item];
    await save(); await dropOffer(); touch(); say('Saved.'); render();
  };
  $('later').onclick = dropOffer;
  $('never').onclick = async () => {
    const { never = [] } = await chrome.storage.local.get('never');
    await chrome.storage.local.set({ never: [...never, p.url] });
    await dropOffer();
  };
}
const ICONS = {
  Fill: '<path d="M15 3h4a2 2 0 012 2v14a2 2 0 01-2 2h-4M10 17l5-5-5-5M15 12H3"/>',
  User: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>',
  Password: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M16 7l3 3"/>',
  Edit: '<path d="M4 20h4L19 9l-4-4L4 16v4zM13 7l4 4"/>',
  Delete: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/>',
  Lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 018 0v4"/>',
  Generate: '<path d="M20 11a8 8 0 00-14-4L4 9M4 4v5h5M4 13a8 8 0 0014 4l2-2M20 20v-5h-5"/>',
};
const TIPS = { Fill: 'Fill login', User: 'Copy username', Password: 'Copy password', Edit: 'Edit',
  Delete: 'Delete', Lock: 'Lock vault', Generate: 'Generate password' };
function setIcon(button, name) {
  button.innerHTML = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;
  button.title = TIPS[name];
  button.setAttribute('aria-label', TIPS[name]);
}
async function copy(text, note) { await navigator.clipboard.writeText(text); say(note); }

function editEntry(x = {}) {
  editingId = x.id || null;
  $('url').value = x.url || ''; $('user').value = x.user || ''; $('pass').value = x.pass || '';
  setEye($('pass'), false); say(''); show('edit');
}

// Runs inside the web page, so it must be self-contained.
function pageLogin(origin, user, pass) {
  if (location.origin !== origin) return null;
  const visible = el => el.offsetParent !== null && !el.disabled && !el.readOnly;
  const inputs = [...document.querySelectorAll('input')].filter(visible);
  const p = inputs.find(i => i.type === 'password');
  const isUser = i => ['text', 'email', 'tel'].includes(i.type);
  const u = p ? inputs.slice(0, inputs.indexOf(p)).reverse().find(isUser)
    : inputs.find(i => i.type === 'email' || i.autocomplete.includes('username'));
  if (pass === undefined) return { user: u?.value || '', pass: p?.value || '' };
  const set = (el, value) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  };
  if (u && user) set(u, user);
  if (p) set(p, pass);
  return !!(u || p);
}
async function inPage(args) {
  const tab = await activeTab();
  const [r] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: pageLogin, args });
  return r?.result;
}
async function fill(x) {
  try { say(await inPage([x.url, x.user, x.pass]) ? 'Filled.' : 'No login fields found on this page.'); }
  catch { say('Chrome does not allow filling on this page.'); }
}
$('capture').onclick = async () => {
  const url = originOf((await activeTab())?.url);
  if (!url) return say('Open a website first.');
  let got;
  try { got = await inPage([url]); } catch { return say('Chrome does not allow reading this page.'); }
  const old = entries.find(x => x.url === url && x.user === got?.user);
  editEntry({ ...old, url, user: got?.user, pass: got?.pass || old?.pass });
  if (!got?.pass) say('Type your password on the page first, or enter it here.');
};

$('edit').onsubmit = async e => {
  e.preventDefault();
  const url = originOf($('url').value);
  if (!url) return say('Enter a web address starting with https://');
  const item = { id: editingId || crypto.randomUUID(), url, user: $('user').value.trim(), pass: $('pass').value };
  entries = [...entries.filter(x => x.id !== item.id), item];
  await save(); touch(); say('Saved.'); render();
};
$('add').onclick = async () => editEntry({ url: originOf((await activeTab())?.url) });
$('cancel').onclick = () => { say(''); render(); };
$('gen').onclick = () => { $('pass').value = generate(); setEye($('pass'), true); };
$('search').oninput = render;
$('lock').onclick = lock;
$('export').onclick = async () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(await getVault())], { type: 'application/json' }));
  a.download = 'strongbox-backup.json'; a.click();
};
$('restore').onchange = async e => {
  try {
    const v = JSON.parse(await e.target.files[0].text());
    if (![v.salt, v.iv, v.data].every(s => typeof s === 'string')) throw new Error();
    await chrome.storage.local.set({ vault: v });
    await start(); say('Backup restored. Unlock it with its master password.');
  } catch { say('That file is not a Strongbox backup.'); }
};
// Eye toggles for every password field.
function setEye(input, visible) {
  input.type = visible ? 'text' : 'password';
  const b = input.nextElementSibling;
  b.setAttribute('aria-pressed', visible);
  b.title = visible ? 'Hide password' : 'Show password';
  b.setAttribute('aria-label', b.title);
}
for (const input of document.querySelectorAll('input[type=password]')) {
  const wrap = document.createElement('div'), b = document.createElement('button');
  wrap.className = 'pw';
  b.type = 'button'; b.className = 'eye';
  b.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/><path class="slash" d="M4 4l16 16"/></svg>';
  b.onclick = () => setEye(input, input.type === 'password');
  input.before(wrap);
  wrap.append(input, b);
  setEye(input, false);
}
setIcon($('lock'), 'Lock');
setIcon($('gen'), 'Generate');
start();
