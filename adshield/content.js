(() => {
  const AD_SRC = /(exoclick|exosrv|exdynsrv|realsrv|popads|popcash|propeller|onclickads|adsterra|highperformanceformat|effectivegatecpm|profitablecpmrate|ad-maven|admaven|clickadu|hilltopads|juicyads|trafficjunky|adcash|monetag|richads|onclasrv|galaksion|tsyndicate|bidvertiser|doubleclick|googlesyndication|googleadservices|mgid|adskeeper|lentainform|taboola|outbrain|\/ads?\/|banner)/i;

  let pending = 0;
  const report = (n = 1) => {
    pending += n;
  };
  setInterval(() => {
    if (pending) {
      try { chrome.runtime.sendMessage({ type: 'blocked', n: pending }); } catch (e) {}
      pending = 0;
    }
  }, 3000);
  document.addEventListener('__ab_blocked', () => report(1));

  const vw = () => window.innerWidth || document.documentElement.clientWidth;
  const vh = () => window.innerHeight || document.documentElement.clientHeight;

  function covers(el, ratio) {
    const r = el.getBoundingClientRect();
    return r.width * r.height >= vw() * vh() * ratio;
  }

  function isHijackOverlay(el) {
    if (el === document.documentElement || el === document.body) return false;
    if (document.fullscreenElement && (el.contains(document.fullscreenElement) || document.fullscreenElement.contains(el))) return false;
    const cs = getComputedStyle(el);
    if (cs.position !== 'fixed' && cs.position !== 'absolute') return false;
    if (cs.display === 'none' || cs.visibility === 'hidden') return false;
    if (el.querySelector('video, canvas, audio')) return false;
    if (!covers(el, 0.5)) return false;

    const z = parseInt(cs.zIndex, 10) || 0;
    const tag = el.tagName;

    // Full-size link to another site
    if (tag === 'A' && el.href && new URL(el.href, location.href).hostname !== location.hostname) return true;
    // Iframe from an ad network
    if (tag === 'IFRAME' && AD_SRC.test(el.src || '')) return true;
    const adFrame = el.querySelector && el.querySelector('iframe');
    if (adFrame && AD_SRC.test(adFrame.src || '') && z > 100) return true;
    // Empty, huge z-index layer that only exists to catch clicks
    if (z >= 2000000000 && !el.textContent.trim() && !el.querySelector('img, button, input, form')) return true;
    return false;
  }

  function removeEl(el) {
    el.remove();
    report(1);
  }

  let scheduled = false;
  function scan() {
    scheduled = false;
    setTimeout(aiScan, 600);
    if (!document.body) return;

    // ad iframes
    document.querySelectorAll('iframe[src]').forEach(f => {
      if (AD_SRC.test(f.src) && !/youtube|vimeo/.test(f.src)) removeEl(f);
    });

    // overlays: check top-level fixed/absolute elements only (cheap)
    let removed = false;
    const candidates = document.body.querySelectorAll(':scope > *, :scope > * > *');
    candidates.forEach(el => {
      if (isHijackOverlay(el)) { removeEl(el); removed = true; }
    });

    if (removed) {
      for (const el of [document.documentElement, document.body]) {
        el.style.setProperty('overflow', 'auto', 'important');
        el.style.setProperty('pointer-events', 'auto', 'important');
      }
    }
  }

  function schedule() {
    if (scheduled) return;
    scheduled = true;
    setTimeout(scan, 250);
  }


  // ---------- Optional AI mode ----------
  let aiOn = false;
  let aiCalls = 0;
  const aiSeen = new WeakSet();
  const SAFE_FRAME = /(youtube\.com|youtube-nocookie\.com|vimeo\.com|recaptcha|hcaptcha\.com|challenges\.cloudflare\.com|stripe\.com|paypal\.com)/i;
  const hostOf = (u) => { try { return new URL(u, location.href).hostname; } catch (e) { return ''; } };

  try {
    chrome.storage.local.get('aiEnabled').then(s => { aiOn = !!s.aiEnabled; });
    chrome.storage.onChanged.addListener((ch, area) => {
      if (area === 'local' && ch.aiEnabled) { aiOn = !!ch.aiEnabled.newValue; if (aiOn) schedule(); }
    });
    chrome.runtime.onMessage.addListener((msg) => {
      if (msg && msg.type === 'ab-restore') {
        document.querySelectorAll('[data-ab-ai]').forEach(el => {
          el.style.removeProperty('display');
          el.removeAttribute('data-ab-ai');
          aiSeen.add(el);
        });
      }
    });
  } catch (e) {}

  function describe(el, i) {
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    const src = el.src || el.href || '';
    const cls = typeof el.className === 'string' ? el.className : (el.className && el.className.baseVal) || '';
    const d = {
      id: i,
      tag: el.tagName.toLowerCase(),
      elId: (el.id || '').slice(0, 60),
      cls: cls.slice(0, 100),
      position: cs.position,
      z: cs.zIndex,
      coverage: Math.round((r.width * r.height) / (vw() * vh()) * 100),
      opacity: cs.opacity,
      bg: cs.backgroundColor,
      srcHost: src ? hostOf(src) : '',
      children: el.children.length,
      text: (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 80)
    };
    d.sig = [d.tag, d.elId, d.cls, d.position, d.srcHost, Math.round(d.coverage / 10)].join('~');
    return d;
  }

  const COSMETIC_SEL = "ins.adsbygoogle, .adsbygoogle, [id^=\"google_ads\"], [id^=\"div-gpt-ad\"], [id^=\"ad-slot\"], [id^=\"adngin\"], [class*=\"popunder\"], [class*=\"pop-under\"], [class^=\"ad-banner\"], [class*=\" ad-banner\"], [class*=\"adbanner\"], [class*=\"ad_banner\"], [class*=\"ad-container\"], [class*=\"ad-wrapper\"], [class*=\"ads-container\"], [class*=\"advert\"], [id*=\"advert\"], [id^=\"banner-ad\"], [id^=\"bg-ad\"], .adsbox, .ad-box, .ad-slot, .ad-unit, .sponsor-banner, iframe[src*=\"doubleclick\"], iframe[src*=\"googlesyndication\"], iframe[src*=\"exoclick\"], iframe[src*=\"juicyads\"], iframe[src*=\"adsterra\"], iframe[src*=\"popads\"], iframe[src*=\"propeller\"], iframe[src*=\"highperformanceformat\"], iframe[src*=\"trafficjunky\"], iframe[src*=\"mgid\"], iframe[data-aa], a[href*=\"exoclick.\"], a[href*=\"juicyads.\"], a[href*=\"trafficjunky.\"], a[href*=\"adsterra.\"], a[href*=\"popads.\"], a[href*=\"onclickads.\"], a[href*=\"effectivegatecpm.\"], a[href*=\"profitablecpmrate.\"], a[href*=\"highperformanceformat.\"], a[href*=\"clickadu.\"], a[href*=\"hilltopads.\"], a[href*=\"monetag.\"], a[href*=\"/ads/\"], div[id*=\"taboola\"], div[id*=\"outbrain\"], div[class*=\"mgid\"], div[id*=\"mgid\"], div[data-mgid], .rc-wc, .revcontent";

  const reviewed = new WeakSet();
  let reviewCalls = 0;

  async function aiReviewHidden() {
    if (reviewCalls >= 6) return;
    let found;
    try { found = document.querySelectorAll(COSMETIC_SEL); } catch (e) { return; }
    const picked = [];
    for (const el of found) {
      if (picked.length >= 6) break;
      if (reviewed.has(el) || el.hasAttribute('data-ab-keep')) continue;
      if (el.parentElement && el.parentElement.closest(COSMETIC_SEL)) continue;
      const text = (el.textContent || '').trim().replace(/\s+/g, ' ');
      const rich = el.querySelectorAll('img, a, p, h1, h2, h3, table').length;
      if (text.length < 30 && rich < 3) continue; // empty ad slots are not worth asking about
      reviewed.add(el);
      picked.push({ el, text });
    }
    if (!picked.length) return;
    reviewCalls++;
    const items = picked.map(({ el, text }, i) => {
      const cls = typeof el.className === 'string' ? el.className : '';
      const hosts = [...new Set([...el.querySelectorAll('a[href]')].slice(0, 6).map(a => hostOf(a.href)))];
      return {
        id: i,
        tag: el.tagName.toLowerCase(),
        elId: (el.id || '').slice(0, 60),
        cls: cls.slice(0, 100),
        text: text.slice(0, 200),
        links: el.querySelectorAll('a').length,
        images: el.querySelectorAll('img').length,
        linkHosts: hosts,
        sig: [el.tagName, el.id, cls, Math.round(text.length / 50)].join('~')
      };
    });
    let res;
    try {
      res = await chrome.runtime.sendMessage({ type: 'ai-classify', mode: 'review', host: location.hostname, items });
    } catch (e) { return; }
    if (!res || !res.verdicts) return;
    picked.forEach(({ el }, i) => {
      if (res.verdicts[i] === 'keep' && el.isConnected) el.setAttribute('data-ab-keep', '1');
    });
  }

  async function aiScan() {
    if (!aiOn || !document.body) return;
    aiReviewHidden();
    if (aiCalls >= 6) return;
    const picked = [];
    for (const el of document.body.querySelectorAll(':scope > *, :scope > * > *, iframe')) {
      if (picked.length >= 8) break;
      if (aiSeen.has(el) || el.hasAttribute('data-ab-ai')) continue;
      if (el.querySelector('video, canvas, audio')) continue;
      if (document.fullscreenElement && el.contains(document.fullscreenElement)) continue;
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      if (el.tagName === 'IFRAME') {
        if (!el.src || SAFE_FRAME.test(el.src) || hostOf(el.src) === location.hostname) continue;
      } else {
        const floating = cs.position === 'fixed' || cs.position === 'absolute';
        if (!floating || !covers(el, 0.2)) continue;
      }
      aiSeen.add(el);
      picked.push(el);
    }
    if (!picked.length) return;
    aiCalls++;
    let res;
    try {
      res = await chrome.runtime.sendMessage({
        type: 'ai-classify',
        host: location.hostname,
        items: picked.map((el, i) => describe(el, i))
      });
    } catch (e) { return; }
    if (!res || !res.verdicts) return;
    picked.forEach((el, i) => {
      if (res.verdicts[i] === 'remove' && el.isConnected && !el.querySelector('video, canvas, audio')) {
        el.style.setProperty('display', 'none', 'important');
        el.setAttribute('data-ab-ai', '1');
        report(1);
      }
    });
  }

  const start = () => {
    scan();
    new MutationObserver(schedule).observe(document.documentElement, { childList: true, subtree: true });
    setInterval(scan, 4000);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
