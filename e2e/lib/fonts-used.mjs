/**
 * Which typeface each piece of text on the page is actually drawn in (Ane, 10 Dec 2026: "are we using the correct
 * fonts all across the app?"). The style guide (section 6) and design.md set two faces:
 *
 * - the book's face for text in the language being learned: Literata for Latin, Greek and Cyrillic, and the script's
 *   own face that comes with the app for Korean, Japanese, Chinese, Arabic, Hindi and Thai;
 * - the device's own face for everything the app says or that a reader presses.
 *
 * The browser, not the style sheet, decides which face draws a letter: a Korean word given Literata falls through
 * Literata (no Hangul) to whatever the device has, which on an iPhone is a sans-serif, not the book's face. So this
 * asks Chrome (CSS.getPlatformFontsForNode) what drew the glyphs of each visible element with text of its own.
 *
 * Each element is reported with whether it is in the book's language (it or an ancestor has a lang that is not the
 * app's), the face(s) that drew it and whether each came with the app (isCustomFont: a web font) or from the device.
 *
 * Used by e2e/screens.mjs --faces (beside the pictures, faces.json) and by e2e/book-faces.e2e.mjs (the guard).
 */

/** Faces that come with the app, by script: what text in the book's language must be drawn in. */
export const BOOK_FACES = {
  latin: ['Literata Variable'],
  ko: ['Noto Serif KR'],
  ja: ['Zen Old Mincho'],
  zh: ['Noto Serif SC', 'Noto Serif TC'],
  ar: ['Scheherazade New'],
  hi: ['Eczar'],
  th: ['Noto Sans Thai Looped'],
};

/** Every face the app ships: a book-language letter drawn in anything else is in a face of the device's. */
const SHIPPED = Object.values(BOOK_FACES).flat().map((name) => name.replace(/ Variable$/, ''));

/** Whether a face Chrome names ("Literata", "Noto Serif SC ExtraLight SemiBold") is one of these families. */
const isFamily = (name, families) => families.some((family) => name.startsWith(family.replace(/ Variable$/, '')));

/**
 * Measure the page as it stands. Returns one entry per visible element with text of its own:
 * { text, where, lang, bookLang, family, fonts: [{ name, glyphs, shipped }] }.
 * `within`: only elements inside these (a CSS selector, looked up through shadow roots too).
 */
export async function fontsUsed(page, { within = null, limit = 600 } = {}) {
  const session = page.session;
  await session.send('DOM.enable');
  await session.send('CSS.enable');
  // The whole tree, shadow roots included, so that nodes found below have ids.
  await session.send('DOM.getDocument', { depth: -1, pierce: true });
  const entries = await page.evaluate(collect, { within, limit });
  const out = [];
  for (let i = 0; i < entries.length; i++) {
    const { result } = await session.send('Runtime.evaluate', { expression: `window.__fontsUsed[${i}]` });
    if (!result?.objectId) continue;
    const { nodeId } = await session.send('DOM.requestNode', { objectId: result.objectId }).catch(() => ({}));
    if (!nodeId) continue;
    const { fonts = [] } = await session.send('CSS.getPlatformFontsForNode', { nodeId }).catch(() => ({}));
    const used = fonts
      .filter((font) => font.glyphCount > 0)
      .map((font) => ({ name: font.familyName, glyphs: font.glyphCount, shipped: font.isCustomFont || isFamily(font.familyName, SHIPPED) }));
    if (used.length > 0) out.push({ ...entries[i], fonts: used });
  }
  await page.evaluate(() => delete window.__fontsUsed);
  return out;
}

/** The script a run of text is in, as BOOK_FACES names it. */
export function scriptOf(text) {
  if (/[가-힯ᄀ-ᇿ㄰-㆏]/.test(text)) return 'ko';
  if (/[぀-ヿ]/.test(text)) return 'ja';
  if (/[一-鿿㐀-䶿]/.test(text)) return 'cjk';
  if (/[؀-ۿݐ-ݿ]/.test(text)) return 'ar';
  if (/[ऀ-ॿ]/.test(text)) return 'hi';
  if (/[฀-๿]/.test(text)) return 'th';
  if (/\p{L}/u.test(text)) return 'latin';
  return null;
}

/**
 * What is wrong with one entry, or null. Book-language text must be drawn in a face that comes with the app for its
 * script (the letters, not the punctuation); interface text must not be drawn in a book face (it is the device's).
 * `book: true` when the entry is the book's own text (no judgement on interface text then).
 */
export function fontProblem(entry, { titles = [] } = {}) {
  const script = scriptOf(entry.text);
  if (!script) return null;
  const lettersIn = entry.fonts.filter((font) => font.glyphs > 0);
  if (entry.bookLang) {
    const wanted = script === 'cjk' ? [...BOOK_FACES.ja, ...BOOK_FACES.zh] : script === 'latin' ? BOOK_FACES.latin : BOOK_FACES[script];
    const device = lettersIn.filter((font) => !font.shipped);
    // A few glyphs from the device (a quote mark, an ellipsis, a rare character) are not the point; most of the text is.
    const deviceGlyphs = device.reduce((sum, font) => sum + font.glyphs, 0);
    const all = lettersIn.reduce((sum, font) => sum + font.glyphs, 0);
    if (deviceGlyphs > Math.max(1, all * 0.2)) return { kind: 'device-face-on-book-text', wanted, got: device.map((font) => font.name) };
    if (!lettersIn.some((font) => isFamily(font.name, wanted))) return { kind: 'wrong-book-face', wanted, got: lettersIn.map((font) => font.name) };
    return null;
  }
  // Chrome counts a child's glyphs with its parent's: a book word inside a sentence of the app's is not the sentence.
  const all = lettersIn.reduce((sum, font) => sum + font.glyphs, 0);
  const bookFace = lettersIn.find((font) => isFamily(font.name, SHIPPED) && font.glyphs > all / 2);
  if (bookFace && !titles.some((selector) => entry.where.includes(selector))) return { kind: 'book-face-on-interface-text', got: [bookFace.name] };
  return null;
}

/** Runs in the page: the visible elements with text of their own, kept in window.__fontsUsed for the CDP calls. */
function collect({ within, limit }) {
  const appLang = (document.documentElement.lang || 'en').toLowerCase().split('-')[0];
  const roots = [];
  const walkRoots = (root) => {
    roots.push(root);
    for (const el of root.querySelectorAll('*')) if (el.shadowRoot) walkRoots(el.shadowRoot);
  };
  walkRoots(document);
  const scope = within ? roots.flatMap((root) => [...root.querySelectorAll(within)]) : null;
  const inScope = (el) => !scope || scope.some((outer) => outer.contains(el) || outer.shadowRoot?.contains(el));
  const langOf = (el) => {
    for (let node = el; node; node = node.parentElement ?? node.getRootNode()?.host ?? null) {
      if (node.nodeType === 1 && node.hasAttribute('lang')) return node.getAttribute('lang');
    }
    return appLang;
  };
  const where = (el) => {
    const parts = [];
    for (let node = el; node && parts.length < 3; node = node.parentElement ?? node.getRootNode()?.host ?? null) {
      if (node.nodeType !== 1) break;
      const classes = [...node.classList].filter((c) => !/^(is-|has-)/.test(c)).slice(0, 2);
      parts.unshift(node.localName + (classes.length ? '.' + classes.join('.') : ''));
    }
    return parts.join(' > ');
  };
  const found = [];
  const entries = [];
  for (const root of roots) {
    for (const el of root.querySelectorAll('*')) {
      if (found.length >= limit) break;
      if (['script', 'style', 'noscript', 'template', 'svg', 'title'].includes(el.localName) || el.closest('svg')) continue;
      const own = [...el.childNodes].filter((node) => node.nodeType === 3).map((node) => node.textContent).join('').trim();
      if (!own || !/\p{L}/u.test(own)) continue;
      if (!inScope(el)) continue;
      const box = el.getBoundingClientRect();
      if (box.width < 1 || box.height < 1 || box.bottom < 0 || box.top > innerHeight || box.right < 0 || box.left > innerWidth) continue;
      const style = getComputedStyle(el);
      if (style.visibility === 'hidden' || Number(style.opacity) === 0) continue;
      if (el.checkVisibility && !el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue;
      // Text for screen readers only (.visually-hidden): no face is seen.
      if (box.width <= 1 && box.height <= 1) continue;
      if (style.clipPath === 'inset(50%)' || style.clip === 'rect(0px, 0px, 0px, 0px)') continue;
      const lang = langOf(el);
      found.push(el);
      entries.push({
        text: own.replace(/\s+/g, ' ').slice(0, 60),
        where: where(el),
        lang,
        bookLang: lang.toLowerCase().split('-')[0] !== appLang,
        family: style.fontFamily.split(',')[0].trim().replace(/^["']|["']$/g, ''),
      });
    }
  }
  window.__fontsUsed = found;
  return entries;
}
