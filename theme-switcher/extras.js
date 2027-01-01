// Frame, greeting popup and loading animation. Called by content.js.
let lastKey;

function addExtras(layer, theme, key, opts) {
  const { frame = true, greet = true, loader = true, message = "" } = opts;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const color = theme.accent || "#6c5ce7";
  const el = (css, text = "") => {
    const node = document.createElement("div");
    node.style.cssText = "position:fixed;z-index:2147483647;pointer-events:none;" + css;
    node.textContent = text;
    layer.append(node);
    return node;
  };

  if (frame) {
    el(`inset:0;border:7px double ${color};border-radius:18px;box-shadow:inset 0 0 0 2px ${color}55`);
    ["top:8px;left:8px", "top:8px;right:8px", "bottom:8px;left:8px", "bottom:8px;right:8px"]
      .forEach((corner, i) => {
        const c = el(`${corner};font-size:34px;line-height:1`, theme.particles[i % theme.particles.length]);
        if (!still) c.animate({ rotate: ["-12deg", "12deg"] },
          { duration: 1600, iterations: Infinity, direction: "alternate", easing: "ease-in-out" });
      });
  }

  if (loader && !still && key !== lastKey) {
    const veil = el("inset:0;display:grid;place-items:center;background:#0008");
    const spin = document.createElement("span");
    spin.textContent = theme.particles[0];
    spin.style.fontSize = "72px";
    veil.append(spin);
    spin.animate({ rotate: ["0deg", "360deg"], scale: [0.6, 1.3] }, { duration: 1100 });
    veil.animate({ opacity: [1, 1, 0] }, { duration: 1100, fill: "forwards" })
      .finished.then(() => veil.remove());
  }
  lastKey = key;

  const text = message || theme.hello || `Enjoy your ${theme.name} day!`;
  const seen = `ss-greeted:${key}:${text}`;
  try { if (!greet || sessionStorage.getItem(seen)) return; sessionStorage.setItem(seen, "1"); } catch {}
  const card = el(`right:24px;bottom:56px;max-width:260px;padding:14px 16px;border:3px solid ${color};
    border-radius:16px;background:#fff;color:#222;font:600 15px system-ui,sans-serif;
    box-shadow:0 8px 30px #0004;pointer-events:auto`, `${theme.particles[0]} ${text} `);
  const close = document.createElement("button");
  close.textContent = "✕";
  close.setAttribute("aria-label", "Close");
  close.style.cssText = "border:0;background:none;color:#222;cursor:pointer;font-size:14px";
  close.onclick = () => card.remove();
  card.append(close);
  if (!still) card.animate({ translate: ["0 60px", "0 0"], opacity: [0, 1] }, { duration: 500, easing: "ease-out" });
  setTimeout(() => card.remove(), 7000);
}
