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
  $("host").textContent = host || "Chrome blocks themes on this page. Open a website to see them.";
  $("siteOnly").checked = host in state.sites;
  $("siteOnly").disabled = !host;
  $("effects").checked = state.effects;

  const save = () => chrome.storage.local.set(state);

  function render() {
    const active = state.sites[host] ?? state.globalTheme;
    const colors = { none: "#6c5ce7", dark: "#3d4a8a", christmas: "#b3122b", valentines: "#d6336c", halloween: "#d35400" };
    document.documentElement.style.setProperty("--a", active === "custom" ? state.custom.color : THEMES[active]?.accent || colors[active] || colors.none);
    $("themes").replaceChildren(...Object.entries({ ...THEMES, custom: customTheme(state.custom) }).map(([key, t]) => {
      const b = document.createElement("button");
      b.textContent = `${t.icon}  ${t.name}`;
      b.setAttribute("aria-pressed", key === active);
      b.onclick = () => {
        if ($("siteOnly").checked) state.sites[host] = key;
        else { state.globalTheme = key; delete state.sites[host]; }
        save();
        render();
      };
      return b;
    }));
  }

  $("siteOnly").onchange = e => {
    if (e.target.checked) state.sites[host] = state.sites[host] ?? state.globalTheme;
    else delete state.sites[host];
    save();
    render();
  };
  $("effects").onchange = e => { state.effects = e.target.checked; save(); };
  for (const id of ["color", "emoji"]) {
    $(id).value = state.custom[id];
    $(id).onchange = e => {
      state.custom[id] = e.target.value;
      if ($("siteOnly").checked) state.sites[host] = "custom";
      else { state.globalTheme = "custom"; delete state.sites[host]; }
      save();
      render();
    };
  }
  render();
})();
