/**
 * The line of text that is about to go under the page's top bar gets paler as it comes close to the bar, and is gone
 * before its letters are cut (Ane, 29 Dec 2026). How pale it is follows how far the page is scrolled: nothing starts by
 * itself while the page moves. Once the page stands still, a line that is half pale gets dark if none of it is cut, and
 * otherwise goes.
 *
 * The line is covered by a strip in the page's own colour that lies in the scroller and moves with the text, so no word
 * is restyled. At most a few words near the bar are measured in a frame: the search goes on from the word found last.
 */
import { boxOf } from './far-text';
import { isCutAtTop } from './screen-words';

/** A line starts to get paler this far under the bar. */
const STARTS_PX = 7;
/** The share of a line that is under the bar when the line is gone: the room over its letters. */
const GONE_AT = 0.15;
/** Room under the letters for the underline of an unknown word. */
const UNDER_PX = 3;
/** The line that gets paler, and the one before it, which is gone and not yet wholly under the bar. */
const STRIPS = 2;
/** A word this far from the bar is no longer a place to go on searching from. */
const FAR_PX = 600;
/** Words whose tops are less apart than this are on the same line. */
const SAME_LINE_PX = 8;

export interface Line {
  top: number;
  bottom: number;
}

/** How much of the line is gone, from 0 (dark) to 1, with the bar's lower edge at `edge`. */
export function shareGone({ top, bottom }: Line, edge: number): number {
  const passed = edge - (top - STARTS_PX);
  return Math.min(1, Math.max(0, passed / (STARTS_PX + (bottom - top) * GONE_AT)));
}

/** The same once the page stands still: no line is left half pale. */
export function shareGoneAtRest(line: Line, edge: number): number {
  return isCutAtTop(line, edge) ? 1 : 0;
}

interface Page {
  scroller: HTMLElement;
  /** The element that holds the text: when its size changes, the lines are elsewhere. */
  content: HTMLElement;
  vertical(): boolean;
  /** The words of the shown section in reading order. */
  words(): readonly HTMLElement[];
  /** The first word on screen, or null. */
  firstWord(): HTMLElement | null;
}

export interface PaleLines {
  /** The page has moved, by the reader or by the app: once a frame. */
  moved(): void;
  /** The page has not moved for a moment. */
  rested(): void;
  /** The words of the section have been found: its lines are known from now on. */
  wordsChanged(): void;
  stop(): void;
}

const lineOf = (word: HTMLElement): Line => word.getClientRects()[0] ?? boxOf(word);

function addStrip(scroller: HTMLElement): HTMLElement {
  const strip = scroller.ownerDocument.createElement('div');
  strip.className = 'pale-line';
  strip.setAttribute('aria-hidden', 'true');
  scroller.append(strip);
  return strip;
}

export function createPaleLines({ scroller, content, vertical, words, firstWord }: Page): PaleLines {
  const strips = Array.from({ length: STRIPS }, () => addStrip(scroller));
  let last: { word: HTMLElement; at: number } | null = null;
  let fingerDown = false;
  let still = true;

  /** Where in the words to start the search: the word found last if it is still near the bar. */
  function startOfSearch(all: readonly HTMLElement[], edge: number): number {
    if (last && all[last.at] === last.word && Math.abs(lineOf(last.word).top - edge) < FAR_PX) return last.at;
    const first = firstWord();
    return first ? all.indexOf(first) : -1;
  }

  /** The lines from the one the bar's edge is in, or comes to next. */
  function linesAt(edge: number): Line[] {
    const all = words();
    let at = startOfSearch(all, edge);
    if (at < 0) return [];
    while (at > 0 && lineOf(all[at - 1]!).bottom + UNDER_PX > edge) at--;
    while (at < all.length && lineOf(all[at]!).bottom + UNDER_PX <= edge) at++;
    last = at < all.length ? { word: all[at]!, at } : null;
    const lines: Line[] = [];
    for (; at < all.length && lines.length <= STRIPS; at++) {
      const line = lineOf(all[at]!);
      if (line.top > (lines.at(-1)?.top ?? -Infinity) + SAME_LINE_PX) lines.push(line);
    }
    return lines;
  }

  function draw(goneOf: typeof shareGone): void {
    const edge = scroller.getBoundingClientRect().top;
    const from = scroller.scrollTop;
    const lines = vertical() || from <= 0 ? [] : linesAt(edge);
    strips.forEach((strip, i) => {
      const line = lines[i];
      const gone = line ? goneOf(line, edge) : 0;
      strip.classList.toggle('still', still);
      strip.style.opacity = String(gone);
      // A strip left where it was would make a shorter chapter, opened after this one, longer than its text.
      if (!line) strip.style.height = strip.style.top = '0';
      if (!line || gone === 0) return;
      const bottom = Math.min(lines[i + 1]?.top ?? Infinity, line.bottom + UNDER_PX);
      strip.style.top = `${line.top - STARTS_PX - edge + from}px`;
      strip.style.height = `${bottom - line.top + STARTS_PX}px`;
    });
  }

  /** No finger holds the page: it stays where it is, and no line is left half pale. */
  function settle(): void {
    if (still && !fingerDown) draw(shareGoneAtRest);
  }

  const onTouch = (event: TouchEvent) => {
    fingerDown = event.touches.length > 0;
    settle();
  };
  const touches = ['touchstart', 'touchend', 'touchcancel'] as const;
  for (const type of touches) scroller.addEventListener(type, onTouch, { passive: true });
  const resized = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(settle);
  for (const box of [scroller, content]) resized?.observe(box);

  return {
    moved() {
      still = false;
      draw(shareGone);
    },
    rested() {
      still = true;
      settle();
    },
    wordsChanged: settle,
    stop() {
      resized?.disconnect();
      for (const type of touches) scroller.removeEventListener(type, onTouch);
      for (const strip of strips) strip.remove();
    },
  };
}
