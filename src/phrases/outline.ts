/**
 * The selection on the page (story SL1, Ane's Study 3, 7 Dec): a soft ink
 * fill around a phrase being chosen or whose sheet is open, and the same fill
 * around the one word in focus (SL3), spaces between the words included, with
 * no stroke (book-words.css, .hl-phrase-outline). It is an SVG laid over
 * the text (no element of the text changes, so nothing moves), made of the
 * phrase's line fragments: fragments on neighbouring lines that overlap along
 * the line are joined into one shape; fragments that do not overlap (the end
 * of one line and the start of the next, when the phrase is short) are two
 * shapes. Lines run top to bottom, or right to left in vertical text.
 */

/** Space between the text and the edge of the fill. */
const PAD_PX = 3;
/** Along the line in Chinese and Japanese, where words have no space beside them: less, so the fill clears the next character. */
const PAD_CLOSE_PX = 1;

import { canAnimate, motionEase, motionMs } from '../motion';

const OUTLINE_CLASS = 'hl-phrase-outline';
const SVG = 'http://www.w3.org/2000/svg';

/** A line fragment in the text's own directions: `a0..a1` along the line, `b0..b1` across it (in the order lines follow each other). */
interface Fragment {
  a0: number;
  a1: number;
  b0: number;
  b1: number;
}

/**
 * The fragments of boxes, one per line, in line order: boxes whose middles
 * across the lines are closer than half the shorter box's height are on one
 * line, and their extent along it is joined. The boxes of neighbouring lines
 * may overlap across the lines (a font's box can be taller than the line's
 * height, as in Safari with tight spacing); their middles are a whole line
 * apart, so they stay two lines.
 */
export function lineFragments(rects: Iterable<{ left: number; right: number; top: number; bottom: number }>, vertical: boolean): Fragment[] {
  const lines: Fragment[] = [];
  for (const r of rects) {
    if (r.right - r.left <= 0 || r.bottom - r.top <= 0) continue;
    // Vertical-rl: along the line is down the screen, lines follow each other leftwards (b grows as x falls).
    const f: Fragment = vertical ? { a0: r.top, a1: r.bottom, b0: -r.right, b1: -r.left } : { a0: r.left, a1: r.right, b0: r.top, b1: r.bottom };
    const middle = (f.b0 + f.b1) / 2;
    const line = lines.find((l) => Math.abs((l.b0 + l.b1) / 2 - middle) < Math.min(l.b1 - l.b0, f.b1 - f.b0) / 2);
    if (line) {
      line.a0 = Math.min(line.a0, f.a0);
      line.a1 = Math.max(line.a1, f.a1);
      line.b0 = Math.min(line.b0, f.b0);
      line.b1 = Math.max(line.b1, f.b1);
    } else {
      lines.push(f);
    }
  }
  return lines.sort((x, y) => x.b0 - y.b0);
}

/**
 * The outline's shapes as closed polygons, in the fragments' own directions:
 * each fragment grown by `pad`, neighbouring lines meeting halfway between
 * them, and lines that overlap along the line joined into one polygon.
 */
export function outlineShapes(lines: Fragment[], pad = PAD_PX, padAlong = pad): [number, number][][] {
  const grown = lines.map((l) => ({ a0: l.a0 - padAlong, a1: l.a1 + padAlong, b0: l.b0 - pad, b1: l.b1 + pad }));
  // Lines that follow each other meet halfway, so that the shape has no gap between them.
  for (let i = 0; i + 1 < grown.length; i++) {
    const here = grown[i]!;
    const next = grown[i + 1]!;
    const middle = (lines[i]!.b1 + lines[i + 1]!.b0) / 2;
    here.b1 = middle;
    next.b0 = middle;
  }
  const groups: (typeof grown)[] = [];
  for (const [i, line] of grown.entries()) {
    const last = groups.at(-1);
    const previous = grown[i - 1];
    if (last && previous && line.a0 < previous.a1 && line.a1 > previous.a0) last.push(line);
    else groups.push([line]);
  }
  return groups.map((group) => {
    // Down the far side, then back up the near side.
    const points: [number, number][] = [[group[0]!.a0, group[0]!.b0]];
    for (const [i, line] of group.entries()) {
      points.push([line.a1, line.b0], [line.a1, line.b1]);
      if (i + 1 < group.length) points.push([group[i + 1]!.a1, line.b1]);
    }
    const lastLine = group.at(-1)!;
    points.push([lastLine.a0, lastLine.b1]);
    for (let i = group.length - 1; i > 0; i--) {
      points.push([group[i]!.a0, group[i]!.b0], [group[i - 1]!.a0, group[i]!.b0]);
    }
    return points;
  });
}

/** The corners' radius, as the mockup's (Study 3). */
const RADIUS_PX = 7;

/**
 * An SVG path through a closed polygon with rounded corners: repeated points
 * and points on a straight edge are dropped, and each corner is cut by a
 * curve no longer than half of either edge beside it.
 */
export function roundedPath(points: [number, number][], radius = RADIUS_PX): string {
  const same = (p: [number, number], q: [number, number]) => Math.abs(p[0] - q[0]) < 0.01 && Math.abs(p[1] - q[1]) < 0.01;
  let corners = points.filter((p, i) => !same(p, points[(i + points.length - 1) % points.length]!));
  // Drop points on a straight line between their neighbours.
  corners = corners.filter((p, i) => {
    const a = corners[(i + corners.length - 1) % corners.length]!;
    const b = corners[(i + 1) % corners.length]!;
    return Math.abs((p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0])) > 0.01;
  });
  if (corners.length < 3) return '';
  const toward = (from: [number, number], to: [number, number], d: number): [number, number] => {
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1;
    return [from[0] + ((to[0] - from[0]) * d) / length, from[1] + ((to[1] - from[1]) * d) / length];
  };
  const f = (p: [number, number]) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`;
  const parts = corners.map((p, i) => {
    const a = corners[(i + corners.length - 1) % corners.length]!;
    const b = corners[(i + 1) % corners.length]!;
    const r = Math.min(radius, Math.hypot(p[0] - a[0], p[1] - a[1]) / 2, Math.hypot(p[0] - b[0], p[1] - b[1]) / 2);
    return `${i === 0 ? 'M' : 'L'}${f(toward(p, a, r))} Q${f(p)} ${f(toward(p, b, r))}`;
  });
  return `${parts.join(' ')} Z`;
}

/**
 * The boxes of the printed characters from the start of `first` to the end of
 * `last`: one per run of characters that are not spaces, per line. A range's
 * own boxes can include the space at the end of a line, which some browsers
 * draw to the line's far edge (an empty box after a short line's last word);
 * runs without spaces end at the last character on each line.
 */
export function textBoxes(first: HTMLElement, last: HTMLElement): DOMRect[] {
  const doc = first.ownerDocument;
  const whole = doc.createRange();
  whole.setStartBefore(first);
  whole.setEndAfter(last);
  const root = whole.commonAncestorContainer;
  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const boxes: DOMRect[] = [];
  const range = doc.createRange();
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!whole.intersectsNode(node)) continue;
    const text = node as Text;
    for (const run of text.data.matchAll(/\S+/gu)) {
      range.setStart(text, run.index);
      range.setEnd(text, run.index + run[0].length);
      boxes.push(...range.getClientRects());
    }
  }
  return boxes;
}

/** An outline over the text, drawn by one of the functions below: its overlay, and what redraws it when the page is laid out anew. */
interface Overlay {
  drawn: { element: HTMLElement; redraw: () => void } | null;
  /** Where its shapes' corner was last drawn on the screen. */
  at: { left: number; top: number } | null;
  readonly className: string;
  /** Space between the text and the line, and the corners' radius. */
  readonly pad: number;
  readonly radius: number;
  readonly onResize: () => void;
}

function overlay(className: string, pad: number, radius: number): Overlay {
  const made: Overlay = { drawn: null, at: null, className, pad, radius, onResize: () => made.drawn?.redraw() };
  return made;
}

/** The phrase's fill, the fill of the one word in focus, and the dashed outline around a name the word's line guesses (story NM3). */
const phraseOverlay = overlay(OUTLINE_CLASS, PAD_PX, RADIUS_PX);
// Its own class, not the phrase's: tests and the reader's helpers count the phrase's.
const wordOverlay = overlay('hl-word-fill', PAD_PX, RADIUS_PX);
// The thin ring left on a word whose panel closed at a page turn (word panel story WP9), so the eye finds it again.
const ringOverlay = overlay('hl-word-ring', PAD_PX, RADIUS_PX);
// Further out and rounder than the word's fill inside it, as the mockup draws it.
const guessOverlay = overlay(`${OUTLINE_CLASS} hl-name-guess`, 6, 9);

/** Whether the phrase's fill is at half strength, one of its words being open (SL4). */
let halfStrength = false;

/**
 * Draw the phrase's fill at half strength while one of the phrase's words is
 * the thing in focus, so that the word's own fill stands out (SL4).
 */
export function quietOutline(next: boolean): void {
  halfStrength = next;
  phraseOverlay.drawn?.element.classList.toggle('hl-phrase-outline-quiet', halfStrength);
  showWordFillIfAlone();
}

/** Remove the phrase's fill. */
export function clearOutline(): void {
  clear(phraseOverlay);
  showWordFillIfAlone();
}

/**
 * The word in focus has no fill of its own while a phrase is being chosen
 * (SL4): the phrase's fill shows it. It has while the phrase steps back for it.
 */
function showWordFillIfAlone(): void {
  wordOverlay.drawn?.element.toggleAttribute('hidden', phraseOverlay.drawn !== null && !halfStrength);
}

/** Draw the fill around the one word in focus, from its first piece to its last (SL3), replacing the one before. */
export function drawWordFill(first: HTMLElement, last: HTMLElement): void {
  draw(wordOverlay, first, last);
  showWordFillIfAlone();
}

/** Draw the thin ring around a word whose panel just closed at a page turn (WP9), replacing the one before. */
export function drawWordRing(first: HTMLElement, last: HTMLElement): void {
  draw(ringOverlay, first, last);
}

/** Remove the ring a page turn left on a word. */
export function clearWordRing(): void {
  clear(ringOverlay);
}

/**
 * The next fill of the word in focus glides there from where the present one is, along the text, so the eye can
 * follow the step to the next word (motion round 1, study B, 9 Dec: 23 of 66 readers' first choice). Called by a
 * step to a word already on screen; a fill drawn for a tap, or more than a moment later, appears where it is.
 */
export function glideNextWordFill(): void {
  glideFrom = wordOverlay.at && wordOverlay.drawn ? { ...wordOverlay.at, asked: Date.now() } : null;
}
let glideFrom: { left: number; top: number; asked: number } | null = null;
/** A glide asked for longer ago than this is not the step's own (the fill is drawn in the next frame). */
const GLIDE_ASKED_MS = 250;
/** Further than this, the eye cannot follow a glide in its short time: the fill appears there. */
const GLIDE_FURTHEST_PX = 480;

function glide(svg: SVGSVGElement, left: number, top: number): void {
  const from = glideFrom;
  glideFrom = null;
  if (!from || Date.now() - from.asked > GLIDE_ASKED_MS || !canAnimate(svg)) return;
  const dx = from.left - left;
  const dy = from.top - top;
  if ((dx === 0 && dy === 0) || Math.hypot(dx, dy) > GLIDE_FURTHEST_PX) return;
  svg.animate([{ translate: `${dx}px ${dy}px` }, { translate: '0 0' }], { duration: motionMs('--dur-fast'), easing: motionEase('--ease-arrive') });
}

/** Remove the fill of the word in focus. */
export function clearWordFill(): void {
  clear(wordOverlay);
}

/** How far the fill stands off the text along the line, for a word span: closer in Chinese, Japanese and Thai (no spaces). */
export function padAlongFor(word: HTMLElement): number {
  return word.closest(':lang(zh), :lang(ja), :lang(th)') ? PAD_CLOSE_PX : PAD_PX;
}

/**
 * Draw the outline around the text from the start of `first` to the end of
 * `last` (word spans of one block), replacing the one drawn before. Nothing
 * is drawn where nothing is laid out (jsdom).
 */
export function drawOutline(first: HTMLElement, last: HTMLElement): void {
  draw(phraseOverlay, first, last);
  phraseOverlay.drawn?.element.classList.toggle('hl-phrase-outline-quiet', halfStrength);
  showWordFillIfAlone();
}

/** Draw the dashed outline around a name of several words that the word's line guesses (NM3), replacing the one before. */
export function drawGuessOutline(first: HTMLElement, last: HTMLElement): void {
  draw(guessOverlay, first, last);
}

/** Remove the guessed name's dashed outline. */
export function clearGuessOutline(): void {
  clear(guessOverlay);
}

function clear(over: Overlay): void {
  if (!over.drawn) return;
  // The place stays known a moment, so that the fill drawn next can glide from it.
  if (over !== wordOverlay) over.at = null;
  over.drawn.element.remove();
  over.drawn = null;
  window.removeEventListener('resize', over.onResize);
}

function draw(over: Overlay, first: HTMLElement, last: HTMLElement): void {
  const content = first.closest<HTMLElement>('.book-content');
  if (!content || typeof document.createRange !== 'function') return clear(over);
  const doc = first.ownerDocument;
  // The overlay already on the page is drawn again where it is. A new one put in the book's content at each word a
  // handle reaches made the browser lay out the whole chapter before the next measure: about 50 ms a word on a slowed
  // phone (thread "Find why dragging feels laggy", 8 Dec 2026).
  const kept = over.drawn?.element.parentElement === content ? over.drawn.element : null;
  if (!kept) clear(over);
  const element = kept ?? doc.createElement('div');
  const svg = kept?.querySelector('svg') ?? doc.createElementNS(SVG, 'svg');
  if (!kept) {
    element.className = over.className;
    element.setAttribute('aria-hidden', 'true');
    element.append(svg);
    content.append(element);
    window.addEventListener('resize', over.onResize);
  }
  const redraw = () => {
    if (typeof doc.createRange().getClientRects !== 'function') return;
    const vertical = doc.defaultView?.getComputedStyle(first).writingMode?.startsWith('vertical') ?? false;
    const padAlong = over === guessOverlay ? over.pad : padAlongFor(first);
    const shapes = outlineShapes(lineFragments(textBoxes(first, last), vertical), over.pad, padAlong);
    // The overlay's own corner, wherever its containing block puts it: the shapes are placed from there.
    const origin = element.getBoundingClientRect();
    const toScreen = ([a, b]: [number, number]): [number, number] => (vertical ? [-b, a] : [a, b]);
    const all = shapes.flat().map(toScreen);
    if (all.length === 0) {
      svg.replaceChildren();
      return;
    }
    const left = Math.min(...all.map(([x]) => x)) - 2;
    const top = Math.min(...all.map(([, y]) => y)) - 2;
    const width = Math.max(...all.map(([x]) => x)) - left + 2;
    const height = Math.max(...all.map(([, y]) => y)) - top + 2;
    svg.setAttribute('width', String(width));
    svg.setAttribute('height', String(height));
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    // Inline, over the book's rules for its own pictures (max-width: 100%, height: auto).
    svg.style.width = `${width}px`;
    svg.style.height = `${height}px`;
    svg.style.left = `${left - origin.left}px`;
    svg.style.top = `${top - origin.top}px`;
    const paths = shapes.map((shape) => {
      const path = doc.createElementNS(SVG, 'path');
      path.setAttribute('d', roundedPath(shape.map(toScreen).map(([x, y]) => [x - left, y - top]), over.radius));
      return path;
    });
    svg.replaceChildren(...paths);
    over.at = { left, top };
    if (over === wordOverlay) glide(svg, left, top);
  };
  redraw();
  over.drawn = { element, redraw };
}
