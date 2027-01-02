const $ = id => document.getElementById(id);
let profile = {}, apiKey = '';

const button = (text, onclick) => {
  const b = document.createElement('button');
  b.type = 'button'; b.textContent = text; b.onclick = onclick;
  return b;
};

// Saved values are never written back into the popup.
function show(key, r) {
  const name = document.createElement('span'), state = document.createElement('b');
  name.textContent = FIELDS[key]; state.textContent = profile[key] ? 'Saved, hidden' : 'Not set';
  r.replaceChildren(name, state, button(profile[key] ? 'Change' : 'Add', () => edit(key, r)));
}

function edit(key, r) {
  const name = document.createElement('span'), i = document.createElement('input');
  name.textContent = FIELDS[key];
  i.type = key === 'birthdate' ? 'date' : 'text';
  i.autocomplete = 'off';
  i.setAttribute('aria-label', FIELDS[key]);
  i.placeholder = profile[key] ? 'New value (empty removes)' : 'Type here';
  const save = async () => {
    const value = i.value.trim();
    if (value) profile[key] = value; else delete profile[key];
    await chrome.storage.local.set({profile});
    show(key, r);
  };
  i.onkeydown = e => { if (e.key === 'Enter') save(); };
  r.replaceChildren(name, i, button('Save', save), button('Cancel', () => show(key, r)));
  i.focus();
}

chrome.storage.local.get(['profile', 'apiKey']).then(d => {
  apiKey = d.apiKey || ''; showKey();
  profile = d.profile || {};
  for (const key of Object.keys(FIELDS)) {
    const r = document.createElement('div');
    r.className = 'row'; show(key, r); $('profile').append(r);
  }
});

function showKey() {
  const name = document.createElement('span'), state = document.createElement('b');
  name.textContent = 'Gemini API key'; state.textContent = apiKey ? 'Saved, hidden' : 'Not set';
  const r = document.createElement('div');
  r.className = 'row';
  r.append(name, state, button(apiKey ? 'Change' : 'Add', () => {
    const i = document.createElement('input');
    i.type = 'password'; i.placeholder = 'Paste key (empty removes)';
    i.setAttribute('aria-label', 'Gemini API key');
    r.replaceChildren(name, i, button('Save', async () => {
      apiKey = i.value.trim();
      await chrome.storage.local.set({apiKey});
      showKey();
    }), button('Cancel', showKey));
    i.focus();
  }));
  $('key').replaceChildren(r);
}

$('clear').onclick = async () => {
  if ($('clear').textContent !== 'Click again to erase') { $('clear').textContent = 'Click again to erase'; return; }
  await chrome.storage.local.remove(['profile', 'apiKey']); location.reload();
};
