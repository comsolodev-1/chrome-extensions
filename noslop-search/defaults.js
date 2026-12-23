const NOSLOP_DEFAULTS = {
  enabled: true,
  webOnly: false,       // Google: Web tab. DuckDuckGo: noai.duckduckgo.com
  hideAnswers: true,    // hide AI answer boxes
  hideSlop: true,       // hide results that match the slop phrases
  imageFilter: true,    // exclude AI-art terms in image searches
  pagePill: true,       // on-page "N hidden · Show" button
  theme: "auto",        // popup theme: auto | light | dark
  preAI: false,         // Google: pre-2023 results, ONLY for timeless searches
  aiScoreMode: "off",   // Gemini snippet check: off | label | hide
  syncKey: false,       // opt-in: also keep the API key in browser sync
  subscriptions: [],    // [{url, name, enabled}]
  blockedDomains: [
    "lexica.art", "civitai.com", "playgroundai.com",
    "nightcafe.studio", "openart.ai", "midjourney.com"
  ],
  slopPhrases: [
    "delve into", "in today's fast-paced", "ever-evolving landscape",
    "rich tapestry", "navigating the complexities", "as an ai language model",
    "unlock the power of", "in the realm of", "game-changer"
  ]
};

const NOSLOP_PRESETS = {
  light:    { webOnly: false, hideAnswers: true, hideSlop: false, imageFilter: false, preAI: false },
  balanced: { webOnly: false, hideAnswers: true, hideSlop: true,  imageFilter: true,  preAI: false },
  strict:   { webOnly: true,  hideAnswers: true, hideSlop: true,  imageFilter: true,  preAI: true }
};

const NOSLOP_SUGGESTED = [
  {
    name: "Huge AI Blocklist",
    url: "https://raw.githubusercontent.com/laylavish/uBlockOrigin-HUGE-AI-Blocklist/main/list_uBlacklist.txt",
    note: "About 1,600 sites with AI-generated images and content"
  }
];

const NOSLOP_AI_DAILY_CAP = 100;   // max Gemini snippet-check calls per day
const NOSLOP_AI_THRESHOLD = 70;    // score at or above this counts as "likely AI-written"

// Decides if a search is "timeless" (safe to limit to pre-2023 results).
// Needs an evergreen signal AND no time-sensitive signal.
const NOSLOP_TIME = /\b(news|latest|newest|new|today|tonight|tomorrow|yesterday|now|current|currently|recent|recently|trending|live|scores?|standings|schedule|fixtures?|prices?|cost|deals?|sale|stocks?|crypto|bitcoin|weather|forecast|election|polls?|vs|versus|review|reviews|release|released|update|updates|version|best|top|near me|open now|download|ai|chatgpt|gpt|claude|gemini|llm|copilot|openai|iphone|android|windows|ios|macos|samsung|tesla|api|sdk|framework|npm|react|nextjs|20[2-9]\d)\b/i;
const NOSLOP_EVERGREEN = /\b(history of|what is|what are|who was|meaning of|definition|define|origin of|origins of|why do|why does|how does|how do|how to|recipe|ingredients|theorem|proof|formula|equation|derivative|integral|explained|explanation|biography|poem|poetry|lyrics|symptoms of|causes of|difference between|synonyms?|etymology|convert|conversion|planets?|ancient|medieval|world war|philosophy|grammar|mythology|chemistry|physics|geometry|algebra|calculus|anatomy|trigonometry|photosynthesis|knitting|sourdough|gardening|woodworking)\b/i;
function noslopIsTimeless(q) {
  if (!q || q.split(/\s+/).length < 2) return false;
  if (/(site:|before:|after:|filetype:|intitle:|inurl:)/i.test(q)) return false;
  return NOSLOP_EVERGREEN.test(q) && !NOSLOP_TIME.test(q);
}

// Parses uBlacklist-style, hosts-file, uBlock-style and plain-domain lists.
// Returns a de-duplicated array of domains. Regex and path rules are skipped.
function noslopParseList(text, cap = 30000) {
  const out = new Set();
  for (let line of text.split(/\r?\n/)) {
    line = line.trim();
    if (!line || /^(#|!|\/|---|name:)/i.test(line)) continue;
    line = line.replace(/\s+#.*$/, "");
    const parts = line.split(/\s+/);
    if (parts.length >= 2 && /^(0\.0\.0\.0|127\.0\.0\.1|::1?)$/.test(parts[0])) line = parts[1];
    else if (parts.length > 1) continue;
    line = line.replace(/^\|\|/, "").replace(/\^.*$/, "")
      .replace(/^(\*|https?|ftp):\/\//i, "").replace(/^\*\./, "")
      .replace(/\/\*$/, "").replace(/\/$/, "").toLowerCase();
    if (line.startsWith("www.")) line = line.slice(4);
    if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(line)) continue;
    out.add(line);
    if (out.size >= cap) break;
  }
  return [...out];
}
