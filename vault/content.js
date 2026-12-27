// Notices a login being submitted and hands it to the extension. Nothing is added to the page.
let last = '';
function grab() {
  const inputs = [...document.querySelectorAll('input')].filter(i => i.offsetParent !== null);
  const p = inputs.filter(i => i.type === 'password' && i.value).pop(); // last = new password on change forms
  const before = p ? inputs.slice(0, inputs.indexOf(p)) : inputs;
  const u = before.reverse().find(i => i.value &&
    (p ? ['text', 'email', 'tel'].includes(i.type) : i.type === 'email' || i.autocomplete.includes('username')));
  if (!p && !u) return;
  const msg = { type: 'login', user: u?.value.trim() || '', pass: p?.value || '' };
  const sig = JSON.stringify(msg);
  if (sig === last) return;
  last = sig;
  chrome.runtime.sendMessage(msg).catch(() => {});
}
addEventListener('submit', e => e.isTrusted && grab(), true);
addEventListener('click', e => e.isTrusted && e.target.closest?.('button, input[type=submit], [role=button]') && grab(), true);
addEventListener('keydown', e => e.isTrusted && e.key === 'Enter' && e.target.matches?.('input') && grab(), true);
