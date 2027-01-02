async function run(force) {
  const result = await chrome.runtime.sendMessage({
    type: 'scan', force,
    text: (document.body?.innerText || '').slice(0, 5000),
    hasPassword: !!document.querySelector('input[type="password"]')
  });
  document.getElementById('spg-banner')?.remove();
  if (result && result.level !== 'safe') banner(result);
  return result;
}

function banner(r) {
  const host = document.createElement('div');
  host.id = 'spg-banner';
  const root = host.attachShadow({ mode: 'closed' });
  const box = document.createElement('div');
  box.style.cssText = `position:fixed;inset:0 0 auto;z-index:2147483647;padding:14px 18px;color:#fff;font:15px/1.4 system-ui;
    display:flex;gap:16px;align-items:center;justify-content:space-between;background:linear-gradient(135deg,${r.level === 'danger' ? '#991b1b,#e11d48' : '#92400e,#b45309'});box-shadow:0 6px 24px #0006`;
  const text = document.createElement('span');
  text.textContent = (r.level === 'danger' ? 'Likely scam. Do not enter passwords or OTPs. ' : 'Be careful on this page. ') + r.reasons.join(' ');
  const close = document.createElement('button');
  close.textContent = 'Dismiss';
  close.style.cssText = 'padding:8px 14px;cursor:pointer;border:0;border-radius:10px;background:#fff;color:#181a35;font:600 14px system-ui';
  close.onclick = () => host.remove();
  box.append(text, close);
  root.append(box);
  document.documentElement.append(host);
}

chrome.runtime.onMessage.addListener((msg, _s, reply) => {
  if (msg.type === 'rescan') { run(msg.force).then(reply); return true; }
});
run(false);
