/**
 * Whole pages for vertical text on a phone (story VR7). The columns move a page at a time and a page ends between two
 * columns, so no column is ever cut at the screen's edge. A swipe from left to right brings the next page in from the
 * left; the other way goes back. A tap or a hold on a word is left to the word gestures: a swipe never marks a word.
 *
 * A page is measured from the text as laid out: the columns are the runs of ink across the page (text, pictures,
 * buttons), and a page ends in the gap before the first column that would not fit. Whatever of the next column the
 * screen would show past that gap is hidden by a mask, so the page's left edge is paper.
 */
import { createInkReader, type Ink } from './column-ink';
import { scrollAxis, smoothScroll, wheelScrollsInside } from './axis';
import { motionEase, motionMs, motionToken } from '../motion';
import { createReadersWord } from './readers-word';
import { notePageTurn } from './page-turns';

/** Runs of ink this close are one column. */
const TOUCHING_PX = 2;
/** Room kept at a page's right, before its first column, when the gap allows it. */
const PAGE_LEAD_PX = 16;
/** A place this far into a column, in px, is at the column's start (rounding). */
const SLACK_PX = 2;
/** A swipe shorter than this, across the columns, stays on the page. */
const SWIPE_PX = 40;
/** How long after the last scroll a page settles on a whole page. */
const SETTLE_MS = 160;

/** Join overlapping runs of ink into columns, sorted from the text's start. */
export function columnsOf(ink: readonly Ink[]): Ink[] {
  const sorted = ink.filter((run) => run.to > run.from).sort((a, b) => a.from - b.from);
  const columns: Ink[] = [];
  for (const run of sorted) {
    const last = columns[columns.length - 1];
    // Touching runs are one column too: a word and its reading set beside it.
    if (last && run.from < last.to + TOUCHING_PX) last.to = Math.max(last.to, run.to);
    else columns.push({ ...run });
  }
  return columns;
}

/**
 * Where each page starts, in px from the text's start, for a screen `width` wide whose scroller goes as far as
 * `range`: one at 0, each next one a little before the first column the page before could not show whole. A
 * column wider than the screen (a large picture) has a page of its own and is cut. The last page may start past
 * `range`: the scroller stops there, and the page before's columns that it then shows are hidden (hiddenEdges).
 *
 * With `from`, a page starts there, or at the first column after it: the pages are cut from it both ways, and the first
 * page is as short as that leaves it. The page the reader is on then stays as it is when the text before it changes.
 */
export function pageStarts(columns: readonly Ink[], width: number, range = Infinity, from = 0): number[] {
  if (width <= 0) return [0];
  const first = columnStartAt(columns, from);
  const starts = [...startsBefore(columns, width, first), first];
  let at = first;
  // The columns are in order, so that each search goes on from where the one before ended.
  let past = 0;
  while (at < range) {
    const edge = at + width;
    while (past < columns.length && !(columns[past]!.to > edge + 0.5 && columns[past]!.from >= at)) past++;
    const cut = columns[past];
    if (!cut) break;
    // The first column past the page starts the next one; a column too wide for any page starts at its own edge.
    const next = cut.from > at + 1 ? cut.from : edge;
    const before = lastEndBy(columns, past, next) ?? at;
    let start = Math.max(before, next - PAGE_LEAD_PX);
    // The room before the column is kept only if the column still fits whole beside it.
    if (cut.to - cut.from <= width && start + width < cut.to) start = Math.max(before, Math.min(next, cut.to - width));
    if (start <= at) start = next;
    starts.push(start);
    at = start;
  }
  return starts;
}

/** `offset` where it stands between two columns, else the start of the column it would cut, which is then whole on the page. */
function columnStartAt(columns: readonly Ink[], offset: number): number {
  if (offset <= 0) return 0;
  // A column that reaches only a sliver past `offset` ends there (rounding).
  const next = columns.findIndex((column) => column.to > offset + SLACK_PX);
  const column = columns[next];
  return column ? Math.min(column.from, Math.max(offset, columns[next - 1]?.to ?? 0)) : offset;
}

/** Where each page before the one that starts at `first` starts, cut backwards from it. */
function startsBefore(columns: readonly Ink[], width: number, first: number): number[] {
  const starts: number[] = [];
  let end = first;
  while (end > 0) {
    const least = end - width;
    const whole = columns.findIndex((column) => column.from >= least);
    const column = columns[whole];
    const fits = least > 0 && column !== undefined && column.from < end;
    // A column wider than the page, or empty paper, fills the pages it takes.
    const start = fits ? Math.max(least, columns[whole - 1]?.to ?? 0, column.from - PAGE_LEAD_PX) : Math.max(0, least);
    starts.unshift(start);
    end = start;
  }
  return starts;
}

/** Where the last column that ends by `next` ends, looking back from the column at `from`; none: undefined. */
function lastEndBy(columns: readonly Ink[], from: number, next: number): number | undefined {
  let i = from;
  while (i >= 0 && columns[i]!.to > next) i--;
  return columns[i]?.to;
}

/**
 * The page shown at `offset`: the last that starts at or before it (a little slack for rounding). At the end of the
 * scroll, `range`, it is the last page, which may start past it (pageStarts): the chapter's end on a spread.
 */
export function pageAt(starts: readonly number[], offset: number, range = Infinity): number {
  if (offset >= range - 2) return starts.length - 1;
  let page = 0;
  starts.forEach((start, i) => {
    if (start <= offset + 2) page = i;
  });
  return page;
}

/**
 * What of the screen to hide on page `page` when the scroller is at `offset`: at the left, the next page's columns
 * that show past this page's end; at the right, the page before's columns, on the last page, where the scroller
 * cannot go as far as the page's start.
 */
export function hiddenEdges(starts: readonly number[], columns: readonly Ink[], page: number, offset: number, width: number): { left: number; right: number } {
  const next = starts[page + 1];
  const end = next === undefined ? Infinity : (columns.find((column) => column.from >= next - 0.5)?.from ?? next);
  const left = Math.max(0, offset + width - Math.min(end, offset + width));
  const right = Math.max(0, (starts[page] ?? 0) - offset);
  return { left, right };
}

export interface VerticalPages {
  /** Turn to the next page; false at the chapter's last page. */
  forward(): boolean;
  /** Turn to the page before; false at the chapter's first page. */
  back(): boolean;
  /** The page shown and how many the chapter has (1-based). */
  place(): { at: number; of: number };
  /** Measure the pages again (the text was laid out again). */
  measure(): void;
  /** What stands after the text was drawn or changed its width: the page shown stays, and is cut and masked again. */
  afterTextChanged(): void;
  /** The text changes size with only part of it laid out: until `settled`, the pages are cut from the one shown. */
  hold(): void;
  /** Text before the page came back into the layout, and the scroller was moved to keep the page where it is. */
  textMoved(): void;
  /** All the text is laid out again: the pages are measured, with the page shown kept as it is. */
  settled(): void;
  stop(): void;
}

interface Options {
  /** The root the text and its rows are drawn in (the section's shadow root). */
  root: () => ParentNode | null;
  /** The word in focus (an open word's panel): its page is shown when something else scrolled. */
  inFocus?: () => HTMLElement | null;
  /** The section's words in reading order, and the first of them on screen, for the reader's place (readers-word.ts). */
  words?: () => readonly HTMLElement[];
  firstWord?: () => HTMLElement | null;
  /** A page was turned or settled. */
  onPage?: () => void;
  /**
   * Two pages side by side (story VR11, a computer): a thin line stands in the gap between columns nearest the middle,
   * and the mouse wheel turns the spread.
   */
  spread?: () => boolean;
}

/** A wheel turn smaller than this, in px, turns no page; one turn per this many ms. */
const WHEEL_PX = 24;
const WHEEL_REST_MS = 450;

/**
 * The gaps between the columns on screen, as x positions in the window (the middle of each gap), left to right, and
 * the right edge of the rightmost column: where a card beside a column may put its edges without cutting a column in
 * half (story VR11).
 */
export function columnGapsOnScreen(scroller: HTMLElement, root: ParentNode): { gaps: number[]; end: number } {
  const box = scroller.getBoundingClientRect();
  const offset = scrollAxis(true).offset(scroller);
  const columns = columnsOf(createInkReader(scroller).inkOf(root)).filter((column) => column.to > offset && column.from < offset + box.width);
  const x = (at: number) => box.right - (at - offset);
  const gaps: number[] = [];
  for (let i = 1; i < columns.length; i++) gaps.push(x((columns[i - 1]!.to + columns[i]!.from) / 2));
  return { gaps: gaps.sort((a, b) => a - b), end: columns.length ? x(columns[0]!.from) : box.right };
}

/**
 * A card beside a column of vertical text, moved so that both its edges stand in gaps between columns (story VR11):
 * its left edge in the first gap right of the word, its right edge in the last gap that leaves it at least `least`
 * wide and at most as wide as it was. Past the rightmost column (`end`, the page's margin) its right edge may stand
 * anywhere.
 */
export function cardBetweenColumns(card: { left: number; width: number }, wordRight: number, columns: { gaps: readonly number[]; end: number }, least: number): { left: number; width: number } {
  const left = columns.gaps.find((x) => x >= wordRight - 0.5) ?? card.left;
  const right = left + card.width;
  if (right >= columns.end) return { left, width: card.width };
  const fits = columns.gaps.filter((x) => x - left >= least && x <= right);
  return { left, width: fits.length ? fits.at(-1)! - left : card.width };
}

/** The middle of the gap between two of the columns that is nearest `place`; null where none is within `reach` of it. */
function gapNearest(columns: readonly Ink[], place: number, reach: number): number | null {
  let best: number | null = null;
  for (let i = 1; i < columns.length; i++) {
    const gap = (columns[i - 1]!.to + columns[i]!.from) / 2;
    if (best === null || Math.abs(gap - place) < Math.abs(best - place)) best = gap;
  }
  return best !== null && Math.abs(best - place) <= reach ? best : null;
}

/** Page the vertical text in `scroller` (story VR7); returns its controls. */
export function startVerticalPages(scroller: HTMLElement, options: Options): VerticalPages {
  const axis = scrollAxis(true);
  const reader = createInkReader(scroller);
  let columns: Ink[] = [];
  let starts: number[] = [0];
  let page = 0;
  /** Where this module last put the scroller; any other scroll settles on a whole page. */
  let placedAt: number | null = null;
  let settle = 0;
  /** Where the pages are cut from (pageStarts): the page the reader was on as the text changed size, else the start. */
  let cutFrom = 0;
  /** Between hold and settled: the text before the page comes back a piece at a time. */
  let held = false;
  /** How far the page shown starts past where the scroller stands: more than 0 only at the end of the scroll (show). */
  let past = 0;
  const place = createReadersWord({
    words: () => options.words?.() ?? [],
    firstWord: () => options.firstWord?.() ?? null,
    beforePage: (word) => offsetOf(word) < (starts[page] ?? 0) - 2,
  });
  /** The size of the screen the page shown was cut for. */
  let sizedFor = '';
  scroller.dataset.pages = '';
  // The line between the two pages of a spread: beside the scroller, so that it does not move with the text.
  const rule = scroller.ownerDocument.createElement('div');
  rule.className = 'hl-spread-rule';
  rule.hidden = true;
  scroller.after(rule);

  function width(): number {
    return scroller.clientWidth;
  }

  function measure(): void {
    if (held) cutFrom = axis.offset(scroller) + past;
    const root = options.root();
    const ink = root ? reader.inkOf(root) : [];
    columns = columnsOf(ink);
    starts = pageStarts(columns, width(), axis.range(scroller), cutFrom);
    page = held ? pageAt(starts, cutFrom) : Math.min(page, starts.length - 1);
  }

  /** How far into the text a word stands, from the text's start. */
  function offsetOf(word: HTMLElement): number {
    return scroller.getBoundingClientRect().right - word.getBoundingClientRect().right + axis.offset(scroller);
  }

  /** Show a page the reader went to, or the text's own moves settled on: its first word is their place from now on. */
  function goTo(to: number, behavior: ScrollBehavior): void {
    show(to, behavior);
    place.pageShown();
  }

  const sizeNow = () => `${scroller.clientWidth} ${scroller.clientHeight}`;

  /** The screen changed shape: the page that holds the word in focus, else the reader's word. */
  function showForSize(): void {
    sizedFor = sizeNow();
    cutFrom = 0;
    measure();
    const focus = options.inFocus?.();
    const word = focus?.isConnected ? focus : place.word();
    if (word && word.getBoundingClientRect().width > 0) page = pageAt(starts, offsetOf(word));
    lastPage = page;
    show(page, 'auto');
  }

  function show(to: number, behavior: ScrollBehavior): void {
    page = Math.max(0, Math.min(starts.length - 1, to));
    const offset = Math.min(starts[page] ?? 0, axis.range(scroller));
    placedAt = offset;
    past = (starts[page] ?? 0) - offset;
    mask(offset);
    axis.setOffset(scroller, offset);
    placeRule(offset);
    if (behavior === 'smooth' && typeof scroller.animate === 'function') slideIn();
    options.onPage?.();
  }

  /** The new page slides in from the side it comes from, as paper does. */
  let lastPage = 0;
  function slideIn(): void {
    const from = page > lastPage ? -1 : 1;
    lastPage = page;
    if (smoothScroll() === 'auto') return;
    // A page turn of the one motion rule (motion.css, 3): from --turn-shift away, over --dur-turn.
    scroller.animate([{ transform: `translateX(calc(${from} * ${motionToken('--turn-shift', '24px')}))`, opacity: 0.4 }, { transform: 'none', opacity: 1 }], {
      duration: motionMs('--dur-turn'),
      easing: motionEase('--ease-arrive'),
    });
  }

  function mask(offset: number): void {
    const { left, right } = hiddenEdges(starts, columns, page, offset, width());
    scroller.style.setProperty('--hl-page-hide-left', `${Math.round(left)}px`);
    scroller.style.setProperty('--hl-page-hide-right', `${Math.round(right)}px`);
  }

  /** The spread's middle line, in the gap between columns nearest the middle; none where one side is empty. */
  function placeRule(offset: number): void {
    const spread = options.spread?.() === true;
    scroller.toggleAttribute('data-spread', spread);
    const shown = spread ? columns.filter((column) => column.from >= offset - 0.5 && column.to <= offset + width() + 0.5) : [];
    // Only a gap near the middle makes two pages: a chapter's last few columns are one page.
    const gap = gapNearest(shown, offset + width() / 2, width() / 6);
    rule.hidden = gap === null;
    if (gap === null) return;
    const box = scroller.getBoundingClientRect();
    const parent = (rule.offsetParent ?? scroller.parentElement)?.getBoundingClientRect();
    rule.style.left = `${Math.round(box.right - (gap - offset) - (parent?.left ?? 0))}px`;
  }

  /** Settle a scroll this module did not make on the page of the word in focus, else of the first column shown. */
  function onScroll(): void {
    const offset = axis.offset(scroller);
    if (placedAt !== null && Math.abs(offset - placedAt) < 1) return;
    past = 0;
    settleSoon();
  }

  function settleSoon(): void {
    clearTimeout(settle);
    settle = window.setTimeout(() => {
      measure();
      const now = axis.offset(scroller);
      const focus = options.inFocus?.();
      let to = pageAt(starts, now, axis.range(scroller));
      if (focus?.isConnected) {
        const rect = focus.getBoundingClientRect();
        const box = scroller.getBoundingClientRect();
        if (rect.width > 0) to = pageAt(starts, box.right - rect.right + now);
      }
      lastPage = to;
      goTo(to, 'auto');
    }, SETTLE_MS);
  }

  // A finger across the columns turns the page; along them it is the word gestures' (a selection, a hold). Touch
  // events, not pointer events: the browser cancels a pointer it pans with, but always ends a touch.
  let swipe: { x: number; y: number } | null = null;
  const onDown = (event: TouchEvent) => {
    const touch = event.touches.length === 1 ? event.touches[0] : undefined;
    swipe = touch ? { x: touch.clientX, y: touch.clientY } : null;
  };
  // A swipe across is the page's own: not a pan, and not the browser's "back" (Chrome goes back a page on a sideways
  // swipe over a page that does not scroll sideways).
  const onMove = (event: TouchEvent) => {
    const touch = event.touches[0];
    if (!swipe || !touch || event.touches.length > 1) return;
    const dx = touch.clientX - swipe.x;
    if (Math.abs(dx) > Math.abs(touch.clientY - swipe.y) && event.cancelable) event.preventDefault();
  };
  const onUp = (event: TouchEvent) => {
    const touch = event.changedTouches[0];
    const from = swipe;
    swipe = null;
    if (!from || !touch || event.type === 'touchcancel') return;
    const dx = touch.clientX - from.x;
    const dy = touch.clientY - from.y;
    if (Math.abs(dx) < SWIPE_PX || Math.abs(dx) < Math.abs(dy)) return;
    // Left to right brings the next page in from the left (4C).
    if (dx > 0) pages.forward();
    else pages.back();
  };

  // A mouse wheel turns the spread, one page a turn, whichever way it rolls (down or left goes forward).
  let wheelAt = 0;
  let wheelSum = 0;
  const onWheel = (event: WheelEvent) => {
    if (event.ctrlKey || wheelScrollsInside(event, scroller)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const now = Date.now();
    if (now - wheelAt < WHEEL_REST_MS) return;
    wheelSum += Math.abs(event.deltaY) >= Math.abs(event.deltaX) ? event.deltaY : -event.deltaX;
    if (Math.abs(wheelSum) < WHEEL_PX) return;
    wheelAt = now;
    const forward = wheelSum > 0;
    wheelSum = 0;
    if (forward) pages.forward();
    else pages.back();
  };

  const resized = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(showForSize);
  resized?.observe(scroller);
  scroller.addEventListener('scroll', onScroll, { passive: true });
  scroller.addEventListener('wheel', onWheel, { passive: false, capture: true });
  scroller.addEventListener('touchstart', onDown, { passive: true });
  scroller.addEventListener('touchmove', onMove, { passive: false });
  scroller.addEventListener('touchend', onUp, { passive: true });
  scroller.addEventListener('touchcancel', onUp, { passive: true });

  const pages: VerticalPages = {
    forward() {
      measure();
      if (page >= starts.length - 1) return false;
      goTo(page + 1, 'smooth');
      notePageTurn();
      return true;
    },
    back() {
      measure();
      if (page <= 0) return false;
      goTo(page - 1, 'smooth');
      notePageTurn();
      return true;
    },
    place() {
      return { at: page + 1, of: starts.length };
    },
    measure() {
      if (place.word() && sizeNow() !== sizedFor) return showForSize();
      sizedFor = sizeNow();
      cutFrom = 0;
      measure();
      const to = pageAt(starts, axis.offset(scroller), axis.range(scroller));
      lastPage = to;
      goTo(to, 'auto');
    },
    afterTextChanged() {
      // While held, the pages are measured again at `settled`.
      if (held) return;
      measure();
      show(page, 'auto');
    },
    hold() {
      held = true;
      past = 0;
      settleSoon();
    },
    textMoved() {
      placedAt = axis.offset(scroller);
    },
    settled() {
      if (!held) return;
      measure();
      held = false;
      lastPage = page;
      goTo(page, 'auto');
    },
    stop() {
      clearTimeout(settle);
      place.stop();
      resized?.disconnect();
      scroller.removeEventListener('scroll', onScroll);
      scroller.removeEventListener('wheel', onWheel, { capture: true });
      scroller.removeEventListener('touchstart', onDown);
      rule.remove();
      delete scroller.dataset.spread;
      scroller.removeEventListener('touchmove', onMove);
      scroller.removeEventListener('touchend', onUp);
      scroller.removeEventListener('touchcancel', onUp);
      scroller.style.removeProperty('--hl-page-hide-left');
      scroller.style.removeProperty('--hl-page-hide-right');
      delete scroller.dataset.pages;
    },
  };
  measure();
  return pages;
}
