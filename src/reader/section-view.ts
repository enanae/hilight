/**
 * One book section shown inside a shadow root, so the book's CSS and the
 * app's CSS cannot reach each other. Used by the reader and the reference pane.
 */
import themeCss from '../styles/book-theme.css?inline';
import wordsCss from '../styles/book-words.css?inline';
import tapHintCss from '../styles/panel-tap-hint.css?inline';
import knownShareCss from '../styles/known-share.css?inline';
import hoverCss from '../styles/hover.css?inline';
import { DEFAULT_LEVELS } from '../levels/config';
import { levelsCss } from '../levels/marks';
import type { Section } from '../types';
import { holdBack, isHeld, NOT_HELD, putBack } from './held-back';

export interface SectionView {
  /** The element that holds the section's HTML (inside the shadow root). */
  readonly content: HTMLElement;
  /**
   * Replace the content and the book's CSS with the section's. With firstChars, the blocks after about that many
   * characters of text are left out of the layout (see held-back.ts) until putBack brings them in.
   */
  show(section: Section, firstChars?: number): void;
  /** Bring about chars characters of text of the held blocks into the layout; returns whether any are still held. */
  putBack(chars: number): boolean;
  /** Whether the node is in a block still held out of the layout. */
  holds(node: Node | undefined): boolean;
  clear(): void;
}

/** The rules that give each level its mark (see levels/marks.ts), shared by every view; set by setLevelStyles. */
let levelCss = levelsCss(DEFAULT_LEVELS);
/** The level stylesheets of the views made so far; one whose view was dropped goes with its shadow root. */
const levelStyles = new Set<WeakRef<HTMLStyleElement>>();

/** Give every section view, made or to be made, these level rules. */
export function setLevelStyles(css: string): void {
  levelCss = css;
  for (const ref of levelStyles) {
    const style = ref.deref();
    if (style) style.textContent = css;
    else levelStyles.delete(ref);
  }
}

/** Fill host's shadow root (attaching one if needed) with the book's styles, the app's styles and an empty content element. */
export function createSectionView(host: HTMLElement): SectionView {
  const doc = host.ownerDocument;
  const shadow = host.shadowRoot ?? host.attachShadow({ mode: 'open' });
  const bookStyle = doc.createElement('style');
  const appStyle = doc.createElement('style');
  appStyle.textContent = `${themeCss}\n${wordsCss}\n${tapHintCss}\n${knownShareCss}\n${hoverCss}`;
  // Before the app's styles: the word rules there (names, the setting that hides unknown marks) win over a level's.
  const levelStyle = doc.createElement('style');
  levelStyle.textContent = levelCss;
  levelStyles.add(new WeakRef(levelStyle));
  const content = doc.createElement('div');
  content.id = 'hilight-book';
  content.className = 'book-content';
  shadow.replaceChildren(bookStyle, levelStyle, appStyle, content);

  let held: Element[] = [];
  let next = 0;
  return {
    content,
    show(section, firstChars) {
      delete content.dataset.hlProbed;
      bookStyle.textContent = fallBackToBookFamily(relativeFontSizes(section.css));
      content.innerHTML = section.html;
      // Held before the styles are read: reading one block's style works out every block's not held.
      held = firstChars === undefined ? [] : holdBack(content, firstChars);
      next = 0;
      markEmptyBlocks(content);
      probeBookStyles(content);
      markLineArt(content);
    },
    putBack(chars) {
      const from = next;
      next = putBack(held, from, chars);
      probeBookStyles(content, held.slice(from, next));
      if (next < held.length) return true;
      held = [];
      next = 0;
      return false;
    },
    holds(node) {
      return held.length > 0 && isHeld(node);
    },
    clear() {
      held = [];
      next = 0;
      bookStyle.textContent = '';
      content.replaceChildren();
    },
  };
}

/** The language of HiLight's own words: every line it puts in a book page is in it, whatever the book's language. */
export const APP_LANGUAGE = 'en';

/**
 * Mark an element as HiLight's own, in a book page: a line under a chapter's heading, a chapter or a tale's end, the
 * buttons above and below the text. book-theme.css (.hl-app-text) gives it, whatever the book's settings around it, the
 * app's direction, language, alignment, letter and word spacing, hyphenation and typeface: an English line in an Arabic
 * book took right to left, its full stop on the wrong side, and a justified Chinese book spread one letter by letter
 * (language check of 7 and 8 Dec). Words of the book inside it keep their own direction: put them in a <bdi>.
 */
export function appText<T extends HTMLElement>(el: T): T {
  el.classList.add('hl-app-text');
  el.lang = APP_LANGUAGE;
  el.dir = 'ltr';
  return el;
}

/**
 * A box placed in the book's text, with a shadow root of its own and HiLight's own text (appText): the word marking,
 * the place by characters and the parts' ids never see its text, the book's styles do not reach inside it, and a tap
 * in it is not a tap on the text around. `css` is the box's own rules after the app's.
 */
function appBox(doc: Document, className: string, css: string): { host: HTMLElement; body: HTMLElement } {
  const host = appText(doc.createElement('div'));
  host.classList.add(className);
  const shadow = host.attachShadow({ mode: 'open' });
  const style = doc.createElement('style');
  style.textContent = `${themeCss}\n${css}\n${hoverCss}`;
  const body = doc.createElement('div');
  shadow.replaceChildren(style, body);
  for (const type of ['pointerdown', 'pointerup', 'click', 'dblclick', 'contextmenu']) host.addEventListener(type, (event) => event.stopPropagation());
  return { host, body };
}

/** A chapter start box: the line under the chapter's heading (round A, MA5), in the text's column. */
const CHAPTER_START_CSS = `:host { display: block; contain: none !important; margin: 0 0 1.25em; }`;

/** A box placed in the book's text under a chapter's heading (appBox). */
export function chapterStartBox(doc: Document): { host: HTMLElement; body: HTMLElement } {
  return appBox(doc, 'hl-chapter-start-row', CHAPTER_START_CSS);
}

/** Inside a part-end box the card spans the text's column: the content has its padding already. */
const PART_END_CSS = `:host { display: block; contain: none !important; margin: 0 0 2rem; }
.hl-chapter-end { padding: 0; max-width: none; }`;

/** A box placed in the book's text between two of its parts (story: an end after each tale in one file; appBox). */
export function partEndBox(doc: Document): { host: HTMLElement; body: HTMLElement } {
  return appBox(doc, 'hl-part-end-row', PART_END_CSS);
}

const GENERIC_FAMILY = /\b(serif|sans-serif|monospace|cursive|fantasy|math|emoji|fangsong|system-ui|ui-[a-z-]+|inherit|initial|unset|revert|var)\b/i;

/**
 * A font-family list with no generic family at its end gets the reader's
 * typeface (--book-family) there. A book's own fonts are dropped with its
 * @font-face rules (see cleanCss), and a list of them alone would fall to the
 * browser's default face, often a sans for Chinese and Japanese.
 */
export function fallBackToBookFamily(css: string): string {
  return css.replace(/(font-family\s*:\s*)([^;}!]+)/gi, (whole, prefix: string, list: string) =>
    GENERIC_FAMILY.test(list) ? whole : `${prefix}${list.trimEnd()}, var(--book-family)${list.slice(list.trimEnd().length)}`,
  );
}

/** CSS font sizes of a keyword, relative to the browser's 16 px. */
const KEYWORD_SIZES: Record<string, number> = {
  'xx-small': 9 / 16,
  'x-small': 10 / 16,
  small: 13 / 16,
  medium: 1,
  large: 18 / 16,
  'x-large': 24 / 16,
  'xx-large': 2,
  'xxx-large': 3,
};

/**
 * The book's font sizes in rem, px, pt and keywords turned into em, so that
 * headings and small print keep their size relative to the text and follow
 * the reader's size. Body text is set to the reader's size in book-theme.css.
 */
export function relativeFontSizes(css: string): string {
  return css.replace(/(font-size\s*:\s*)(?:(\d*\.?\d+)(rem|px|pt)\b|([a-z-]+))/gi, (whole, prefix: string, n?: string, unit?: string, keyword?: string) => {
    if (keyword !== undefined) {
      const size = KEYWORD_SIZES[keyword.toLowerCase()];
      return size === undefined ? whole : `${prefix}${+size.toFixed(4)}em`;
    }
    const em = Number(n) / (unit!.toLowerCase() === 'rem' ? 1 : unit!.toLowerCase() === 'pt' ? 12 : 16);
    return `${prefix}${+em.toFixed(4)}em`;
  });
}

/** Elements whose alignment the reader sets, unless the book centres them or sets them to the far side. */
const ALIGNED = 'p, div, li, dd, blockquote';
/** How much space the book may leave between paragraphs, and above a section's first heading, in em. */
const MAX_PARAGRAPH_GAP_EM = 0.6;
const MAX_TOP_EM = 2;
/** Side margins the book may set on a block, in em, when they would leave its text a column narrower than NARROW_EM. */
const MAX_SIDE_EM = 1.5;
const NARROW_EM = 20;
/** How deep into a section's leading elements the space above is capped. */
const TOP_DEPTH = 4;

/**
 * Read the book's own styles where the reader's would replace them blindly,
 * and mark the exceptions for book-theme.css: elements the book centres or
 * aligns to the far side (data-hl-keep-align), paragraphs with more than
 * 0.6em between them (data-hl-gap), leading elements with more than 2em
 * above them (data-hl-top), and blocks whose side margins leave a column
 * under 20em wide (data-hl-narrow). data-hl-probed on the content turns the reader's
 * alignment on once the book's has been read. With blocks, only those blocks are read (put back after being held);
 * without, every block not held.
 */
function probeBookStyles(content: HTMLElement, blocks?: Element[]): void {
  const view = content.ownerDocument.defaultView;
  if (!view || !content.isConnected) return;
  // Every element is read before any is marked: a mark changes the styles, and the next read
  // would lay the whole section out again (a margin's computed value needs the layout).
  const keepAlign: HTMLElement[] = [];
  const gap: HTMLElement[] = [];
  const narrow: HTMLElement[] = [];
  const within = (selector: string) =>
    blocks
      ? blocks.flatMap((block) => [...(block.matches(selector) ? [block as HTMLElement] : []), ...block.querySelectorAll<HTMLElement>(selector)])
      : [...content.querySelectorAll<HTMLElement>(`:is(${selector})${NOT_HELD}`)];
  for (const el of within(ALIGNED)) {
    const style = view.getComputedStyle(el);
    if (squeezed(el, style)) narrow.push(el);
    const align = style.textAlign;
    const farSide = style.direction === 'rtl' ? 'left' : 'right';
    if (align === 'center' || align === '-webkit-center' || align === 'end' || align === farSide) keepAlign.push(el);
    if (el.localName === 'p' && exceeds(style, [style.marginBlockStart, style.marginBlockEnd], MAX_PARAGRAPH_GAP_EM)) gap.push(el);
  }
  const unfloat = picturesBesideText(content, view, within('img, svg'));
  const top: HTMLElement[] = [];
  if (!blocks) capTop(content, view, Number.parseFloat(view.getComputedStyle(content).fontSize) || 16, 0, top);
  for (const el of keepAlign) el.dataset.hlKeepAlign = '';
  for (const el of gap) el.dataset.hlGap = '';
  for (const el of top) el.dataset.hlTop = '';
  for (const el of narrow) el.dataset.hlNarrow = '';
  for (const el of unfloat) el.dataset.hlUnfloat = '';
  if (!blocks) content.dataset.hlProbed = '';
}

/**
 * Mark paragraphs and divs that hold only line breaks and white space
 * (data-hl-empty), which book-theme.css hides: books use them as blank lines,
 * which open gaps above the text and, in vertical text, empty columns. A
 * scene break with a mark in it ("＊") has text and stays. Blocks that hold
 * a picture and no text are marked too (data-hl-figure), to be centred.
 */
export function markEmptyBlocks(content: HTMLElement): void {
  for (const el of content.querySelectorAll<HTMLElement>('p, div')) {
    if (el.textContent?.trim()) continue;
    if (!el.querySelector(':not(br)')) el.dataset.hlEmpty = '';
    // A picture alone in its block (a cover, a plate) is centred, whatever the paragraphs' alignment.
    else if (el.querySelector('img, svg')) el.dataset.hlFigure = '';
  }
}

/** A text column narrower than this, in em of its text, has no room for a picture beside the text. */
const ROOM_BESIDE_EM = 30;

/**
 * The floated pictures (and blocks holding only pictures) of a column too
 * narrow to set text beside them: on a phone two of them leave the text one
 * word a line between them. book-theme.css puts each on a line of its own.
 */
function picturesBesideText(content: HTMLElement, view: Window, pictures: HTMLElement[]): HTMLElement[] {
  if (pictures.length === 0) return [];
  const size = Number.parseFloat(view.getComputedStyle(content).fontSize) || 16;
  if (content.getBoundingClientRect().width >= ROOM_BESIDE_EM * size) return [];
  const floated = new Set<HTMLElement>();
  for (const picture of pictures) {
    // The picture, or the nearest block around it that holds no text, may be what floats.
    for (let el: HTMLElement | null = picture; el && el !== content && !el.textContent?.trim(); el = el.parentElement) {
      if (view.getComputedStyle(el).float !== 'none') floated.add(el);
    }
  }
  return [...floated];
}

/**
 * Whether the book's side margins squeeze a block into a narrow column: a
 * dedication set 30% from the left reads one or two words a line on a phone.
 */
function squeezed(el: HTMLElement, style: CSSStyleDeclaration): boolean {
  const size = Number.parseFloat(style.fontSize) || 16;
  const sides = [style.marginInlineStart, style.marginInlineEnd, style.paddingInlineStart, style.paddingInlineEnd];
  return exceeds(style, sides, 2 * MAX_SIDE_EM, true, size) && el.getBoundingClientRect().width < NARROW_EM * size;
}

/** The size pictures are read at to tell drawings from photographs: small, so that reading costs nothing. */
const SAMPLE_SIZE = 24;
/** The most colour a drawing's pixels may have, as the spread of red, green and blue out of 255. */
const MAX_GREY_SPREAD = 24;
/** The share of a drawing's pixels that are paper: near white. */
const MIN_PAPER_SHARE = 0.5;
const PAPER = 200;

/** The longest side a drawing is redrawn at as ink alone (see inkOnly): enough for any screen, cheap to redraw. */
const MAX_INK_SIDE = 2048;
/** Ink lighter than this share of white is paper: a scan's paper is never quite white. */
const PAPER_LEVEL = 0.9;

/** The ink-only copies of the shown section's drawings, released when the next section is shown. */
let inkUrls: string[] = [];

/**
 * Mark the pictures that are drawings in black on white paper
 * (data-hl-line-art) and show each as its ink alone, on no paper: the page
 * shows through where the paper was, in every theme and browser, and
 * book-theme.css turns the ink light in dark. A scanned engraving is
 * otherwise a glaring white box on a dark page, or a lighter box on sepia.
 * Photographs and coloured pictures stay as they are. Each picture is read
 * once it has loaded; one that cannot be read is left alone.
 */
export function markLineArt(content: HTMLElement): void {
  for (const url of inkUrls) URL.revokeObjectURL(url);
  inkUrls = [];
  for (const img of content.querySelectorAll('img')) {
    if (img.complete && img.naturalWidth > 0) markIfLineArt(img);
    else img.addEventListener('load', () => markIfLineArt(img), { once: true });
  }
}

function markIfLineArt(img: HTMLImageElement): void {
  if (img.dataset.hlLineArt !== undefined || !img.isConnected) return;
  const sample = drawn(img, SAMPLE_SIZE, SAMPLE_SIZE);
  if (!sample || !isLineArt(sample.getImageData(0, 0, SAMPLE_SIZE, SAMPLE_SIZE).data)) return;
  img.dataset.hlLineArt = '';
  const scale = Math.min(1, MAX_INK_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
  const width = Math.max(1, Math.round(img.naturalWidth * scale));
  const height = Math.max(1, Math.round(img.naturalHeight * scale));
  const full = drawn(img, width, height);
  if (!full) return;
  const pixels = full.getImageData(0, 0, width, height);
  inkOnly(pixels.data);
  full.putImageData(pixels, 0, 0);
  full.canvas.toBlob((blob) => {
    if (!blob || !img.isConnected) return;
    const url = URL.createObjectURL(blob);
    inkUrls.push(url);
    // A copy drawn smaller than the picture keeps the picture's size on the page.
    if (scale < 1 && !img.getAttribute('width') && !img.style.width) img.style.width = `${img.getBoundingClientRect().width || img.naturalWidth}px`;
    img.removeAttribute('srcset');
    img.src = url;
  });
}

/** A canvas of the given size with the picture drawn on it, or null when the picture cannot be read (another origin). */
function drawn(img: HTMLImageElement, width: number, height: number): CanvasRenderingContext2D | null {
  const canvas = img.ownerDocument.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) return null;
  try {
    context.drawImage(img, 0, 0, width, height);
    context.getImageData(0, 0, 1, 1);
    return context;
  } catch {
    return null;
  }
}

/**
 * Turn RGBA pixels of a drawing into its ink alone: black, as opaque as the
 * pixel was dark. Paper (lighter than PAPER_LEVEL) becomes transparent, and
 * the greys between keep their share of ink.
 */
export function inkOnly(pixels: Uint8ClampedArray): void {
  for (let i = 0; i < pixels.length; i += 4) {
    const light = (pixels[i]! + pixels[i + 1]! + pixels[i + 2]!) / (3 * 255);
    const ink = Math.max(0, Math.min(1, (PAPER_LEVEL - light) / PAPER_LEVEL));
    pixels[i] = 0;
    pixels[i + 1] = 0;
    pixels[i + 2] = 0;
    pixels[i + 3] = Math.round(ink * pixels[i + 3]!);
  }
}

/** Whether RGBA pixels are grey throughout and mostly paper; transparent pixels count as paper. */
export function isLineArt(pixels: Uint8ClampedArray): boolean {
  let paper = 0;
  const count = pixels.length / 4;
  for (let i = 0; i < pixels.length; i += 4) {
    const [r, g, b, a] = [pixels[i]!, pixels[i + 1]!, pixels[i + 2]!, pixels[i + 3]!];
    if (a < 128) {
      paper++;
      continue;
    }
    if (Math.max(r, g, b) - Math.min(r, g, b) > MAX_GREY_SPREAD) return false;
    if (Math.min(r, g, b) >= PAPER) paper++;
  }
  return count > 0 && paper / count >= MIN_PAPER_SHARE;
}

/** Whether any of the lengths (or their sum) is more than `em` times the element's font size. */
function exceeds(style: CSSStyleDeclaration, lengths: (string | undefined)[], em: number, sum = false, size = Number.parseFloat(style.fontSize) || 16): boolean {
  const values = lengths.map((length) => Number.parseFloat(length ?? '') || 0);
  return sum ? values.reduce((a, b) => a + b, 0) > em * size : values.some((v) => v > em * size);
}

/** Mark the elements before and around a section's first text that leave more than 2em of the text's size above it. */
function capTop(parent: Element, view: Window, size: number, depth: number, marked: HTMLElement[]): void {
  for (const child of parent.children) {
    const style = view.getComputedStyle(child);
    if (exceeds(style, [style.marginBlockStart, style.paddingBlockStart], MAX_TOP_EM, true, size)) {
      marked.push(child as HTMLElement);
    }
    if (child.textContent?.trim() || child.matches('img, svg') || child.querySelector('img, svg')) {
      if (depth < TOP_DEPTH) capTop(child, view, size, depth + 1, marked);
      return;
    }
  }
}
