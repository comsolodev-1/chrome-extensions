// Is the page already dark? Checks the background at five spots.
function isPageDark() {
  const light = el => {
    const [r, g, b, a = 1] = (getComputedStyle(el).backgroundColor.match(/[\d.]+/g) || []).map(Number);
    return b === undefined || a < 0.5 ? null : (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  };
  const spots = [[0.5, 0.5], [0.1, 0.2], [0.9, 0.2], [0.1, 0.9], [0.9, 0.9]];
  const dark = spots.filter(([x, y]) => {
    for (const el of document.elementsFromPoint(innerWidth * x, innerHeight * y)) {
      const value = light(el);
      if (value !== null) return value < 0.4;
    }
    return false; // no background set means a white page
  });
  return dark.length >= 3;
}
