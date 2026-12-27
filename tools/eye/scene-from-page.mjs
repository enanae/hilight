/**
 * Reads what stands on a page in the browser (Playwright): every visible word with its place, its look and the surface
 * it lies on. That is a "scene", which the eye simulation works on. See session.mjs for what the fields mean.
 *
 *   const scene = await sceneOnPage(page, {
 *     root: '.phone', text: '.book-text',
 *     looks: { word: '.open-word', definition: { text: 'firewood' }, level: '[data-level="learning"]', next: { x, y, w, h } },
 *   });
 *
 * A look is named by a selector, by words that stand on the page (`text`, not in the book's own text), or by its place
 * (`x` and `y` are its middle).
 */
export function sceneOnPage(page, options) {
  return page.evaluate(readScene, options);
}

/** Runs in the browser, so everything it needs is inside it. */
function readScene({ root = 'body', text, ignore = '', looks }) {
  const rootElement = document.querySelector(root);
  const frame = rootElement.getBoundingClientRect();
  /** Something this solid on top of a word hides it. */
  const HIDES = 0.8;
  const surfaces = [];
  const surfaceNumbers = new Map();
  const boxOf = (r) => ({ x: r.left - frame.left + r.width / 2, y: r.top - frame.top + r.height / 2, w: r.width, h: r.height });

  /** Red, green, blue and how solid it is. */
  function colourOf(css) {
    const [r, g, b, a = 1] = (css.match(/[\d.]+/g) ?? [0, 0, 0, 0]).map(Number);
    return { rgb: [r, g, b], solid: a };
  }
  const over = (top, under) => top.rgb.map((c, i) => Math.round(c * top.solid + under[i] * (1 - top.solid)));

  function hasEdge(style) {
    const border = ['Top', 'Bottom', 'Left', 'Right'].some((side) => parseFloat(style[`border${side}Width`]) > 0 && style[`border${side}Style`] !== 'none' && colourOf(style[`border${side}Color`]).solid > 0);
    return border || style.boxShadow !== 'none';
  }

  /** The surfaces under an element, from the page up to the nearest one. */
  function surfacesUnder(element) {
    if (element === rootElement) return [0];
    const below = surfacesUnder(element.parentElement);
    const style = getComputedStyle(element);
    const paint = colourOf(style.backgroundColor);
    const edge = hasEdge(style);
    if (style.display === 'inline' || (!paint.solid && !edge)) return below;
    if (!surfaceNumbers.has(element)) {
      const colour = over(paint, surfaces[below.at(-1)].colour);
      surfaceNumbers.set(element, surfaces.push({ colour, edge, ...boxOf(element.getBoundingClientRect()) }) - 1);
    }
    return [...below, surfaceNumbers.get(element)];
  }

  /** What is painted on the word itself: a highlight, an underline, an outline. */
  function markOn(element) {
    const marks = [];
    for (let e = element; e !== rootElement && getComputedStyle(e).display === 'inline'; e = e.parentElement) {
      const s = getComputedStyle(e);
      if (colourOf(s.backgroundColor).solid) marks.push(s.backgroundColor);
      if (s.boxShadow !== 'none') marks.push(s.boxShadow);
      if (s.outlineStyle !== 'none') marks.push('outline');
      if (s.textDecorationLine !== 'none') marks.push('underline');
    }
    return marks.join(' ');
  }

  function isVisible(element, rect) {
    const [x, y] = [rect.left + rect.width / 2, rect.top + rect.height / 2];
    if (rect.width < 1 || x < frame.left || x > frame.right || y < frame.top || y > frame.bottom) return false;
    const stack = document.elementsFromPoint(x, y);
    const own = stack.findIndex((e) => element.contains(e) || e.contains(element));
    return own >= 0 && stack.slice(0, own).every((e) => colourOf(getComputedStyle(e).backgroundColor).solid < HIDES);
  }

  const paper = colourOf(getComputedStyle(rootElement).backgroundColor);
  surfaces.push({ colour: over(paper, [255, 255, 255]), edge: false, ...boxOf(frame) });
  const hidden = ignore ? [...rootElement.querySelectorAll(ignore)] : [];
  for (const e of hidden) e.style.display = 'none';

  const words = [];
  const walker = document.createTreeWalker(rootElement, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const element = node.parentElement;
    if (element.closest('style,script')) continue;
    for (const match of node.data.matchAll(/\S+/g)) {
      const range = document.createRange();
      range.setStart(node, match.index);
      range.setEnd(node, match.index + match[0].length);
      const rect = range.getBoundingClientRect();
      if (!isVisible(element, rect)) continue;
      const style = getComputedStyle(element);
      const under = surfacesUnder(element);
      words.push({
        text: match[0], ...boxOf(rect), size: parseFloat(style.fontSize), bold: Number(style.fontWeight) >= 600,
        family: style.fontFamily.split(',')[0], ink: over(colourOf(style.color), surfaces[under.at(-1)].colour),
        mark: markOn(element), surfaces: under, book: Boolean(element.closest(text)),
      });
    }
  }

  function placeOf(look) {
    if (typeof look === 'string') return boxOf(rootElement.querySelector(look).getBoundingClientRect());
    if (!look.text) return look;
    const found = words.filter((w) => !w.book && w.text.startsWith(look.text)).sort((a, b) => b.size - a.size)[0];
    if (!found) throw new Error(`"${look.text}" is not on the page`);
    const { x, y, w, h } = found;
    return { x, y, w, h };
  }
  const places = Object.fromEntries(Object.entries(looks).map(([name, look]) => [name, placeOf(look)]));
  for (const e of hidden) e.style.display = '';
  const tidy = (o) => JSON.parse(JSON.stringify(o, (_, v) => (typeof v === 'number' ? Math.round(v * 10) / 10 : v)));
  return tidy({ page: { width: frame.width, height: frame.height }, words, surfaces, looks: places });
}
