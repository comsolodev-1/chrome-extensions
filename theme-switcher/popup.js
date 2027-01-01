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

  const state = { globalTheme: "none", sites: {}, effects: true, custom: { color: "#6c5ce7", emoji: "✨" },
    ...(await chrome.storage.local.get(null)) };
  const save = () => chrome.storage.local.set(state);
  const current = () => state.sites[host] ?? state.globalTheme;

  function choose(key) {
    if (host in state.sites) state.sites[host] = key;
    else state.globalTheme = key;
    save();
    render();
  }

  function render() {
    const active = current();
    const all = { ...THEMES, custom: customTheme(state.custom) };
    const theme = all[active] || all.none;
    const siteOnly = host in state.sites;
    const accent = active === "custom" ? state.custom.color : theme.accent
      || { christmas: "#b3122b", valentines: "#d6336c", halloween: "#d35400", dark: "#3d4a8a" }[active] || "#6c5ce7";
    document.documentElement.style.setProperty("--a", accent);
    $("now").textContent = !host ? "Themes can’t run on this page. Open a website."
      : active === "none" ? `No theme on ${siteOnly ? host : "your sites"}. Pick one below.`
      : `${theme.name} is on for ${siteOnly ? host : "all sites"}`;
    $("all").setAttribute("aria-pressed", !siteOnly);
    $("site").setAttribute("aria-pressed", siteOnly);
    $("site").disabled = !host;
    for (const id of ["effects", "frame", "greet", "loader"]) $(id).disabled = !theme.particles.length;

    const q = $("search").value.trim().toLowerCase();
    $("themes").replaceChildren(...Object.entries(all)
      .filter(([, t]) => t.name.toLowerCase().includes(q))
      .map(([key, t]) => {
        const b = document.createElement("button");
        b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[key]}"/></svg>`;
        b.append(t.name);
        b.setAttribute("aria-pressed", key === active);
        b.onclick = () => choose(key);
        return b;
      }));
  }

  $("all").onclick = () => {
    if (!(host in state.sites)) return;
    state.globalTheme = current();
    delete state.sites[host];
    save();
    render();
  };
  $("site").onclick = () => { state.sites[host] = current(); save(); render(); };
  const show = make => {
    $("make").hidden = !make;
    $("pick").hidden = make;
    $("tabMake").setAttribute("aria-pressed", make);
    $("tabPick").setAttribute("aria-pressed", !make);
  };
  $("tabPick").onclick = () => show(false);
  $("tabMake").onclick = () => show(true);
  show(false);
  $("search").oninput = render;
  $("effects").checked = state.effects;
  $("effects").onchange = e => { state.effects = e.target.checked; save(); };
  for (const id of ["frame", "greet", "loader"]) {
    $(id).checked = state[id] ?? true;
    $(id).onchange = e => { state[id] = e.target.checked; save(); };
  }
  $("message").value = state.message || "";
  $("message").onchange = e => { state.message = e.target.value.trim(); save(); };
  $("keyBox").open = !state.apiKey;

  for (const id of ["color", "emoji"]) {
    $(id).value = state.custom[id];
    $(id).onchange = e => {
      state.custom[id] = e.target.value;
      if (id === "color") delete state.custom.color2;
      choose("custom");
    };
  }
  $("apiKey").value = state.apiKey || "";
  $("apiKey").onchange = e => { state.apiKey = e.target.value.trim(); save(); };

  $("generate").onclick = async () => {
    const wish = $("prompt").value.trim();
    const say = text => $("status").textContent = text;
    if (!state.apiKey) return say("Add your Gemini API key below first.");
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
      state.custom = { color: t.color, color2: t.color2, emoji: [].concat(t.emoji).slice(0, 5).join(" "), rises: t.rises === true };
      choose("custom");
      $("color").value = state.custom.color;
      $("emoji").value = state.custom.emoji;
      say("Theme applied.");
    } catch (err) {
      say(`Could not create the theme: ${err.message}`);
    } finally {
      $("generate").disabled = false;
    }
  };
  render();
})();
