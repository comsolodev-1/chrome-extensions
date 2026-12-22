const NOSLOP_DEFAULTS = {
  enabled: true,
  webOnly: false,        // Google: force the "Web" tab (no AI Overviews)
  hideAnswers: true,    // hide AI answer boxes on every engine
  hideSlop: true,       // hide results that match the slop phrases
  imageFilter: true,    // Google Images: exclude AI image terms
  pagePill: true,       // small on-page "N hidden · Show" button
  theme: "auto",        // popup theme: auto | light | dark
  preAI: false,         // Google: pre-2023 results, ONLY for timeless searches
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

// Decides if a search is "timeless" (safe to limit to pre-2023 results).
// Needs an evergreen signal AND no time-sensitive signal.
const NOSLOP_TIME = /\b(news|latest|newest|new|today|tonight|tomorrow|yesterday|now|current|currently|recent|recently|trending|live|scores?|standings|schedule|fixtures?|prices?|cost|deals?|sale|stocks?|crypto|bitcoin|weather|forecast|election|polls?|vs|versus|review|reviews|release|released|update|updates|version|best|top|near me|open now|download|ai|chatgpt|gpt|claude|gemini|llm|copilot|openai|iphone|android|windows|ios|macos|samsung|tesla|api|sdk|framework|npm|react|nextjs|20[2-9]\d)\b/i;
const NOSLOP_EVERGREEN = /\b(history of|what is|what are|who was|meaning of|definition|define|origin of|origins of|why do|why does|how does|how do|how to|recipe|ingredients|theorem|proof|formula|equation|derivative|integral|explained|explanation|biography|poem|poetry|lyrics|symptoms of|causes of|difference between|synonyms?|etymology|convert|conversion|planets?|ancient|medieval|world war|philosophy|grammar|mythology|chemistry|physics|geometry|algebra|calculus|anatomy|trigonometry|photosynthesis|knitting|sourdough|gardening|woodworking)\b/i;
function noslopIsTimeless(q) {
  if (!q || q.split(/\s+/).length < 2) return false;
  if (/(site:|before:|after:|filetype:|intitle:|inurl:)/i.test(q)) return false;
  return NOSLOP_EVERGREEN.test(q) && !NOSLOP_TIME.test(q);
}

const NOSLOP_PRESETS = {
  light:    { webOnly: false, hideAnswers: true, hideSlop: false, imageFilter: false, preAI: false },
  balanced: { webOnly: false, hideAnswers: true, hideSlop: true,  imageFilter: true,  preAI: false },
  strict:   { webOnly: true,  hideAnswers: true, hideSlop: true,  imageFilter: true,  preAI: true }
};
