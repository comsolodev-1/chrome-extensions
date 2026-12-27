// Add your own theme here; it shows up in the popup automatically.
const holiday = (accent, tint, extra = "") => `
  a, a * { color: ${accent} !important; }
  ::selection { background: ${accent} !important; color: #fff !important; }
  html { scrollbar-color: ${accent} ${tint}; }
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
