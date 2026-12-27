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
      if (id === "color") delete state.custom.color2;
      if ($("siteOnly").checked) state.sites[host] = "custom";
      else { state.globalTheme = "custom"; delete state.sites[host]; }
      save();
      render();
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
      if ($("siteOnly").checked) state.sites[host] = "custom";
      else { state.globalTheme = "custom"; delete state.sites[host]; }
      await save();
      $("color").value = state.custom.color;
      $("emoji").value = state.custom.emoji;
      render();
      say("Theme applied.");
    } catch (err) {
      say(`Could not create the theme: ${err.message}`);
    } finally {
      $("generate").disabled = false;
    }
  };
  render();
})();
