// Add your own theme here; it shows up in the popup automatically.
const holiday = (accent, tint, extra = "") => `
  a, a * { color: ${accent} !important; }
  ::selection { background: ${accent} !important; color: #fff !important; }
  html { scrollbar-color: ${accent} ${tint}; }
  button, input, textarea, select { accent-color: ${accent}; border-color: ${accent} !important; }
  #ss-tint { background: ${tint}; }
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
      #ss-bar { background: repeating-linear-gradient(45deg,#c8102e 0 12px,#fff 12px 24px); }`)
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
