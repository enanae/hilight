/**
 * Tab words fold away to their icons while the reader scrolls down into a place's content, and come back when they
 * scroll up or reach the top (style guide 2.13; design guidelines 16, "let the frame step back while reading"). The
 * tabs of Settings, Help, the word panel and the word page, and Vocabulary's Words / Phrases, fold the same way: the
 * row is marked `data-folded`, and place-tabs.css draws it.
 *
 * Only the reader's own scrolling folds or unfolds a row, never a press: a scroll the app makes after a press (a tab
 * that opens its part at the top, a list that keeps a pressed button in place) would otherwise unfold the row and
 * move the tab just pressed out from under the finger (style guide 2.1). So a click stops the rows following the
 * scroll, and the next finger or pointer put down, wheel turn or scrolling key starts it again. A finger that scrolls
 * a list by its rows makes no click, so it folds them.
 */

/** How far from the top a place's content must be before its tab words fold. */
const FOLD_AFTER_PX = 24;
/** How far one scroll must move to count as a direction, so that a finger's small wobble changes nothing. */
const DIRECTION_PX = 6;
/** Content that scrolls less than this keeps its tab words: folding would gain nothing worth the change. */
const MIN_SCROLL_RANGE_PX = 80;

const SCROLL_KEYS = new Set(['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', ' ']);
const PLACE = 'dialog, [role="dialog"], .hl-popup, .frame';
const TAB_ROW = '.place-tabs';

/** The tab rows of the place that holds `scroller`: its own tabs, and none of another place's. */
export function tabRowsFor(scroller: Element): Element[] {
  const place = scroller.closest(PLACE);
  if (!place) return [];
  return [...place.querySelectorAll(TAB_ROW)].filter((row) => row.closest(PLACE) === place);
}

/** What a scroll from `from` to `to` (scroll tops, in px) does to the tab words: fold them, bring them back, or nothing. */
export function foldAfterScroll(from: number, to: number, range: number): 'fold' | 'unfold' | null {
  if (to <= 0) return 'unfold';
  if (range < MIN_SCROLL_RANGE_PX) return null;
  if (to - from >= DIRECTION_PX && to > FOLD_AFTER_PX) return 'fold';
  if (from - to >= DIRECTION_PX) return 'unfold';
  return null;
}

function setFolded(rows: Element[], folded: boolean): void {
  for (const row of rows) row.toggleAttribute('data-folded', folded);
}

/** Starts watching; returns a function that stops. */
export function foldTabLabelsOnScroll(doc: Document = document): () => void {
  /** Whether the reader is moving the content themselves: set by a touch on the content, a wheel or a scrolling key. */
  let following = false;
  const lastTop = new WeakMap<Element, number>();
  let touchY: number | null = null;

  const onPointerDown = (event: PointerEvent) => {
    following = true;
    touchY = event.clientY;
  };
  const onClick = () => {
    following = false;
    touchY = null;
  };
  // A finger pulling down on content that cannot scroll up any further still asks for the tab words back.
  const onPointerMove = (event: PointerEvent) => {
    if (!following || touchY === null || event.pointerType === 'mouse') return;
    if (event.clientY - touchY < DIRECTION_PX * 2) return;
    const target = event.target instanceof Element ? event.target : null;
    // Not a finger sliding on the tabs themselves: they stay where it is.
    if (target?.closest(TAB_ROW)) return;
    if (target) setFolded(tabRowsFor(target), false);
    touchY = event.clientY;
  };
  const onWheel = (event: WheelEvent) => {
    following = true;
    if (event.deltaY < 0 && event.target instanceof Element) setFolded(tabRowsFor(event.target), false);
  };
  const onKey = (event: KeyboardEvent) => {
    if (SCROLL_KEYS.has(event.key) && !(event.target instanceof Element && event.target.closest('input, textarea, select, button'))) following = true;
  };
  const onScroll = (event: Event) => {
    const scroller = event.target;
    if (!(scroller instanceof Element)) return;
    const to = scroller.scrollTop;
    const from = lastTop.get(scroller) ?? to;
    lastTop.set(scroller, to);
    if (!following) return;
    const change = foldAfterScroll(from, to, scroller.scrollHeight - scroller.clientHeight);
    if (change) setFolded(tabRowsFor(scroller), change === 'fold');
  };

  const options = { capture: true, passive: true } as const;
  doc.addEventListener('pointerdown', onPointerDown, options);
  doc.addEventListener('pointermove', onPointerMove, options);
  doc.addEventListener('click', onClick, options);
  doc.addEventListener('wheel', onWheel, options);
  doc.addEventListener('keydown', onKey, options);
  doc.addEventListener('scroll', onScroll, options);
  return () => {
    doc.removeEventListener('pointerdown', onPointerDown, options);
    doc.removeEventListener('pointermove', onPointerMove, options);
    doc.removeEventListener('click', onClick, options);
    doc.removeEventListener('wheel', onWheel, options);
    doc.removeEventListener('keydown', onKey, options);
    doc.removeEventListener('scroll', onScroll, options);
  };
}
