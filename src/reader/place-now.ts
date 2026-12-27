/** Where the reader is on the page of the shown section, read and never changed (page-place.ts). */
import { scrollAxis } from './axis';
import type { PlaceHost } from './place-host';
import { firstWordOnScreen, isCutAtTop, isOnScreen } from './screen-words';

/** The line height of the text around `node` (its box's height when none is set). */
export function lineHeightAt(node: Node | null, box: DOMRect, vertical: boolean): number {
  const element = node instanceof Element ? node : (node?.parentElement ?? null);
  const line = element ? parseFloat(getComputedStyle(element).lineHeight) : NaN;
  return Number.isFinite(line) && line > 0 ? line : vertical ? box.width : box.height;
}

export type PlaceNow = ReturnType<typeof createPlaceNow>;

export function createPlaceNow(host: PlaceHost) {
  const { open } = host;
  const axis = () => scrollAxis(open.vertical.value);

  /** Whether the page is laid out (it is not while hidden, nor in jsdom). */
  function laidOut(): boolean {
    const mounted = open.screen;
    if (!mounted) return false;
    const box = mounted.scroller.getBoundingClientRect();
    return box.width > 0 || box.height > 0;
  }

  /** Whether the page is scrolled to the start of the section, with the row of chapter buttons above the text on screen. */
  function atSectionStart(): boolean {
    const mounted = open.screen;
    return mounted !== null && axis().offset(mounted.scroller) < 1;
  }

  /** Whether the page is scrolled to the end of the section, with the row of chapter buttons on screen. */
  function atSectionEnd(): boolean {
    const mounted = open.screen;
    return mounted !== null && axis().range(mounted.scroller) - axis().offset(mounted.scroller) < 1;
  }

  /** Whether the reader sees the word: some of it is inside the scroller's box, and its line is not one that is hidden because the top edge cuts it. */
  function onScreen(span: HTMLElement): boolean {
    const mounted = open.screen;
    if (!mounted || !isOnScreen(mounted.scroller, span)) return false;
    return open.vertical.value || !isCutAtTop(span.getBoundingClientRect(), mounted.scroller.getBoundingClientRect().top);
  }

  /**
   * The first word on screen, or null when there is none (screen-words.ts). Among the marked words once the section is
   * marked: finding the words again reads every word of the chapter, which the place saved at each scroll did.
   */
  function firstVisibleWord(spans = host.index.shownSpans()): HTMLElement | null {
    const mounted = open.screen;
    if (!mounted) return null;
    return firstWordOnScreen({ scroller: mounted.scroller, content: mounted.view.content, vertical: open.vertical.value, busy: open.busy.value }, spans);
  }

  /** The first word on screen among those found once the section was marked. */
  const firstMarkedWord = () => firstVisibleWord(open.words.spans);

  /** How far the first word on screen sits from the top of the page, in its lines (see ReadingPlace.lineShift). */
  function firstWordShift(): number | undefined {
    const mounted = open.screen;
    if (!mounted || atSectionStart() || atSectionEnd()) return undefined;
    const word = firstVisibleWord();
    if (!word) return undefined;
    const box = word.getBoundingClientRect();
    const screen = mounted.scroller.getBoundingClientRect();
    const px = open.vertical.value ? screen.right - box.right : box.top - screen.top;
    return Math.round((px / lineHeightAt(word, box, open.vertical.value)) * 100) / 100;
  }

  /**
   * The first word on screen as the number of characters of the section's text before it, or undefined when
   * there is none. At the start or the end of the section, the place is kept as that edge (its scroll fraction,
   * 0 or 1) and not as a word: a word put at the top would hide the row above the text.
   */
  function firstWordOffset(): number | undefined {
    const mounted = open.screen;
    if (atSectionStart() || atSectionEnd()) return undefined;
    const word = mounted ? firstVisibleWord() : null;
    return word && mounted ? host.index.offsetOf(word) : undefined;
  }

  function scrollFraction(): number {
    const mounted = open.screen;
    if (!mounted) {
      const arrival = open.shown?.arrival ?? null;
      return arrival && typeof arrival === 'object' && 'fraction' in arrival ? arrival.fraction : 0;
    }
    const a = axis();
    const range = a.range(mounted.scroller);
    return range > 0 ? Math.min(1, a.offset(mounted.scroller) / range) : 0;
  }

  return { laidOut, atSectionStart, atSectionEnd, onScreen, firstVisibleWord, firstMarkedWord, firstWordShift, firstWordOffset, scrollFraction };
}
