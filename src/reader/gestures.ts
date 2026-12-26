/**
 * Taps, long presses, right-clicks, link clicks and selecting drags on a
 * section's content, turned into word-level calls. The gestures, which
 * docs/phrase-selection-plan.md lists as one table:
 *
 * - tap or click: the word moves one level along (classifyGesture lists the timings);
 * - a finger tap just beside a word (in the gap, or within 12 px): the nearest
 *   word, where the app takes it (onTapNear); otherwise nothing;
 * - press held still for 500 ms, or right-click: the word's definition; a
 *   mouse or pen gets it at once, a finger when it lifts (at 500 ms the word
 *   gets its outline, so the reader sees the hold was taken);
 * - a finger held still for 500 ms that then slides more than 12 px without
 *   lifting: the menu of levels beside the word (onRingStart, onRingMove,
 *   onRingEnd); lifting chooses;
 * - drag starting on a word, moving more than 10 px before the hold time is
 *   up: a finger or pen mostly along the line selects words (a phrase), mostly
 *   across the line scrolls; a mouse selects in any direction;
 * - Shift+click: extends an open word or phrase to the clicked word.
 *
 * The other scheme for a finger, chosen by the reader's setting
 * (GestureScheme, app/gesture-scheme.ts):
 *
 * - 'hold-menu': as a phone shows a menu over a word it selects, a finger
 *   held on a word outlines it and opens the strip of levels above it at
 *   once (onRingStart's word, laid out by levels/strip.ts).
 *   Sliding up into it chooses a level; sliding along the line (or down)
 *   closes it and selects words instead; lifting without sliding closes it
 *   and gives the meaning, as lifting a hold does. The tap gives the meaning.
 */
import { blockOf } from '../text/blocks';
import { LONG_PRESS_MS, startHold, type Hold } from './long-press';
export { LONG_PRESS_MS };

export interface WordGestureHandlers {
  /** Click or short touch on a word; `finger` when a finger made it (the touch gestures apply to it). */
  onTap(span: HTMLElement, finger: boolean): void;
  /**
   * A finger tap that missed every word but came down within 12 px of one
   * (wordNear), or in reach of two words (fingerOnWord): `span` is the nearest.
   * Returns whether it was taken; if not, the tap is ignored, or pages at an edge.
   * For a scheme whose tap only shows the meaning, which changes nothing.
   */
  onTapNear?(span: HTMLElement): boolean;
  /** Long press (any pointer) or right-click on a word, or in the gap beside one (see wordNear); `byRightClick` for a right-click. */
  onDefine(span: HTMLElement, byRightClick?: boolean): void;
  /**
   * Tap on no word and no link, in the outer 15 % of the visible width on that side, and not on a line of
   * text; in vertical text also a tap in the outer 8 % that is not on a word (see VERTICAL_EDGE_FRACTION).
   */
  onEdgeTap(edge: 'left' | 'right'): void;
  /** Click on a link inside the content; its default navigation is prevented. */
  onLink(href: string): void;
  /**
   * A drag across words (see classifyDrag): `from` is the word it started on,
   * `to` the word under the pointer now; called again each time `to` changes,
   * and once more with `done` when the pointer lifts.
   */
  onSelect?(from: HTMLElement, to: HTMLElement, done: boolean): void;
  /** The browser took a selecting drag over (pointercancel): the selection so far is dropped. */
  onSelectCancel?(): void;
  /** Shift+click on a word. Returns whether it was taken; if not, it counts as a click. */
  onExtend?(span: HTMLElement): boolean;
  /**
   * A finger held on a word, then slid without lifting: the ring of levels
   * opens around (x, y), where the finger came down. Returns whether it opened
   * (a name has no level to choose): if not, lifting defines the word as a hold does.
   */
  onRingStart?(span: HTMLElement, x: number, y: number): boolean;
  /** The finger moved while the ring is open. */
  onRingMove?(x: number, y: number): void;
  /** The finger lifted at (x, y) while the ring is open; null when the browser took the touch over (pointercancel). */
  onRingEnd?(at: { x: number; y: number } | null): void;
}

/** 'ring': a tap marks the word; 'hold-menu': a tap gives the definition (see the top of this file). */
export const GESTURE_SCHEMES = ['ring', 'hold-menu'] as const;
export type GestureScheme = (typeof GESTURE_SCHEMES)[number];

/** A page that scrolled this recently is still gliding after a flick: a finger that comes down then only stops it. */
const GLIDE_MS = 100;
const MOVE_TOLERANCE_PX = 10;
/** How far a finger held still for LONG_PRESS_MS must then slide to open the ring of levels. */
export const RING_SLIDE_PX = 12;
/** Marks the word a finger has held for LONG_PRESS_MS, until it lifts or slides (book-words.css). */
const HELD_CLASS = 'hl-held';

/** What a press that has moved is: still too short to tell, a selecting drag, or not ours (a finger scrolling). */
export type DragKind = 'undecided' | 'select' | 'scroll';

/**
 * Decide a moving press from how far it has moved (dx, dy) since it came
 * down. Under MOVE_TOLERANCE_PX it is undecided (a tap or a hold). A mouse
 * selects in any direction: it does not scroll by dragging. A finger or pen
 * selects only when it moves mostly along the line (sideways in horizontal
 * text, up or down in vertical text); a move mostly across the line is
 * scrolling, which the browser does (touch-action in book-words.css lets it
 * scroll only across the lines).
 */
export function classifyDrag(dx: number, dy: number, { vertical, pointer }: { vertical: boolean; pointer: string }): DragKind {
  if (Math.hypot(dx, dy) <= MOVE_TOLERANCE_PX) return 'undecided';
  if (pointer === 'mouse') return 'select';
  const along = Math.abs(vertical ? dy : dx);
  const across = Math.abs(vertical ? dx : dy);
  return along > across ? 'select' : 'scroll';
}
/** Whether a finger held for LONG_PRESS_MS has slid far enough from where it came down to open the ring. */
export function slidAfterHold(dx: number, dy: number): boolean {
  return Math.hypot(dx, dy) > RING_SLIDE_PX;
}

/**
 * How steeply a held finger in the 'hold-menu' scheme must rise from the line
 * for its slide to go into the menu (tan 20°): the outer sectors of its half
 * ring lie 40° above the line, and a finger following a line drifts less.
 */
const MENU_RISE = Math.tan((20 * Math.PI) / 180);

/**
 * What a held finger that slid starts: the ring, or a selection of words. In
 * 'hold-menu' the ring only for a slide rising more than 20° from the line,
 * towards the line before (in vertical text: to the right, towards the column
 * before); in 'ring' always the ring.
 */
export function heldSlideKind(dx: number, dy: number, { scheme, vertical }: { scheme: GestureScheme; vertical: boolean }): 'ring' | 'select' {
  const before = vertical ? dx : -dy;
  const along = Math.abs(vertical ? dy : dx);
  if (scheme === 'hold-menu') return before > along * MENU_RISE ? 'ring' : 'select';
  return 'ring';
}

/** What a press on a word is: see classifyGesture. 'held': a finger still down after the hold time, not yet moved. */
export type Gesture = 'undecided' | 'tap' | 'define' | 'held' | 'ring' | 'select' | 'scroll';

/**
 * The gesture a press makes, from its samples (time in ms and position, the
 * first where it came down) and whether it has lifted at the last one. The
 * table of gestures in one place; the listener below follows it event by event:
 *
 * - moves more than 10 px before 500 ms: a drag (classifyDrag: select or scroll);
 * - a mouse or pen still down at 500 ms: define, at once;
 * - a finger still down at 500 ms is held; then sliding more than 12 px from
 *   where it came down opens the ring, and lifting before that defines;
 * - lifted before 500 ms without moving 10 px: a tap.
 *
 * In the 'hold-menu' scheme a held finger's slide is a ring or a selection by
 * its direction (heldSlideKind; it shows the ring while the finger is held,
 * but what the finger does is the same).
 */
export function classifyGesture(
  samples: readonly { t: number; x: number; y: number }[],
  { lifted, pointer, vertical = false, scheme = 'ring' }: { lifted: boolean; pointer: string; vertical?: boolean; scheme?: GestureScheme },
): Gesture {
  const [down, ...rest] = samples;
  if (!down) return 'undecided';
  const touch = pointer === 'touch';
  let held = false;
  for (const { t, x, y } of rest) {
    const dx = x - down.x;
    const dy = y - down.y;
    if (!held && t - down.t >= LONG_PRESS_MS) {
      if (!touch) return 'define';
      held = true;
    }
    if (held) {
      if (slidAfterHold(dx, dy)) return heldSlideKind(dx, dy, { scheme, vertical });
    } else {
      const kind = classifyDrag(dx, dy, { vertical, pointer });
      if (kind !== 'undecided') return kind;
    }
  }
  const last = samples.at(-1)!;
  if (!held && last.t - down.t >= LONG_PRESS_MS) {
    if (!touch) return 'define';
    held = true;
  }
  if (lifted) return held ? 'define' : 'tap';
  return held ? 'held' : 'undecided';
}

const EDGE_FRACTION = 0.15;
/** A finger tap this close to the screen's left or right edge turns the page, on a word or not. */
const SCREEN_EDGE_PX = 12;
/**
 * Vertical columns run to the screen's edges, so the 15 % zones hold
 * almost no free margin; the outer 8 % pages even beside a column.
 */
const VERTICAL_EDGE_FRACTION = 0.08;
/**
 * How far outside a word's box a finger tap still counts for it. The gap
 * between two words is about 4 to 8 px: a tap within this distance of both
 * neighbours could be meant for either and changes neither.
 */
const TAP_TOLERANCE_PX = 3;

function wordAt(target: EventTarget | null): HTMLElement | null {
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
function wordNear(content: HTMLElement, target: EventTarget | null, x: number, y: number): HTMLElement | null {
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
function wordNearestTo(content: HTMLElement, x: number, y: number): HTMLElement | null {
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
function fingerOnWord(content: HTMLElement, span: HTMLElement, x: number, y: number): boolean {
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
function nearText(target: EventTarget | null, x: number, y: number): boolean {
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

/**
 * The second and third clicks of a double or triple click: the habit of selecting a word on any web page, not two more
 * presses (red team 21 Dec, L1: a double click moved a word from unknown to Known unseen, a triple click back again).
 * Not a finger's: a tap's click comes after its touch, and two quick taps are two presses.
 */
function isRepeatClick(event: MouseEvent, finger: boolean): boolean {
  return !finger && event.detail > 1;
}

/** What a tap beside the text never turns the page from: the controls of HiLight's own boxes. */
const BOX_CONTROLS = 'button, a[href], input, select, textarea, label, summary, [role="button"]';

/**
 * HiLight's own boxes in the text (the end of a part with its ❦ and buttons, the line under a heading) keep their
 * presses from the word gestures (section-view.ts appBox), and the rows before and after the text (the chapter's end,
 * its title page) lie outside it (chapter-rows.ts), so a tap at the screen's edge beside "End of El
 * puente" did not turn the page, while the same tap beside the text did (red team, 21 Dec 2026). Heard here first, on
 * what holds the content and its rows, in the capture phase: a tap or click on such a box or row, on none of its controls, turns the page by the same
 * zones as beside the text, the outer 15 % of the page or the screen's last 12 px. Not in vertical text, whose boxes
 * sit among the columns.
 */
function edgeTapBesideBox(event: MouseEvent, content: HTMLElement, visible: () => DOMRect, vertical: boolean): 'left' | 'right' | null {
  const path = event.composedPath();
  const inBox = path.some((node) => node instanceof HTMLElement && node.shadowRoot !== null && node.classList.contains('hl-app-text'));
  // A press on the text itself is the word gestures' own.
  const words = path.includes(content) && !inBox;
  const target = path[0];
  if (words || vertical || event.defaultPrevented || !(target instanceof Element) || target.closest(BOX_CONTROLS)) return null;
  const box = visible();
  const width = target.ownerDocument.defaultView?.innerWidth ?? box.right;
  const at = (event.clientX - box.left) / box.width;
  if (at < EDGE_FRACTION || event.clientX < SCREEN_EDGE_PX) return 'left';
  return at > 1 - EDGE_FRACTION || event.clientX > width - SCREEN_EDGE_PX ? 'right' : null;
}

/** Listen for page turns from taps beside HiLight's own boxes in the text (edgeTapBesideBox); returns the way to stop. */
function listenForEdgeTapsBesideBoxes(content: HTMLElement, onEdgeTap: (edge: 'left' | 'right') => void, visible: () => DOMRect): () => void {
  const vertical = () => content.ownerDocument.defaultView?.getComputedStyle(content).writingMode?.startsWith('vertical') ?? false;
  const onClick = (event: Event): void => {
    const edge = edgeTapBesideBox(event as MouseEvent, content, visible, vertical());
    if (edge) onEdgeTap(edge);
  };
  // The content's rows are its siblings (chapter-rows.ts): heard on what holds them all.
  const holder = content.parentNode ?? content;
  holder.addEventListener('click', onClick, true);
  return () => holder.removeEventListener('click', onClick, true);
}

/** The word gestures (listenForWordGestures), and page turns from beside HiLight's own boxes in the text. */
export function listenForPageGestures(...args: Parameters<typeof listenForWordGestures>): () => void {
  const [content, handlers, visible = () => content.getBoundingClientRect()] = args;
  const stopBoxes = listenForEdgeTapsBesideBoxes(content, (edge) => handlers.onEdgeTap(edge), visible);
  const stopWords = listenForWordGestures(...args);
  return () => {
    stopWords();
    stopBoxes();
  };
}

/**
 * Returns a function that removes the listeners. `visible` is the box of
 * the part of the page that shows the content (the scroller's); the edge
 * zones are measured on it where it is narrower than the content, as
 * vertical text is, being several screens wide. `scheme`: the reader's
 * choice of gestures for a finger, read at each press.
 */
export function listenForWordGestures(
  content: HTMLElement,
  handlers: WordGestureHandlers,
  visible: () => DOMRect = () => content.getBoundingClientRect(),
  scheme: () => GestureScheme = () => 'ring',
): () => void {
  // A press not yet decided; `held`: the word a finger has held for LONG_PRESS_MS without moving (it defines on lifting, or opens the ring on sliding).
  let press: { x: number; y: number; target: EventTarget | null; pointer: string; id: number; hold: Hold; held?: HTMLElement } | null = null;
  // The ring of levels open under a finger.
  // `still`: where the finger came down, while a ring opened by the hold alone ('hold-menu') has not been slid in.
  // `held`: the word a 'hold-menu' finger holds while it has not slid (outlined; a slide along the line selects from it).
  let ring: { id: number; still?: { x: number; y: number }; held?: HTMLElement } | null = null;
  // A selecting drag under way: the word it started on, the word under the pointer, and whether a finger or pen makes it.
  let drag: { id: number; from: HTMLElement; to: HTMLElement; touch: boolean } | null = null;
  // Where the last finger came down, for the click that follows it (see fingerOnWord).
  let touchDown: { x: number; y: number; stopsGlide: boolean } | null = null;
  // While the page moves under a finger's pan and glides on after it: when it last moved, else null. A finger that
  // comes down while it still glides after a flick stops it, and opens nothing. A scroll the app makes (no pan
  // before it, or after a pause) is not a glide.
  let glidedAt: number | null = null;
  const onPan = (event: PointerEvent): void => {
    if (event.pointerType === 'touch') glidedAt = performance.now();
  };
  const onScroll = (): void => {
    if (glidedAt === null) return;
    const now = performance.now();
    glidedAt = now - glidedAt < GLIDE_MS ? now : null;
  };
  /** Whether the page is still gliding after a finger's pan; asking ends the glide. */
  const stopGlide = (): boolean => {
    const gliding = glidedAt !== null && performance.now() - glidedAt < GLIDE_MS;
    glidedAt = null;
    return gliding;
  };
  // Set by a long press or a selecting drag until the next pointerdown: the click and contextmenu after it belong to it.
  let longPressed = false;

  function cancelPress(): void {
    press?.hold.cancel();
    press?.held?.classList.remove(HELD_CLASS);
    press = null;
  }

  /**
   * A held finger slid (or, in 'hold-menu', was held): the ring opens, if the word
   * has levels to choose; otherwise the hold stays (lifting defines). Returns whether it opened.
   * `menu`: the word stays outlined and the finger's first slide decides ('hold-menu').
   */
  function startRing(event: PointerEvent | null, menu = false): boolean {
    const started = press!;
    const span = started.held!;
    if (!handlers.onRingStart?.(span, started.x, started.y)) return false;
    cancelPress();
    ring = event ? { id: started.id } : { id: started.id, still: { x: started.x, y: started.y } };
    if (menu) {
      ring.held = span;
      span.classList.add(HELD_CLASS);
    }
    if (event) handlers.onRingMove?.(event.clientX, event.clientY);
    return true;
  }

  /** The ring's state is dropped (the ring itself is closed by onRingEnd); the word it outlined is not any more. */
  function forgetRing(): void {
    ring?.held?.classList.remove(HELD_CLASS);
    ring = null;
  }

  /** A held finger slid along the line ('hold-menu'): the words from the held one to the finger are selected. */
  function selectFromHeld(from: HTMLElement, id: number, event: PointerEvent): void {
    if (!handlers.onSelect) return;
    drag = { id, from, to: from, touch: true };
    handlers.onSelect(from, from, false);
    moveDrag(event);
  }

  /**
   * The finger moved while the ring is open. A ring opened by the hold alone is entered once the
   * finger slides; in 'hold-menu' a first slide that does not rise into it closes it and selects.
   */
  function moveInRing(event: PointerEvent): void {
    const open = ring!;
    if (open.still) {
      const dx = event.clientX - open.still.x;
      const dy = event.clientY - open.still.y;
      if (slidAfterHold(dx, dy)) {
        const held = open.held;
        if (held && heldSlideKind(dx, dy, { scheme: 'hold-menu', vertical: isVertical() }) === 'select') {
          forgetRing();
          handlers.onRingEnd?.(null);
          selectFromHeld(held, event.pointerId, event);
          return;
        }
        held?.classList.remove(HELD_CLASS);
        delete open.held;
        delete open.still;
      }
    }
    handlers.onRingMove?.(event.clientX, event.clientY);
  }

  function endRing(event: PointerEvent): boolean {
    if (!ring || ring.id !== event.pointerId) return false;
    // A menu opened by the hold alone and lifted where the finger came down chooses nothing.
    const unmoved = ring.still !== undefined && !slidAfterHold(event.clientX - ring.still.x, event.clientY - ring.still.y);
    const held = ring.held;
    const still = ring.still;
    forgetRing();
    longPressed = true;
    handlers.onRingEnd?.(event.type === 'pointercancel' || unmoved ? null : { x: event.clientX, y: event.clientY });
    // The menu lifted without sliding: the word's meaning, as lifting a hold gives.
    if (held && still && unmoved && event.type === 'pointerup') defineHeld(held, still.x, still.y);
    return true;
  }

  const isVertical = () => content.ownerDocument.defaultView?.getComputedStyle(content).writingMode?.startsWith('vertical') ?? false;

  /** The word under a point inside the content, or null. */
  function wordAtPoint(x: number, y: number): HTMLElement | null {
    const root = content.getRootNode() as Document | ShadowRoot;
    if (typeof root.elementFromPoint !== 'function') return null;
    const element = root.elementFromPoint(x, y);
    return element && content.contains(element) ? wordAt(element) : null;
  }

  /** A press that has moved past the tolerance: a drag starting on a word along the line selects; anything else is left alone. */
  function startDrag(event: PointerEvent): void {
    const started = press!;
    cancelPress();
    if (!handlers.onSelect) return;
    const kind = classifyDrag(event.clientX - started.x, event.clientY - started.y, { vertical: isVertical(), pointer: started.pointer });
    if (kind !== 'select') return;
    const from = wordNear(content, started.target, started.x, started.y);
    if (!from) return;
    drag = { id: started.id, from, to: from, touch: started.pointer !== 'mouse' };
    // A mouse leaving the content keeps sending its moves here; a finger does so by itself.
    if (started.pointer === 'mouse') {
      try {
        content.setPointerCapture?.(started.id);
      } catch {
        // The pointer is already gone.
      }
    }
    handlers.onSelect(from, from, false);
    moveDrag(event);
  }

  function moveDrag(event: PointerEvent): void {
    if (!drag) return;
    // In the gap between two words the selection stays where it was.
    const span = wordAtPoint(event.clientX, event.clientY);
    if (!span || span === drag.to) return;
    drag.to = span;
    handlers.onSelect?.(drag.from, span, false);
  }

  function endDrag(event: PointerEvent): void {
    if (!drag || drag.id !== event.pointerId) return;
    const { from, to } = drag;
    drag = null;
    longPressed = true;
    if (event.type === 'pointercancel') handlers.onSelectCancel?.();
    else handlers.onSelect?.(from, to, true);
  }

  /**
   * A word held until the finger lifts. The words can be split anew while it is held (a language pack that finishes
   * splitting the book a moment after it is ready): the span held is then off the page, and the word now under the
   * place pressed is defined instead, so that its panel has a word to mark and step from.
   */
  function defineHeld(span: HTMLElement, x: number, y: number): void {
    const word = span.isConnected ? span : wordNear(content, null, x, y);
    if (word) define(word);
    else cancelPress();
  }

  function define(span: HTMLElement, byRightClick = false): void {
    cancelPress();
    longPressed = true;
    if (byRightClick) handlers.onDefine(span, true);
    else handlers.onDefine(span);
  }

  function onPointerDown(event: PointerEvent): void {
    // A second finger while the ring is open: the ring is left (as if lifted outside it); the press is not one.
    if (ring) {
      forgetRing();
      handlers.onRingEnd?.(null);
      cancelPress();
      return;
    }
    cancelPress();
    // A second finger (a pinch) ends a selection under way.
    if (drag) handlers.onSelectCancel?.();
    drag = null;
    longPressed = false;
    if (event.button !== 0) return;
    const { target, clientX: x, clientY: y } = event;
    touchDown = event.pointerType === 'touch' ? { x, y, stopsGlide: stopGlide() } : null;
    const pointer = event.shiftKey ? '' : event.pointerType || 'mouse';
    // The word is looked for when the press has lasted, so a tap costs nothing.
    const hold = startHold(event, () => {
      const span = wordNear(content, target, x, y);
      if (!span) cancelPress();
      // A finger is held: the word shows it was taken, and lifting or sliding decides (classifyGesture).
      else if (pointer === 'touch' && press) {
        press.held = span;
        span.classList.add(HELD_CLASS);
        if (scheme() === 'hold-menu') startRing(null, true);
      } else define(span);
    });
    // Shift+click extends a selection; it never starts a drag of its own.
    press = { x, y, target, pointer, id: event.pointerId, hold };
  }

  function onPointerMove(event: PointerEvent): void {
    if (ring) {
      if (ring.id === event.pointerId) moveInRing(event);
      return;
    }
    if (drag) {
      if (drag.id === event.pointerId) moveDrag(event);
      return;
    }
    if (press?.held) {
      const dx = event.clientX - press.x;
      const dy = event.clientY - press.y;
      if (press.id !== event.pointerId || !slidAfterHold(dx, dy)) return;
      if (heldSlideKind(dx, dy, { scheme: scheme(), vertical: isVertical() }) === 'ring') startRing(event);
      else {
        const from = press.held;
        cancelPress();
        selectFromHeld(from, event.pointerId, event);
      }
      return;
    }
    if (press && press.id === event.pointerId && classifyDrag(event.clientX - press.x, event.clientY - press.y, { vertical: false, pointer: 'mouse' }) !== 'undecided') {
      if (press.pointer) startDrag(event);
      else cancelPress();
    }
  }

  function onPointerEnd(event: PointerEvent): void {
    if (press && press.id === event.pointerId && event.type === 'pointerup') press.hold.lifted(event);
    if (endRing(event)) return;
    const lifted = press && press.id === event.pointerId && event.type === 'pointerup' && press.held ? { held: press.held, x: press.x, y: press.y } : null;
    cancelPress();
    // A finger held and lifted without sliding: the definition, now.
    if (lifted) defineHeld(lifted.held, lifted.x, lifted.y);
    endDrag(event);
  }

  /**
   * While a finger selects, the page must not scroll: the finger may go down
   * to the next line, which touch-action (book-words.css) leaves to the
   * browser's scrolling. Chrome keeps a pan it did not start at the first
   * move from starting later; Safari starts one as soon as the finger moves
   * across the lines. Only a cancelled touchmove stops it there (pointer
   * events cannot), so every touchmove of a selecting drag is cancelled. The
   * pointermove of the same movement comes first, so the move that starts
   * the drag is cancelled too.
   */
  function onTouchMove(event: TouchEvent): void {
    // The same while a finger holds a word or the ring is open: a slide after the hold is the ring's, not the page's.
    if ((drag?.touch || ring || press?.held) && event.cancelable) event.preventDefault();
  }

  function onClick(event: MouseEvent): void {
    if (longPressed || isRepeatClick(event, touchDown !== null)) {
      event.preventDefault();
      return;
    }
    const extended = event.shiftKey ? wordAt(event.target) : null;
    if (extended && handlers.onExtend?.(extended)) {
      event.preventDefault();
      return;
    }
    const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
    // A word of a heading is a word, even where the heading is a link: Project Gutenberg books make each chapter title a
    // link back to their contents ("LES TROIS OURS"), and its words could not be opened (first-page check, 14 Dec).
    if (link) {
      event.preventDefault();
      if (!(wordAt(event.target) && link.closest('h1, h2, h3, h4, h5, h6'))) {
        handlers.onLink(link.getAttribute('href') ?? '');
        return;
      }
    }
    const down = touchDown;
    touchDown = null;
    if (down?.stopsGlide) return;
    // A finger tap is placed where the finger came down, not where the browser moved its click.
    const [x, y] = down ? [down.x, down.y] : [event.clientX, event.clientY];
    // A finger at the screen's very edge means to turn the page, even where a word reaches the edge (five readers opened
    // the last word of a line, live round 4 Dec). Not in vertical text, whose columns have their own outer zone.
    const screen = content.ownerDocument.defaultView;
    if (down && screen && (x < SCREEN_EDGE_PX || x > screen.innerWidth - SCREEN_EDGE_PX) && !isVertical()) {
      handlers.onEdgeTap(x < SCREEN_EDGE_PX ? 'left' : 'right');
      return;
    }
    const span = wordAt(event.target);
    if (span && (!down || fingerOnWord(content, span, x, y))) {
      handlers.onTap(span, down !== null);
      return;
    }
    const near = down ? wordNearestTo(content, x, y) : null;
    const vertical = isVertical();
    const box = content.getBoundingClientRect();
    // A box of no width is not laid out (jsdom): the content's box stands for it.
    const shown = visible();
    const view = shown.width > 0 ? shown : box;
    const left = Math.max(box.left, view.left);
    const width = Math.min(box.right, view.right) - left;
    const at = (x - left) / width;
    const edge = at < EDGE_FRACTION ? 'left' : at > 1 - EDGE_FRACTION ? 'right' : null;
    // A tap on a word was taken above. In vertical text the outer 8 % pages beside a column too; elsewhere a tap next to text does not page.
    const outer = at < VERTICAL_EDGE_FRACTION || at > 1 - VERTICAL_EDGE_FRACTION;
    const pages = edge !== null && vertical && outer;
    if (!pages && near && handlers.onTapNear?.(near)) return;
    if (edge && (pages || !nearText(event.target, x, y))) handlers.onEdgeTap(edge);
  }

  function onContextMenu(event: MouseEvent): void {
    const span = wordNear(content, event.target, event.clientX, event.clientY);
    if (!span) return;
    event.preventDefault();
    // A finger's long press brings a contextmenu on some phones (Chrome on Android): the finger's own hold decides there.
    if (ring || press?.pointer === 'touch') return;
    if (!longPressed) define(span, true);
  }

  const listeners = [
    ['pointerdown', onPointerDown],
    ['pointermove', onPointerMove],
    ['pointerup', onPointerEnd],
    ['pointercancel', onPointerEnd],
    ['click', onClick],
    ['contextmenu', onContextMenu],
  ] as const;
  for (const [type, listener] of listeners) content.addEventListener(type, listener as EventListener);
  // Not passive: it cancels the touch's scrolling (see onTouchMove).
  content.addEventListener('touchmove', onTouchMove, { passive: false });
  // Scroll events do not bubble; a capturing listener on the document hears the scroller's.
  const page = content.ownerDocument;
  page.addEventListener('scroll', onScroll, { capture: true, passive: true });
  // The browser takes a finger that pans the page (pointercancel).
  content.addEventListener('pointercancel', onPan);
  return () => {
    page.removeEventListener('scroll', onScroll, { capture: true });
    content.removeEventListener('pointercancel', onPan);
    cancelPress();
    drag = null;
    if (ring) handlers.onRingEnd?.(null);
    forgetRing();
    for (const [type, listener] of listeners) content.removeEventListener(type, listener as EventListener);
    content.removeEventListener('touchmove', onTouchMove);
  };
}
