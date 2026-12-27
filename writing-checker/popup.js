const $ = id => document.getElementById(id);
const box = $('text');
let issues = [];

function clear() { issues = []; $('list').replaceChildren(); $('status').textContent = ''; }
function save() { localStorage.setItem('draft', box.value); }

// Start with the text selected on the page, otherwise the last draft.
async function start() {
  box.value = localStorage.getItem('draft') || '';
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const [res] = await chrome.scripting.executeScript({
      target: { tabId: tab.id }, func: () => getSelection().toString()
    });
    if (res.result.trim()) { box.value = res.result; save(); }
  } catch (e) { /* Chrome blocks some pages, such as the Web Store */ }
}

function show() {
  $('status').textContent = issues.length ? `Suggestions: ${issues.length}` : 'No issues found.';
  $('list').replaceChildren(...issues.map(m => {
    const li = document.createElement('li');
    const word = document.createElement('b');
    word.textContent = box.value.substr(m.offset, m.length);
    li.append(word, ` : ${m.message}`, document.createElement('br'));
    for (const r of m.replacements.slice(0, 3)) {
      const btn = document.createElement('button');
      btn.textContent = r.value || '(remove)';
      btn.onclick = () => fix(m, r.value);
      li.append(btn);
    }
    const skip = document.createElement('button');
    skip.textContent = 'Always ignore';
    skip.onclick = () => {
      localStorage.setItem('ignored', JSON.stringify([...ignored(), word.textContent.toLowerCase()]));
      run();
    };
    li.append(skip);
    return li;
  }));
}

function fix(m, value) {
  const end = m.offset + m.length;
  box.value = box.value.slice(0, m.offset) + value + box.value.slice(end);
  const shift = value.length - m.length;
  issues = issues.filter(x => x !== m && (x.offset + x.length <= m.offset || x.offset >= end));
  issues.forEach(x => { if (x.offset >= end) x.offset += shift; });
  save(); show(); count();
}

const ignored = () => JSON.parse(localStorage.getItem('ignored') || '[]');
function run() {
  clear();
  if (!box.value.trim()) { $('status').textContent = 'Type some text first.'; return; }
  issues = checkText(box.value, ignored(), mine());
  show();
}
$('check').onclick = run;

const mine = () => JSON.parse(localStorage.getItem('mine') || '{}');
const count = () => {
  $('count').textContent = `Words: ${(box.value.match(/\S+/g) || []).length}, characters: ${box.value.length}`;
};
$('teach').onclick = () => {
  const wrong = $('wrong').value.trim().toLowerCase(), right = $('right').value.trim();
  if (!/^[a-z]+$/.test(wrong) || !right) { $('status').textContent = 'Enter one wrong word (letters only) and its correction.'; return; }
  localStorage.setItem('mine', JSON.stringify({ ...mine(), [wrong]: right }));
  $('wrong').value = $('right').value = '';
  run();
  $('status').textContent += ' Word saved.';
};
$('all').onclick = () => {
  run();
  // Work from the end so earlier positions stay correct.
  for (const m of [...issues].reverse()) {
    box.value = box.value.slice(0, m.offset) + m.replacements[0].value + box.value.slice(m.offset + m.length);
  }
  save(); run(); count();
};

$('copy').onclick = async () => {
  await navigator.clipboard.writeText(box.value);
  $('status').textContent = 'Copied.';
};
box.oninput = () => { clear(); save(); count(); };
start().then(count);
