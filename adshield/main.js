// Runs in the page's own context: stops popups, popunders and hidden-link redirects.
(() => {
  if (window.__abShield) return;
  window.__abShield = true;

  const AD_HOSTS = /(exoclick|exosrv|exdynsrv|realsrv|popads|popcash|propeller|onclickads|onclkds|adsterra|highperformanceformat|effectivegatecpm|profitablecpmrate|profitableratecpm|ad-maven|admaven|clickadu|hilltopads|juicyads|trafficjunky|adcash|monetag|richads|onclasrv|galaksion|tsyndicate|bidvertiser|yllix|clksite|plugrush|evadav|doubleclick|googleadservices|mgid|adskeeper|lentainform|popunder)/i;
  const OK_HOSTS = /(^|\.)(google\.com|accounts\.google\.com|facebook\.com|twitter\.com|x\.com|apple\.com|microsoft\.com|live\.com|github\.com|discord\.com|paypal\.com|stripe\.com|disqus\.com|telegram\.org|t\.me|whatsapp\.com|reddit\.com)$/i;

  const note = () => {
    try { document.dispatchEvent(new CustomEvent('__ab_blocked')); } catch (e) {}
  };
  const host = (u) => { try { return new URL(u, location.href).hostname.replace(/^www\./, ''); } catch (e) { return ''; } };
  const base = location.hostname.replace(/^www\./, '');
  const sameSite = (u) => {
    const h = host(u);
    return !h || h === base || h.endsWith('.' + base) || base.endsWith('.' + h);
  };
  const allowed = (u) => {
    const h = host(u);
    return sameSite(u) || (OK_HOSTS.test(h) && !AD_HOSTS.test(h));
  };

  const fake = new Proxy(function () {}, {
    get: (t, p) => (p === 'closed' ? true : p === Symbol.toPrimitive ? () => '' : fake),
    set: () => true,
    apply: () => fake
  });

  const origOpen = window.open;
  window.open = function (url) {
    if (url && url !== 'about:blank' && allowed(String(url))) return origOpen.apply(this, arguments);
    note();
    return fake;
  };

  // Scripts that create a hidden <a target=_blank> and click() it
  const origClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    const blank = this.target === '_blank' || !this.isConnected;
    if (blank && this.href && !this.hasAttribute('download') && !/\.(vtt|srt|ass|ssa|sub)(\?|$)/i.test(this.href) && !allowed(this.href)) { note(); return; }
    return origClick.apply(this, arguments);
  };

  // Real clicks on links that point to ad networks, or on invisible cross-site links
  window.addEventListener('click', (e) => {
    const path = e.composedPath ? e.composedPath() : [];
    const a = path.find(n => n && n.tagName === 'A');
    if (!a || !a.href || allowed(a.href)) return;
    const hidden = !a.textContent.trim() && !a.querySelector('img,svg,video');
    if (AD_HOSTS.test(host(a.href)) || (a.target === '_blank' && hidden)) {
      e.preventDefault();
      e.stopImmediatePropagation();
      note();
    }
  }, true);

  // Common anti-adblock bait flags
  try { window.canRunAds = true; window.adsbygoogle = window.adsbygoogle || { push() {} }; } catch (e) {}
})();
