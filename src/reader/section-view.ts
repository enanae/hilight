/**
 * One book section shown inside a shadow root, so the book's CSS and the
 * app's CSS cannot reach each other. Used by the reader and the reference pane.
 */
import themeCss from '../styles/book-theme.css?inline';
import wordsCss from '../styles/book-words.css?inline';
import { DEFAULT_LEVELS } from '../levels/config';
import { levelsCss } from '../levels/marks';
import type { Section } from '../types';

export interface SectionView {
  /** The element that holds the section's HTML (inside the shadow root). */
  readonly content: HTMLElement;
  /** Replace the content and the book's CSS with the section's. */
  show(section: Section): void;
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
  appStyle.textContent = `${themeCss}\n${wordsCss}`;
  // Before the app's styles: the word rules there (names, the setting that hides unknown marks) win over a level's.
  const levelStyle = doc.createElement('style');
  levelStyle.textContent = levelCss;
  levelStyles.add(new WeakRef(levelStyle));
  const content = doc.createElement('div');
  content.id = 'hilight-book';
  content.className = 'book-content';
  shadow.replaceChildren(bookStyle, levelStyle, appStyle, content);

  return {
    content,
    show(section) {
      delete content.dataset.hlProbed;
      bookStyle.textContent = fallBackToBookFamily(relativeFontSizes(section.css));
      content.innerHTML = section.html;
      markEmptyBlocks(content);
      probeBookStyles(content);
      markLineArt(content);
    },
    clear() {
      bookStyle.textContent = '';
      content.replaceChildren();
    },
  };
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
 * alignment on once the book's has been read.
 */
function probeBookStyles(content: HTMLElement): void {
  const view = content.ownerDocument.defaultView;
  if (!view || !content.isConnected) return;
  // Every element is read before any is marked: a mark changes the styles, and the next read
  // would lay the whole section out again (a margin's computed value needs the layout).
  const keepAlign: HTMLElement[] = [];
  const gap: HTMLElement[] = [];
  const narrow: HTMLElement[] = [];
  for (const el of content.querySelectorAll<HTMLElement>(ALIGNED)) {
    const style = view.getComputedStyle(el);
    if (squeezed(el, style)) narrow.push(el);
    const align = style.textAlign;
    const farSide = style.direction === 'rtl' ? 'left' : 'right';
    if (align === 'center' || align === '-webkit-center' || align === 'end' || align === farSide) keepAlign.push(el);
    if (el.localName === 'p' && exceeds(style, [style.marginBlockStart, style.marginBlockEnd], MAX_PARAGRAPH_GAP_EM)) gap.push(el);
  }
  const unfloat = picturesBesideText(content, view);
  const top: HTMLElement[] = [];
  capTop(content, view, Number.parseFloat(view.getComputedStyle(content).fontSize) || 16, 0, top);
  for (const el of keepAlign) el.dataset.hlKeepAlign = '';
  for (const el of gap) el.dataset.hlGap = '';
  for (const el of top) el.dataset.hlTop = '';
  for (const el of narrow) el.dataset.hlNarrow = '';
  for (const el of unfloat) el.dataset.hlUnfloat = '';
  content.dataset.hlProbed = '';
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
function picturesBesideText(content: HTMLElement, view: Window): HTMLElement[] {
  const size = Number.parseFloat(view.getComputedStyle(content).fontSize) || 16;
  if (content.getBoundingClientRect().width >= ROOM_BESIDE_EM * size) return [];
  const floated = new Set<HTMLElement>();
  for (const picture of content.querySelectorAll<HTMLElement>('img, svg')) {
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

/**
 * Mark the pictures that are drawings in black on white paper
 * (data-hl-line-art), which book-theme.css lays onto the page in the theme's
 * colours: in dark, a scanned engraving would otherwise be a glaring white
 * box. Photographs and coloured pictures stay as they are. Each picture is
 * read once it has loaded; one that cannot be read is left alone.
 */
export function markLineArt(content: HTMLElement): void {
  for (const img of content.querySelectorAll('img')) {
    if (img.complete && img.naturalWidth > 0) markIfLineArt(img);
    else img.addEventListener('load', () => markIfLineArt(img), { once: true });
  }
}

function markIfLineArt(img: HTMLImageElement): void {
  const canvas = img.ownerDocument.createElement('canvas');
  canvas.width = SAMPLE_SIZE;
  canvas.height = SAMPLE_SIZE;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) return;
  try {
    context.drawImage(img, 0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
    if (isLineArt(context.getImageData(0, 0, SAMPLE_SIZE, SAMPLE_SIZE).data)) img.dataset.hlLineArt = '';
  } catch {
    // A picture from another origin cannot be read: it keeps its own colours.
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
