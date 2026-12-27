// Your own checking logic. Add to these lists to teach it more.
const TYPOS = { teh:'the', recieve:'receive', seperate:'separate', definately:'definitely', occured:'occurred',
  untill:'until', wich:'which', becuase:'because', thier:'their', alot:'a lot', dont:"don't", cant:"can't",
  doesnt:"doesn't", didnt:"didn't", isnt:"isn't", im:"I'm", wierd:'weird', tommorow:'tomorrow' };

const matchCase = (from, to) => /^[A-Z]/.test(from) ? to[0].toUpperCase() + to.slice(1) : to;

// Each rule: pattern, message, fix
const RULES = [
  [/\b([a-z]+) +\1\b/gi, 'Repeated word', m => m[1]],
  [/(?<=\S) {2,}(?=\S)/g, 'Extra spaces', () => ' '],
  [/ +(?=[,.!?;:](\s|$))/g, 'Space before punctuation', () => ''],
  [/(?<![\w.'’-])i(?=$|[\s,!?'’])/g, 'Capitalize "I"', () => 'I'],
  [/(?<=^|[.!?]\s+)[a-z](?=[a-z']*\b)/g, 'Start the sentence with a capital', m => m[0].toUpperCase()],
  [/\b(a)(?= +[aeio][a-z])/gi, 'Use "an" before a vowel sound', m => m[1] + 'n'],
  [/\b[a-z]+\b/gi, 'Possible typo', m => {
    const to = TYPOS[m[0].toLowerCase()];
    return to ? matchCase(m[0], to) : null;
  }]
];

function checkText(text, ignored = []) {
  const found = [];
  for (const [pattern, message, fixFor] of RULES) {
    for (const m of text.matchAll(pattern)) {
      const value = fixFor(m);
      if (value === null || ignored.includes(m[0].toLowerCase())) continue;
      const overlaps = found.some(f => m.index < f.offset + f.length && f.offset < m.index + m[0].length);
      if (!overlaps) found.push({ offset: m.index, length: m[0].length, message, replacements: [{ value }] });
    }
  }
  return found.sort((a, b) => a.offset - b.offset);
}
if (typeof module !== 'undefined') module.exports = checkText;
