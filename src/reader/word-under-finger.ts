/** Which word a press is meant for, on it or beside it, and whether the press is on a line of text at all. */
import { blockOf } from '../text/blocks';

/**
 * How far outside a word's box a finger tap still counts for it. The gap
 * between two words is about 4 to 8 px: a tap within this distance of both
 * neighbours could be meant for either and changes neither.
 */
const TAP_TOLERANCE_PX = 3;

export function wordAt(target: EventTarget | null): HTMLElement | null {
  return target instanceof Element ? target.closest<HTMLElement>('.hl-word') : null;
}

/**
 * Where to look for a word around a press that missed one, nearest first:
 * along the line (left and right), then across it (up and down, which is
 * along the line in vertical text). Up to 12 px away: in justified text the
 * gap between two words is about 8 px.
 */
const NEAR_STEPS = [2, 4, 6, 8, 10, 12];
const NEAR_OFFSETS = [
  ...NEAR_STEPS.flatMap((d) => [[-d, 0], [d, 0]] as const),
  ...NEAR_STEPS.flatMap((d) => [[0, -d], [0, d]] as const),
];

/**
 * The word span under a long press or right-click, or the nearest one when
 * it landed in the gap between words. A tap does not use this: a tap that
 * missed would change a word the reader did not touch.
 */
export function wordNear(content: HTMLElement, target: EventTarget | null, x: number, y: number): HTMLElement | null {
  const hit = wordAt(target);
  if (hit) return hit;
  // The content's shadow root, or the document; it sees only its own tree's elements.
  const root = content.getRootNode() as Document | ShadowRoot;
  if (typeof root.elementFromPoint !== 'function') return null;
  for (const [dx, dy] of NEAR_OFFSETS) {
    const element = root.elementFromPoint(x + dx, y + dy);
    const span = element && content.contains(element) ? wordAt(element) : null;
    if (span) return span;
  }
  return null;
}

/** How far (x, y) is from the nearest of a word's boxes, in px; 0 on it. */
function distanceTo(span: HTMLElement, x: number, y: number): number {
  const rects = [...span.getClientRects()];
  if (rects.length === 0) return 0;
  return Math.min(...rects.map((r) => Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom))));
}

/**
 * The word nearest a finger tap that missed every word, within 12 px
 * (NEAR_OFFSETS): of the words found around it, the one whose box is closest.
 * A tap just past the end of a word opens that word, not its neighbour.
 */
export function wordNearestTo(content: HTMLElement, x: number, y: number): HTMLElement | null {
  const root = content.getRootNode() as Document | ShadowRoot;
  if (typeof root.elementFromPoint !== 'function') return null;
  let best: HTMLElement | null = null;
  let bestDistance = Infinity;
  for (const [dx, dy] of NEAR_OFFSETS) {
    const element = root.elementFromPoint(x + dx, y + dy);
    const span = element && content.contains(element) ? wordAt(element) : null;
    if (!span || span === best) continue;
    const distance = distanceTo(span, x, y);
    if (distance < bestDistance) [best, bestDistance] = [span, distance];
  }
  return best;
}

function inBox(r: DOMRect, x: number, y: number, grow = 0): boolean {
  return x >= r.left - grow && x <= r.right + grow && y >= r.top - grow && y <= r.bottom + grow;
}

/**
 * Whether a finger that came down at (x, y) touched the word the browser
 * gave its click to. Touch adjustment moves a tap's click onto a word near
 * the finger; the pointerdown point is not moved. The tap counts when the
 * point is on one of the word's boxes (two when a line break cuts it), or
 * within TAP_TOLERANCE_PX of one and no other word is that close.
 */
export function fingerOnWord(content: HTMLElement, span: HTMLElement, x: number, y: number): boolean {
  const rects = [...span.getClientRects()];
  // jsdom lays nothing out.
  if (rects.length === 0) return true;
  if (rects.some((r) => inBox(r, x, y))) return true;
  if (!rects.some((r) => inBox(r, x, y, TAP_TOLERANCE_PX))) return false;
  const root = content.getRootNode() as Document | ShadowRoot;
  if (typeof root.elementFromPoint !== 'function') return true;
  const d = TAP_TOLERANCE_PX;
  // Words are found by hit testing, which misses the last pixel or so of a word's box, so the
  // points looked at lie up to twice the tolerance away; a word found counts when its box is within it.
  for (const step of [d, 2 * d]) {
    for (const [dx, dy] of [[-step, 0], [step, 0], [0, -step], [0, step]] as const) {
      const element = root.elementFromPoint(x + dx, y + dy);
      const other = element && content.contains(element) ? wordAt(element) : null;
      if (other && other !== span && [...other.getClientRects()].some((r) => inBox(r, x, y, d))) return false;
    }
  }
  return true;
}

/**
 * Whether the point is on or next to a line of text: within the target's
 * font size of a box of its own text or inline elements (a tap between two
 * words lands on the element that holds them, on the space between). A tap
 * there is aimed at a word, not at the margin.
 */
export function nearText(target: EventTarget | null, x: number, y: number): boolean {
  if (!(target instanceof Element)) return false;
  const doc = target.ownerDocument;
  const range = doc.createRange();
  // jsdom lays nothing out.
  if (typeof range.getClientRects !== 'function') return false;
  const reach = parseFloat(doc.defaultView?.getComputedStyle(target).fontSize ?? '') || 16;
  for (const child of target.childNodes) {
    let rects: Iterable<DOMRect>;
    if (child.nodeType === Node.TEXT_NODE) {
      range.selectNodeContents(child);
      rects = range.getClientRects();
    } else if (child instanceof Element && blockOf(child, target) !== child) {
      rects = child.getClientRects();
    } else {
      // A block's box spans the whole width; its text is the target of taps on it.
      continue;
    }
    for (const r of rects) {
      if (x > r.left - reach && x < r.right + reach && y > r.top - reach && y < r.bottom + reach) return true;
    }
  }
  return false;
}

/** The word under a point inside the content, or null. */
export function wordAtPoint(content: HTMLElement, x: number, y: number): HTMLElement | null {
  const root = content.getRootNode() as Document | ShadowRoot;
  if (typeof root.elementFromPoint !== 'function') return null;
  const element = root.elementFromPoint(x, y);
  return element && content.contains(element) ? wordAt(element) : null;
}
