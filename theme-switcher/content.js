(() => {
  const isTop = window === window.top;
  let style, layer, activeKey, alreadyDark = false;

  function apply(settings) {
    clearInterval(popupTimer);
    document.querySelectorAll("[data-ss-popup]").forEach(n => n.removeAttribute("data-ss-popup"));
    const { globalTheme = "none", sites = {}, effects = true, custom, themes } = settings;
    const mine = themes ?? (custom ? [{ id: "custom", ...custom }] : []);
    const key = sites[location.hostname] ?? globalTheme;
    const saved = mine.find(t => t.id === key);
    const base = saved ? customTheme(saved) : THEMES[key] || THEMES.none;
    const theme = adjust(base, settings.brightness);
    document.querySelectorAll("#ss-style, #ss-layer").forEach(el => el.remove());
    // Frames are already inverted along with the parent page.
    activeKey = key;
    alreadyDark = false;
    if (!isTop || base === THEMES.none) return;
    if (key === "dark") {
      // The page has to exist before its colors can be checked.
      if (!document.body) return document.addEventListener("DOMContentLoaded", load, { once: true });
      alreadyDark = isPageDark();
      if (alreadyDark) return;
    }

    style = document.createElement("style");
    style.id = "ss-style";
    style.textContent = theme.css + `
      #ss-tint, #ss-bar, #ss-fx { position: fixed; pointer-events: none; z-index: 2147483647; }
      #ss-tint { inset: 0; opacity: .4; }
      #ss-bar { top: 0; left: 0; right: 0; height: 5px; box-shadow: 0 2px 12px #0004; }
      #ss-fx { inset: 0; overflow: hidden; }`;
    document.documentElement.append(style);
    if (key === "dark" || key === "sepia") { lastKey = key; return; }

    layer = document.createElement("div");
    layer.id = "ss-layer";
    layer.setAttribute("aria-hidden", "true");
    layer.innerHTML = '<div id="ss-tint"></div><div id="ss-bar"></div><div id="ss-fx"></div>';
    document.documentElement.append(layer);
    addExtras(layer, theme, key, settings);
    if (settings.frame ?? true) watchPopups(layer, theme);

    if (!effects || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const fx = layer.querySelector("#ss-fx");
    const rises = key === "valentines" || theme.rises;
    for (let i = 0; i < 24; i++) {
      const p = document.createElement("span");
      p.textContent = theme.particles[i % theme.particles.length];
      p.style.cssText = `position:absolute;top:-40px;left:${Math.random() * 100}%;font-size:${12 + Math.random() * 16}px;opacity:.8`;
      fx.append(p);
      const path = [
        { transform: "translate(0, 0)" },
        { transform: `translate(${Math.random() * 120 - 60}px, calc(100vh + 80px))` }
      ];
      p.animate(rises ? path.reverse() : path, {
        duration: 8000 + Math.random() * 10000,
        delay: -Math.random() * 18000,
        iterations: Infinity
      });
    }
  }

  const load = () => chrome.storage.local.get(null).then(apply);
  chrome.storage.onChanged.addListener(load);
  load();

  if (isTop) {
    // Recheck when the site finishes loading or switches its own theme.
    let timer;
    const recheck = () => {
      clearTimeout(timer);
      timer = setTimeout(() => activeKey === "dark" && load(), 200);
    };
    const watch = new MutationObserver(recheck);
    const start = () => [document.documentElement, document.body]
      .forEach(node => node && watch.observe(node, { attributes: true }));
    document.addEventListener("DOMContentLoaded", start, { once: true });
    start();
    addEventListener("load", recheck);
    chrome.runtime?.onMessage.addListener((msg, sender, reply) => msg === "status" && reply({ alreadyDark }));
  }
})();
