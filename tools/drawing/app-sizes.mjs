/** The app's own sizes and icons, read from its code, so that a drawing is compared with what the app has today. */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = join(dirname(fileURLToPath(import.meta.url)), '../../src');
const TOKENS = join(APP, 'styles/theme-tokens.css');
const ICONS = ['Icon.tsx', 'word-panel/WordPanelIcon.tsx'].map((file) => join(APP, 'app/components', file));
const PX_PER_REM = 16;
const SCREENS = ['phone', 'laptop'];
/** The style guide's two weights: read (400) and pressed or a heading (600). */
const WEIGHTS = [400, 600];
const SIZE_TOKEN = /--([a-z0-9-]+):\s*(?:([\d.]+)(px|rem)|var\(--([a-z0-9-]+)\));/g;

function sizesIn(css, known = {}) {
  const sizes = { ...known };
  for (const [, name, amount, unit, other] of css.matchAll(SIZE_TOKEN)) {
    const px = other ? sizes[other] : Number(amount) * (unit === 'rem' ? PX_PER_REM : 1);
    if (px !== undefined) sizes[name] = px;
  }
  return sizes;
}

/** Every size token as it is on a laptop, and as the rules for a phone change it. */
function tokensFor(screen, css) {
  const [everywhere] = css.split('@media');
  const laptop = sizesIn(everywhere);
  if (screen === 'laptop') return laptop;
  const forPhones = [...css.matchAll(/@media [^{]*\(max-width: 600px\) \{\s*:root \{([^}]*)\}/g)].map((match) => match[1]);
  return forPhones.reduce((sizes, rules) => sizesIn(rules, sizes), laptop);
}

const namedLike = (tokens, pattern) => Object.entries(tokens).filter(([name]) => pattern.test(name)).map(([, px]) => px);
const eachOnce = (sizes) => [...new Set(sizes)].sort((a, b) => a - b);

/**
 * What a drawing for this screen ("phone" or "laptop") may use, in px. `times` holds how much larger or smaller the
 * reader has made the letters, where a drawing shows that (1.3 for the word panel's largest).
 */
export function appSizes(screen, { css = readFileSync(TOKENS, 'utf8'), times = [] } = {}) {
  if (!SCREENS.includes(screen)) throw new Error(`The screen is "phone" or "laptop", not "${screen}".`);
  const tokens = tokensFor(screen, css);
  const inset = tokens['track-inset'];
  const between = namedLike(tokens, /^gap-/);
  const buttons = [tokens['control-h'], tokens['control-h-small'], tokens['answer-h'], tokens['row-h']];
  const letters = namedLike(tokens, /^text-(sm|base|lg|xl|2xl)$/);
  return {
    letters: eachOnce([1, ...times].flatMap((scale) => letters.map((px) => px * scale))),
    weights: WEIGHTS,
    between: eachOnce(between),
    inside: eachOnce([...between, ...namedLike(tokens, /^space-\d$/)]),
    corners: eachOnce([...namedLike(tokens, /radius/), tokens['radius-track'] - inset]),
    // A cell of a joined row is lower than a button by the track's edge above and below it.
    buttons: eachOnce([...buttons, tokens['control-h'] - 2 * inset]),
  };
}

/** The lines of every icon in the app, each written as in the drawing's `d`. */
export function appIconLines(code = ICONS.map((file) => readFileSync(file, 'utf8')).join('\n')) {
  return [...code.matchAll(/ d="([^"]+)"/g)].map((match) => match[1]);
}
