// Change this if Google retires the model.
const MODEL = "gemini-3.8-flash";
const $ = id => document.getElementById(id);

(async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  let host = "";
  try {
    const url = new URL(tab.url);
    if (/^https?:$/.test(url.protocol)) host = url.hostname;
  } catch {}

  const state = { globalTheme: "none", sites: {}, effects: true,
    ...(await chrome.storage.local.get(null)) };
  const save = () => chrome.storage.local.set(state);
  let scope = host ? "site" : "all";
  state.before ??= {};
  // Keep the single custom theme from earlier versions.
  state.themes ??= state.custom ? [{ id: "custom", name: "My theme", ...state.custom }] : [];
  const current = () => scope === "site" ? state.sites[host] ?? state.globalTheme : state.globalTheme;
  const icon = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;

  // Writes only to the chosen scope.
  function choose(key) {
    if (scope === "site") state.sites[host] = key;
    else { state.globalTheme = key; delete state.sites[host]; }
    save();
    render();
  }

  function render() {
    const active = current();
    const all = { ...THEMES, ...Object.fromEntries(state.themes.map(t => [t.id, customTheme(t)])) };
    delete all.none; // the switch turns themes off
    const theme = all[active];
    const accent = theme?.accent
      || (active === "dark" ? "#3d4a8a" : "#6c5ce7");
    document.documentElement.style.setProperty("--a", accent);
    $("where").textContent = scope === "all" ? "All sites" : host;
    $("now").textContent = !host ? "Open a website to see themes."
      : theme ? `${theme.name} is on` : "Theme is off";
    $("power").checked = Boolean(theme);
    $("site").disabled = !host;
    $("site").setAttribute("aria-pressed", scope === "site");
    $("all").setAttribute("aria-pressed", scope === "all");
    const others = Object.keys(state.sites).length;
    $("others").hidden = scope !== "all" || !others;
    $("others").firstChild.textContent = `${others} site(s) keep their own setting.`;

    if (active === "dark" && host) {
      // Wait for the page to apply the change, then ask what it did.
      setTimeout(() => chrome.tabs.sendMessage?.(tab.id, "status")
        .then(s => { if (s?.alreadyDark && current() === "dark") $("now").textContent = "This site is already dark, so it’s left as is."; })
        .catch(() => {}), 400);
    }

    const q = $("search").value.trim().toLowerCase();
    $("themes").replaceChildren(...Object.entries(all)
      .filter(([, t]) => t.name.toLowerCase().includes(q))
      .map(([key, t]) => {
        const b = document.createElement("button");
        b.innerHTML = icon(ICONS[key] || ICONS.custom);
        b.append(t.name);
        b.setAttribute("aria-pressed", key === active);
        b.onclick = () => choose(key);
        return b;
      }));
  }

  $("power").onchange = e => {
    const slot = scope === "site" ? host : "*";
    if (!e.target.checked) {
      state.before[slot] = current();
      choose("none");
    } else {
      const was = state.before[slot];
      choose(was && was !== "none" ? was
        : state.globalTheme !== "none" ? state.globalTheme : "halloween");
      // Same as the global theme: go back to following it.
      if (scope === "site" && state.sites[host] === state.globalTheme) { delete state.sites[host]; save(); render(); }
    }
  };
  // Switching scope only changes what you are editing, never the theme.
  for (const id of ["site", "all"]) $(id).onclick = () => { scope = id; render(); };
  $("reset").onclick = () => { state.sites = {}; save(); render(); };
  const show = name => ["pick", "make", "opts"].forEach(id => {
    $(id).hidden = id !== name;
    $(`tab-${id}`).setAttribute("aria-pressed", id === name);
  });
  for (const id of ["pick", "make", "opts"]) {
    const tab = $(`tab-${id}`);
    tab.insertAdjacentHTML("afterbegin", icon(tab.dataset.icon));
    tab.onclick = () => show(id);
  }
  $("generate").insertAdjacentHTML("afterbegin", icon($("tab-make").dataset.icon));
  show("pick");
  $("search").oninput = render;
  const slider = $("brightness");
  const showLevel = () => $("level").textContent = `${Math.round(slider.value * 100)}%`;
  slider.min = MIN_BRIGHT;
  slider.max = MAX_BRIGHT;
  slider.value = state.brightness ?? 1;
  showLevel();
  slider.oninput = showLevel;
  // Save on release, so the page isn't rebuilt at every step.
  slider.onchange = () => { state.brightness = Number(slider.value); save(); };
  $("normal").onclick = () => { slider.value = 1; slider.onchange(); showLevel(); };
  $("effects").checked = state.effects;
  $("effects").onchange = e => { state.effects = e.target.checked; save(); };

  // My themes: a saved collection with unique names.
  let draft = {};
  const say = text => $("status").textContent = text;

  let toastTimer;
  function toast(text) {
    $("toast").textContent = text;
    $("toast").classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => $("toast").classList.remove("show"), 2500);
  }

  function nameError(text = "") {
    $("nameError").textContent = text;
    $("name").setAttribute("aria-invalid", Boolean(text));
    if (text) { $("name").focus(); $("name").scrollIntoView({ block: "center" }); }
  }

  function fill(t = {}) {
    nameError();
    draft = { ...t };
    $("name").value = t.name || "";
    $("color").value = t.color || "#6c5ce7";
    $("emoji").value = t.emoji || "✨";
    $("saveTheme").textContent = t.id ? "Save changes" : "Add to my themes";
    $("cancel").hidden = !t.id;
  }

  function list() {
    $("mine").replaceChildren(...state.themes.map(t => {
      const row = document.createElement("div");
      row.className = "row";
      const name = document.createElement("span");
      name.textContent = t.name;
      const edit = document.createElement("button");
      edit.innerHTML = icon(ICONS.custom);
      edit.title = edit.ariaLabel = `Edit or rename ${t.name}`;
      edit.onclick = () => { fill(t); say(""); $("name").focus(); };
      const del = document.createElement("button");
      del.innerHTML = icon("M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13");
      del.title = del.ariaLabel = `Delete ${t.name}`;
      // Two clicks, so one slip doesn't lose a theme.
      del.onclick = () => {
        if (!del.dataset.sure) { del.dataset.sure = 1; del.textContent = "Delete?"; return; }
        state.themes = state.themes.filter(x => x.id !== t.id);
        if (state.globalTheme === t.id) state.globalTheme = "none";
        for (const h in state.sites) if (state.sites[h] === t.id) delete state.sites[h];
        if (draft.id === t.id) fill();
        save(); list(); render();
      };
      const actions = document.createElement("span");
      actions.append(edit, del);
      row.append(name, actions);
      return row;
    }));
  }

  $("name").oninput = () => nameError();
  $("color").oninput = () => delete draft.color2;
  $("cancel").onclick = () => { fill(); say(""); };
  $("saveTheme").onclick = () => {
    const name = $("name").value.trim().replace(/\s+/g, " ");
    if (!name) return nameError("Type a name to save your theme.");
    const taken = [...Object.values(THEMES), ...state.themes.filter(t => t.id !== draft.id)]
      .some(t => t.name.toLowerCase() === name.toLowerCase());
    if (taken) return nameError(`“${name}” already exists. Try another name.`);
    const isNew = !draft.id;
    const theme = { ...draft, id: draft.id || `my-${Date.now()}`, name,
      color: $("color").value, emoji: $("emoji").value.trim() || "✨" };
    state.themes = isNew ? [...state.themes, theme] : state.themes.map(t => t.id === theme.id ? theme : t);
    if (isNew) choose(theme.id); else { save(); render(); }
    list();
    fill();
    say("");
    toast(`Saved “${name}”`);
  };
  fill();
  list();
  $("apiKey").value = state.apiKey || "";
  $("apiKey").onchange = e => { state.apiKey = e.target.value.trim(); save(); };

  $("generate").onclick = async () => {
    const wish = $("prompt").value.trim();
    if (!state.apiKey) return say("Add your Gemini API key in Settings first.");
    if (!wish) return say("Describe the theme you want.");
    $("generate").disabled = true;
    say("Creating your theme…");
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": state.apiKey },
        body: JSON.stringify({
          contents: [{ parts: [{ text: `Design a website theme for: "${wish}". Reply with JSON only: {"color":"#rrggbb, readable on white","color2":"#rrggbb","emoji":["3 emojis"],"rises":true if they should float upward}` }] }],
          generationConfig: { responseMimeType: "application/json" }
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || res.status);
      const t = JSON.parse(data.candidates[0].content.parts.map(x => x.text || "").join(""));
      // Only accept real hex colors, since they go into page CSS.
      const hex = /^#[0-9a-f]{6}$/i;
      if (!hex.test(t.color) || !hex.test(t.color2)) throw new Error("Gemini sent invalid colors. Try again.");
      fill({ name: wish.slice(0, 24), color: t.color, color2: t.color2, emoji: [].concat(t.emoji).slice(0, 5).join(" "), rises: t.rises === true });
      say("Ready. Rename it if you like, then add it.");
    } catch (err) {
      say(`Could not create the theme: ${err.message}`);
    } finally {
      $("generate").disabled = false;
    }
  };
  render();
})();
