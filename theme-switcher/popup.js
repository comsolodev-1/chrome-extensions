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
  let scope = host ? "site" : "all";
  state.before ??= {};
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
    const all = { ...THEMES, custom: customTheme(state.custom) };
    delete all.none; // the switch turns themes off
    const theme = all[active];
    const accent = active === "custom" ? state.custom.color : theme?.accent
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

    const q = $("search").value.trim().toLowerCase();
    $("themes").replaceChildren(...Object.entries(all)
      .filter(([, t]) => t.name.toLowerCase().includes(q))
      .map(([key, t]) => {
        const b = document.createElement("button");
        b.innerHTML = icon(ICONS[key]);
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
  $("effects").checked = state.effects;
  $("effects").onchange = e => { state.effects = e.target.checked; save(); };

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
