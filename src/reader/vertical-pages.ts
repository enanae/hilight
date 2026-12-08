/**
 * Whole pages for vertical text on a phone (story VR7). The columns move a page at a time and a page ends between two
 * columns, so no column is ever cut at the screen's edge. A swipe from left to right brings the next page in from the
 * left; the other way goes back. A tap or a hold on a word is left to the word gestures: a swipe never marks a word.
 *
 * A page is measured from the text as laid out: the columns are the runs of ink across the page (text, pictures,
 * buttons), and a page ends in the gap before the first column that would not fit. Whatever of the next column the
 * screen would show past that gap is hidden by a mask, so the page's left edge is paper.
 */
import { scrollAxis, smoothScroll } from './axis';

/** A run of ink across the page, in px from the text's start (its right edge in vertical text): `from` < `to`. */
export interface Ink {
  from: number;
  to: number;
}

/** Room kept at a page's right, before its first column, when the gap allows it. */
const PAGE_LEAD_PX = 16;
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
    if (last && run.from < last.to - 0.5) last.to = Math.max(last.to, run.to);
    else columns.push({ ...run });
  }
  return columns;
}

/**
 * Where each page starts, in px from the text's start, for a screen `width` wide whose scroller goes as far as
 * `range`: the first at 0, each next one a little before the first column the page before could not show whole. A
 * column wider than the screen (a large picture) has a page of its own and is cut. The last page may start past
 * `range`: the scroller stops there, and the page before's columns that it then shows are hidden (hiddenEdges).
 */
export function pageStarts(columns: readonly Ink[], width: number, range = Infinity): number[] {
  const starts = [0];
  if (width <= 0) return starts;
  let at = 0;
  while (at < range) {
    const edge = at + width;
    const cut = columns.find((column) => column.to > edge + 0.5 && column.from >= at);
    if (!cut) break;
    // The first column past the page starts the next one; a column too wide for any page starts at its own edge.
    const next = cut.from > at + 1 ? cut.from : edge;
    const before = columns.filter((column) => column.to <= next).at(-1)?.to ?? at;
    let start = Math.max(before, next - PAGE_LEAD_PX);
    // The room before the column is kept only if the column still fits whole beside it.
    if (cut.to - cut.from <= width && start + width < cut.to) start = Math.max(before, Math.min(next, cut.to - width));
    if (start <= at) start = next;
    starts.push(start);
    at = start;
  }
  return starts;
}

/** The page shown at `offset`: the last that starts at or before it (a little slack for rounding). */
export function pageAt(starts: readonly number[], offset: number): number {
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
  stop(): void;
}

interface Options {
  /** The root the text and its rows are drawn in (the section's shadow root). */
  root: () => ParentNode | null;
  /** The word in focus (an open word's panel): its page is shown when something else scrolled. */
  inFocus?: () => HTMLElement | null;
  /** A page was turned or settled. */
  onPage?: () => void;
}

/** Elements measured as one piece of ink, beside the text: pictures and buttons. */
const SOLID = 'img, svg, video, canvas, button, hr';

/** Page the vertical text in `scroller` (story VR7); returns its controls. */
export function startVerticalPages(scroller: HTMLElement, options: Options): VerticalPages {
  const axis = scrollAxis(true);
  let columns: Ink[] = [];
  let starts: number[] = [0];
  let page = 0;
  /** Where this module last put the scroller; any other scroll settles on a whole page. */
  let placedAt: number | null = null;
  let settle = 0;
  scroller.dataset.pages = '';

  function width(): number {
    return scroller.clientWidth;
  }

  function measure(): void {
    const root = options.root();
    const box = scroller.getBoundingClientRect();
    const offset = axis.offset(scroller);
    const ink: Ink[] = [];
    const add = (rect: DOMRect) => {
      if (rect.width <= 0 || rect.height <= 0) return;
      const from = box.right - rect.right + offset;
      ink.push({ from, to: from + rect.width });
    };
    if (root) {
      const doc = scroller.ownerDocument;
      const walker = doc.createTreeWalker(root as Node, NodeFilter.SHOW_TEXT);
      const range = doc.createRange();
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (!node.textContent?.trim()) continue;
        range.selectNodeContents(node);
        for (const rect of range.getClientRects()) add(rect);
      }
      root.querySelectorAll?.(SOLID).forEach((element) => add(element.getBoundingClientRect()));
    }
    columns = columnsOf(ink);
    starts = pageStarts(columns, width(), axis.range(scroller));
    page = Math.min(page, starts.length - 1);
  }

  function show(to: number, behavior: ScrollBehavior): void {
    page = Math.max(0, Math.min(starts.length - 1, to));
    const offset = Math.min(starts[page] ?? 0, axis.range(scroller));
    placedAt = offset;
    mask(offset);
    axis.setOffset(scroller, offset);
    if (behavior === 'smooth' && typeof scroller.animate === 'function') slideIn();
    options.onPage?.();
  }

  /** The new page slides in from the side it comes from, as paper does. */
  let lastPage = 0;
  function slideIn(): void {
    const from = page > lastPage ? -1 : 1;
    lastPage = page;
    if (smoothScroll() === 'auto') return;
    scroller.animate([{ transform: `translateX(${from * 24}%)`, opacity: 0.4 }, { transform: 'none', opacity: 1 }], { duration: 220, easing: 'ease-out' });
  }

  function mask(offset: number): void {
    const { left, right } = hiddenEdges(starts, columns, page, offset, width());
    scroller.style.setProperty('--hl-page-hide-left', `${Math.round(left)}px`);
    scroller.style.setProperty('--hl-page-hide-right', `${Math.round(right)}px`);
  }

  /** Settle a scroll this module did not make on the page of the word in focus, else of the first column shown. */
  function onScroll(): void {
    const offset = axis.offset(scroller);
    if (placedAt !== null && Math.abs(offset - placedAt) < 1) return;
    clearTimeout(settle);
    settle = window.setTimeout(() => {
      measure();
      const now = axis.offset(scroller);
      const focus = options.inFocus?.();
      let to = pageAt(starts, now);
      if (focus?.isConnected) {
        const rect = focus.getBoundingClientRect();
        const box = scroller.getBoundingClientRect();
        if (rect.width > 0) to = pageAt(starts, box.right - rect.right + now);
      }
      lastPage = to;
      show(to, 'auto');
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

  const resized = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => {
    measure();
    show(page, 'auto');
  });
  resized?.observe(scroller);
  scroller.addEventListener('scroll', onScroll, { passive: true });
  scroller.addEventListener('touchstart', onDown, { passive: true });
  scroller.addEventListener('touchmove', onMove, { passive: false });
  scroller.addEventListener('touchend', onUp, { passive: true });
  scroller.addEventListener('touchcancel', onUp, { passive: true });

  const pages: VerticalPages = {
    forward() {
      measure();
      if (page >= starts.length - 1) return false;
      show(page + 1, 'smooth');
      return true;
    },
    back() {
      measure();
      if (page <= 0) return false;
      show(page - 1, 'smooth');
      return true;
    },
    place() {
      return { at: page + 1, of: starts.length };
    },
    measure() {
      measure();
      const to = pageAt(starts, axis.offset(scroller));
      lastPage = to;
      show(to, 'auto');
    },
    stop() {
      clearTimeout(settle);
      resized?.disconnect();
      scroller.removeEventListener('scroll', onScroll);
      scroller.removeEventListener('touchstart', onDown);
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
