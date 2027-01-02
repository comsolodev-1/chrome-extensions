window.safeFill ||= (() => {
  let loose = [], found = [], history = [], scannedUrl = '';
  const BLOCK = /password|passcode|\botp\b|one time|verification|captcha|\bcvv\b|\bcvc\b|card|account (no|num)|bank|routing|iban|\bpin\b|\bssn\b|\bsss\b|\btin\b|phil ?health|pag ?ibig|passport|licen[sc]e|national id|phil ?sys|secret|security|user ?name|search|country code/;
  const OTHER_PERSON = /emergency|guardian|mother|father|parent|spouse|reference|referr|beneficiary|recipient|friend|maiden/;
  // Order matters: the first rule that matches a piece of text wins.
  const RULES = [
    ['email', /e ?mail/], ['firstName', /first ?name|given ?name|\bfname\b/],
    ['middleInitial', /middle initial|^m ?i$/], ['middleName', /middle ?name|\bmname\b/],
    ['lastName', /last ?name|sur ?name|family ?name|\blname\b/], ['suffix', /suffix/],
    ['fullName', /^(your |full |complete )*name$|full ?name/],
    ['phone', /phone|mobile|contact (no|number)|cell ?(no|number)/], ['birthdate', /birth ?(date|day)|date of birth|\bdob\b/],
    ['barangay', /barangay|\bbrgy\b/], ['zip', /\bzip|postal|post ?code/], ['city', /\bcity\b|municipality|\btown\b/],
    ['province', /province|\bstate\b/], ['country', /country/], ['company', /company|employer|organi[sz]ation/],
    ['jobTitle', /job ?title|occupation|position/], ['address', /street|address( line)?( 1)?$/]
  ];
  const AUTO = {'given-name':'firstName', 'additional-name':'middleName', 'family-name':'lastName', 'honorific-suffix':'suffix',
    name:'fullName', email:'email', tel:'phone', 'tel-national':'phone', bday:'birthdate', 'street-address':'address',
    'address-line1':'address', 'address-level2':'city', 'address-level1':'province', 'postal-code':'zip',
    'country-name':'country', country:'country', organization:'company', 'organization-title':'jobTitle'};

  const clean = s => (s || '').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ').replace(/\b(required|optional)\b/g, '').trim();

  function texts(el) {
    const labels = [...(el.labels || [])].map(l => {
      const c = l.cloneNode(true);
      c.querySelectorAll('select,textarea').forEach(n => n.remove());
      return c.textContent;
    });
    const by = (el.getAttribute('aria-labelledby') || '').split(' ')
      .map(id => document.getElementById(id)?.textContent || '').join(' ');
    return [labels.join(' '), by, el.getAttribute('aria-label'), el.placeholder, el.name, el.id].map(clean).filter(Boolean);
  }

  function classify(el) {
    const tokens = (el.getAttribute('autocomplete') || '').toLowerCase().split(/\s+/);
    if (tokens.some(t => /^cc-|password|one-time-code/.test(t))) return false;
    const all = texts(el), section = clean(el.closest('fieldset')?.querySelector('legend')?.textContent);
    if ([...all, section].some(t => BLOCK.test(t) || OTHER_PERSON.test(t))) return false;
    const auto = AUTO[tokens.at(-1)];
    if (auto) return auto;
    const keys = new Set(all.map(t => RULES.find(r => r[1].test(t))?.[0]).filter(Boolean));
    return keys.size === 1 ? [...keys][0] : keys.size ? false : null; // conflicting clues: leave it alone
  }

  const usable = el => {
    const r = el.getBoundingClientRect();
    return !el.disabled && !el.readOnly && r.width > 4 && r.height > 4 && r.right + scrollX > 0 && r.bottom + scrollY > 0 &&
      el.checkVisibility({checkOpacity: true, checkVisibilityCSS: true});
  };
  const empty = el => el.tagName === 'SELECT'
    ? el.selectedIndex < 0 || !el.value || (el.selectedIndex === 0 && /select|choose|--/i.test(el.options[0].text))
    : !el.value;

  function valueFor(el, key, p) {
    let v = key === 'fullName' ? (p.firstName && p.lastName ? [p.firstName, p.middleName, p.lastName, p.suffix].filter(Boolean).join(' ') : '')
      : key === 'middleInitial' ? (p.middleName || '').charAt(0) : p[key];
    if (!v) return null;
    if (el.tagName === 'SELECT') {
      const o = [...el.options].find(o => !o.disabled && [o.text, o.value].some(x => clean(x) === clean(v)));
      return o ? o.value : null;
    }
    const need = {email: 'email', tel: 'phone', date: 'birthdate', number: 'zip'}[el.type];
    if ((need && need !== key) || (key === 'birthdate' && el.type !== 'date')) return null;
    return el.maxLength > 0 && v.length > el.maxLength ? null : v;
  }

  function set(el, value) {
    const proto = Object.getPrototypeOf(el);
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value);
    el.dispatchEvent(new Event('input', {bubbles: true}));
    el.dispatchEvent(new Event('change', {bubbles: true}));
  }

  return {
    scan(profile) {
      scannedUrl = location.href; found = []; loose = [];
      for (const el of document.querySelectorAll('input,select,textarea')) {
        if (el.tagName === 'INPUT' && !['text', 'email', 'tel', 'date', 'number'].includes(el.type)) continue;
        if (!usable(el) || !empty(el)) continue;
        const key = classify(el), value = key && valueFor(el, key, profile);
        if (key === null && texts(el).length) loose.push(el);
        if (value) found.push({el, key, value, label: (texts(el)[0] || key).slice(0, 40)});
      }
      return {unknown: loose.map((el, n) => ({n, text: texts(el).join(' | ').slice(0, 150)})),
        host: location.host, secure: location.protocol === 'https:',
        matches: found.map((f, id) => ({id, label: f.label, key: f.key}))};
    },
    add({picks, profile}) {
      if (location.href !== scannedUrl) return [];
      const added = [];
      for (const {n, key} of picks) {
        const el = loose[n];
        const value = el && el.isConnected && usable(el) && empty(el) && classify(el) === null && valueFor(el, key, profile);
        if (!value || found.some(f => f.el === el)) continue;
        added.push({id: found.length, key, label: texts(el)[0].slice(0, 40)});
        found.push({el, key, value, label: texts(el)[0], ai: true});
      }
      return added;
    },
    fill(ids) {
      if (location.href !== scannedUrl) return 0;
      history = [];
      for (const f of ids.map(i => found[i])) {
        if (!f || !f.el.isConnected || !usable(f.el) || !empty(f.el) || classify(f.el) !== (f.ai ? null : f.key)) continue;
        const before = f.el.value;
        set(f.el, f.value);
        history.push({el: f.el, before, after: f.el.value});
      }
      return history.length;
    },
    pending: () => history.length,
    undo() {
      const mine = history.filter(h => h.el.isConnected && h.el.value === h.after);
      mine.forEach(h => set(h.el, h.before));
      history = [];
      return mine.length;
    }
  };
})();
