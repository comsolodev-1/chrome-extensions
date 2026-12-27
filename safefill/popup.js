const FIELDS = {firstName:'First name', middleName:'Middle name', lastName:'Last name', suffix:'Suffix',
  email:'Email', phone:'Mobile number', birthdate:'Birthdate', address:'Street address', barangay:'Barangay',
  city:'City', province:'Province', zip:'ZIP code', country:'Country', company:'Company', jobTitle:'Job title'};
const $ = id => document.getElementById(id);
const say = t => $('msg').textContent = t;
let profile = {}, tabId;

function row(label, ...nodes) {
  const r = document.createElement('label'), s = document.createElement('span');
  r.className = 'row'; s.textContent = label; r.append(s, ...nodes);
  return r;
}

chrome.storage.local.get('profile').then(d => {
  profile = d.profile || {};
  for (const [key, label] of Object.entries(FIELDS)) {
    const i = document.createElement('input');
    i.type = key === 'birthdate' ? 'date' : 'text';
    i.value = profile[key] || '';
    i.oninput = () => { profile[key] = i.value.trim(); chrome.storage.local.set({profile}); reset(); };
    $('profile').append(row(label, i));
  }
});

function reset() { $('preview').replaceChildren(); $('fill').hidden = true; }

async function run(method, arg) {
  const [tab] = await chrome.tabs.query({active: true, currentWindow: true});
  tabId = tab.id;
  await chrome.scripting.executeScript({target: {tabId}, files: ['filler.js']});
  const [res] = await chrome.scripting.executeScript({
    target: {tabId}, func: (m, a) => window.safeFill[m](a), args: [method, arg]});
  return res.result;
}
const guard = fn => () => fn().catch(() => say('Chrome does not allow filling on this page.'));

$('scan').onclick = guard(async () => {
  reset();
  const {matches, host, secure} = await run('scan', profile);
  say((secure ? '' : 'Warning: this connection is not encrypted. ') +
    (matches.length ? `Review before filling on ${host}:` : `No empty fields matched on ${host}. Check that your details are saved.`));
  for (const m of matches) {
    const box = document.createElement('input'), v = document.createElement('b');
    box.type = 'checkbox'; box.checked = secure; box.value = m.id; v.textContent = m.value;
    $('preview').append(row(m.label, box, v));
  }
  $('fill').hidden = !matches.length;
});

$('fill').onclick = guard(async () => {
  const ids = [...$('preview').querySelectorAll('input:checked')].map(b => +b.value);
  const n = await run('fill', ids);
  reset(); say(`Filled ${n} field(s). Look them over, then submit yourself.`);
});
$('undo').onclick = guard(async () => say(`Cleared ${await run('undo')} field(s).`));
$('clear').onclick = async () => { await chrome.storage.local.remove('profile'); location.reload(); };
