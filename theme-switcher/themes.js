// Add your own theme here; it shows up in the popup automatically.
const holiday = (accent, tint, extra = "") => `
  a, a * { color: ${accent} !important; }
  ::selection { background: ${accent} !important; color: #fff !important; }
  html { scrollbar-color: ${accent} ${tint}; }
  textarea { scrollbar-color: auto; scrollbar-width: thin; }
  button, input, textarea, select { accent-color: ${accent}; border-color: ${accent} !important; }
  #ss-tint { box-shadow: inset 0 0 120px 20px ${tint}; }
  h1, h2 { text-shadow: 0 2px 10px ${tint}55; }
  ${extra}`;

const THEMES = {
  none: { name: "Off", icon: "⭕", css: "", particles: [] },
  dark: {
    name: "Dark mode", icon: "🌙", particles: [],
    css: `
      html { filter: invert(0.92) hue-rotate(180deg) !important; background: #fff !important; }
      img, video, canvas, iframe, embed, object { filter: invert(1) hue-rotate(180deg) !important; }`
  },
  christmas: {
    name: "Christmas", icon: "🎄", particles: ["❄️", "❄️", "❄️", "🎄", "🎁"],
    css: holiday("#c8102e", "#1f7a4d", `h1, h2, h3 { color: #167a46 !important; }
      #ss-bar { height: 14px !important; box-shadow: none !important;
        border-top: 2px solid #1f5c3a;
        background: radial-gradient(circle at 12px 7px,#ff3b3b 5px,#ff3b3b55 7px,transparent 10px) 0 0/96px 14px,
          radial-gradient(circle at 36px 7px,#ffc93c 5px,#ffc93c55 7px,transparent 10px) 0 0/96px 14px,
          radial-gradient(circle at 60px 7px,#2ecc71 5px,#2ecc7155 7px,transparent 10px) 0 0/96px 14px,
          radial-gradient(circle at 84px 7px,#3fa9ff 5px,#3fa9ff55 7px,transparent 10px) 0 0/96px 14px; }`)
  },
  valentines: {
    name: "Valentine’s", icon: "💘", particles: ["💖", "💕", "🌹"],
    css: holiday("#d6336c", "#ff6fa5", `h1, h2, h3 { color: #b0215a !important; }
      #ss-bar { background: linear-gradient(90deg,#ff8fb1,#d6336c,#ff8fb1); }`)
  },
  halloween: {
    name: "Halloween", icon: "🎃", particles: ["🎃", "🦇", "👻", "🕸️"],
    css: holiday("#d35400", "#6a1b9a", `h1, h2, h3 { color: #7b2cbf !important; }
      #ss-bar { background: linear-gradient(90deg,#ff7a00,#2b0a3d,#ff7a00); }`)
  }
};

// [key, name, icon, color, second color, falling items, rises]
const season = (name, icon, a, b, particles, rises = false) => ({
  name, icon, particles, rises, accent: a,
  css: holiday(a, b, `h1, h2, h3 { color: ${a} !important; }
    #ss-bar { background: linear-gradient(90deg,${a},${b},${a}); }`)
});
[
  ["newyear", "New Year", "🎆", "#b8860b", "#3a2d8f", "🎉 ✨ 🎊"],
  ["lunar", "Lunar New Year", "🧧", "#c1121f", "#f2b705", "🧧 🏮 ✨", true],
  ["stpatrick", "St. Patrick’s", "🍀", "#1b7f3b", "#e0a100", "🍀 🌈 🪙"],
  ["easter", "Easter", "🐣", "#8e5bd9", "#4fc3a1", "🥚 🐰 🌷"],
  ["spring", "Spring", "🌷", "#3c8d40", "#f48fb1", "🌼 🦋 🌷"],
  ["sakura", "Sakura", "🌸", "#c2477f", "#ffb7d5", "🌸"],
  ["summer", "Summer", "🏖️", "#0077b6", "#ffb703", "☀️ 🍉 🌴"],
  ["autumn", "Autumn", "🍂", "#a0522d", "#e07a1f", "🍁 🍂"],
  ["winter", "Winter", "⛄", "#1d6fa5", "#8ecae6", "❄️"],
  ["rain", "Rainy day", "🌧️", "#3f6485", "#5d7389", "💧"],
  ["ocean", "Ocean", "🌊", "#00798c", "#0096c7", "🫧 🐠 🐙", true],
  ["space", "Space", "🚀", "#5a3fc0", "#1b1464", "⭐ 🪐 🚀", true],
  ["forest", "Forest", "🌲", "#2d6a4f", "#74a57f", "🍃 🍄"],
  ["neon", "Neon party", "🪩", "#d100d1", "#00c2d1", "✨ 🎵 🪩", true],
  ["birthday", "Birthday", "🎂", "#e0447c", "#4895ef", "🎈 🎂 🎁", true]
].forEach(([key, name, icon, a, b, items, rises]) =>
  THEMES[key] = season(name, icon, a, b, items.split(" "), rises));

THEMES.sepia = { name: "Sepia reading", icon: "📜", accent: "#8a6d3b", particles: [],
  css: "html { filter: sepia(0.55) !important; }" };

const customTheme = c => season(c.name || "My theme", "🎨", c.color, c.color2 || c.color, (c.emoji || "✨").split(" "), c.rises);

// Colors and greetings used by frames, popups and the loader.
Object.assign(THEMES.christmas, { accent: "#c8102e", hello: "Merry Christmas!" });
Object.assign(THEMES.valentines, { accent: "#d6336c", hello: "You are loved today." });
Object.assign(THEMES.halloween, { accent: "#d35400", hello: "Boo! Happy Halloween!" });
THEMES.newyear.hello = "Happy New Year!";
THEMES.birthday.hello = "Happy birthday!";

// Brightness: 1 is the original. Limits keep themes visible without glare.
const MIN_BRIGHT = 0.7, MAX_BRIGHT = 1.3;

function adjust(theme, value) {
  const level = Math.min(MAX_BRIGHT, Math.max(MIN_BRIGHT, Number(value) || 1));
  const shade = hex => "#" + hex.slice(1).match(/../g).map(pair => {
    const c = parseInt(pair, 16);
    const next = level < 1 ? c * level : c + (255 - c) * (level - 1);
    return Math.round(next).toString(16).padStart(2, "0");
  }).join("");
  const css = theme.css
    .replace(/#[0-9a-f]{6}/gi, shade)
    // Dark mode and sepia are page filters, so brightness joins the filter.
    .replace(/(html \{ filter: [^;!]+)/, `$1 brightness(${level})`) +
    `\n#ss-fx, .ss-emoji { filter: brightness(${level}); }`;
  return { ...theme, css, accent: theme.accent && shade(theme.accent) };
}
