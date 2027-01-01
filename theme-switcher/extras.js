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
        c.className = "ss-emoji";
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

  const text = message || theme.hello || `Enjoy your ${theme.name} theme!`;
  const seen = `ss-greeted:${key}:${text}`;
  try { if (!greet || sessionStorage.getItem(seen)) return; sessionStorage.setItem(seen, "1"); } catch {}
  const card = el(`right:24px;bottom:56px;max-width:260px;padding:14px 16px;border:3px solid ${color};
    border-radius:16px;background:#fff;color:#222;font:600 15px system-ui,sans-serif;
    box-shadow:0 8px 30px #0004;pointer-events:auto`, `${theme.particles[0]} ${text} `);
  const close = document.createElement("button");
  close.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  close.setAttribute("aria-label", "Close");
  close.style.cssText = "border:0;background:none;color:#222;cursor:pointer;font-size:14px";
  close.onclick = () => card.remove();
  card.append(close);
  if (!still) card.animate({ translate: ["0 60px", "0 0"], opacity: [0, 1] }, { duration: 500, easing: "ease-out" });
  setTimeout(() => card.remove(), 7000);
}

// Decorate the website's own popups (dialogs and lightboxes).
let popupTimer;

function findPopup() {
  let node = document.elementFromPoint(innerWidth / 2, innerHeight / 2);
  let panel = null;
  for (; node && node !== document.body && node !== document.documentElement; node = node.parentElement) {
    const css = getComputedStyle(node);
    const box = node.getBoundingClientRect();
    const full = box.width >= innerWidth * 0.9 && box.height >= innerHeight * 0.9;
    if (!full && box.width > 200 && css.backgroundColor !== "rgba(0, 0, 0, 0)") panel = node;
    if (panel && ((css.position === "fixed" && full) || node.matches('dialog, [role="dialog"], [aria-modal="true"]')))
      return panel;
  }
  return null;
}

function watchPopups(layer, theme) {
  clearInterval(popupTimer);
  document.querySelectorAll("[data-ss-popup]").forEach(n => n.removeAttribute("data-ss-popup"));
  const color = theme.accent || "#6c5ce7";
  const css = document.createElement("style");
  css.textContent = `[data-ss-popup] { outline: 6px double ${color} !important; outline-offset: 2px;
    box-shadow: 0 0 40px 8px ${color}99 !important; }`;
  layer.append(css);
  const corners = [0, 1].map(i => {
    const c = document.createElement("div");
    c.textContent = theme.particles[i % theme.particles.length];
    c.className = "ss-emoji";
    c.style.cssText = "position:fixed;z-index:2147483647;pointer-events:none;font-size:46px;line-height:1;display:none";
    layer.append(c);
    return c;
  });
  let last = null;
  popupTimer = setInterval(() => {
    const modal = findPopup();
    // Keep the window we already found while it is still showing.
    const panel = modal || (isOpen(last) ? last : findChat());
    const fx = layer.querySelector("#ss-fx");
    if (fx) fx.style.display = modal ? "none" : "";
    if (panel !== last) {
      last?.removeAttribute("data-ss-popup");
      last = panel;
    }
    // Set every time, in case the widget re-renders and drops it.
    panel?.setAttribute("data-ss-popup", "");
    const box = panel?.getBoundingClientRect();
    corners.forEach((c, i) => {
      c.style.display = box ? "block" : "none";
      if (!box) return;
      c.style.left = `${(i ? box.right : box.left) - 23}px`;
      c.style.top = `${(i ? box.bottom : box.top) - 23}px`;
    });
  }, 300);
}

// Floating chat windows sit in a bottom corner and don't dim the page.
function findChat() {
  const spots = [innerWidth - 60, innerWidth - 150, innerWidth - 280, 120]
    .flatMap(x => [140, 220, 340].map(up => [x, innerHeight - up]));
  for (const [x, y] of spots) {
    let node = document.elementFromPoint(x, y);
    let panel = null;
    for (; node && node !== document.body && node !== document.documentElement; node = node.parentElement) {
      const css = getComputedStyle(node);
      const box = node.getBoundingClientRect();
      if (box.width >= 250 && box.width <= 700 && box.height >= 250 && box.height < innerHeight * 0.98 &&
          css.backgroundColor !== "rgba(0, 0, 0, 0)") panel = node;
      if (panel && css.position === "fixed") return panel;
    }
  }
  return null;
}

function isOpen(node) {
  if (!node?.isConnected || !node.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false;
  const box = node.getBoundingClientRect();
  return box.width >= 250 && box.height >= 250 && box.left < innerWidth && box.top < innerHeight;
}
