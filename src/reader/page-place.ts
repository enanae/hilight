/**
 * Where the reader is on the page of the shown section, and keeping it there: scrolling to a place, the first word on
 * screen, how far through the section the page is, and holding a restored place while the page settles. Moved out of
 * createReader as it was (23 Dec 2026).
 */
import { linePosition, scrollAxis, startLine } from './axis';
import { firstWordOnScreen, isOnScreen } from './screen-words';
import type { SectionView } from './section-view';
import { holdWhileSettling } from './place-hold';
import type { FarText } from './far-text';
import { layOutUpTo } from './late-layout';
import { textBoxAt, textPointAt } from './text-place';

/**
 * Where to scroll once a section is shown. `keep`: the chapter button just pressed back where it
 * was on screen (`line`, see linePosition), so that it can be pressed again without moving.
 */
export type Arrival = 'top' | 'bottom' | { fragment: string } | { fraction: number; textOffset?: number; lineShift?: number } | { keep: HTMLElement; line: number };

/** How long a restored place is kept while the page settles (see holdPlace), and longer while words are still being marked. */
export const HOLD_PLACE_MS = 3000;

/**
 * Whether a page is held at its section's end while it settles. A section shorter than the screen is at its start and
 * its end at once: it is held at its start, where its title is, unless it was arrived at from below (Previous from the
 * next section). Held at its end, its text went off the top once the chapter's end was drawn under it (full run, 21 Dec:
 * a one-line chapter opened from Contents showed only its end, and Tab found no word on screen).
 */
function heldAtEnd(atStart: boolean, atEnd: boolean, fromBelow: boolean): boolean {
  return atEnd && (fromBelow || !atStart);
}

/** The line height of the text around `node` (its box's height when none is set). */
function lineHeightAt(node: Node | null, box: DOMRect, vertical: boolean): number {
  const element = node instanceof Element ? node : (node?.parentElement ?? null);
  const line = element ? parseFloat(getComputedStyle(element).lineHeight) : NaN;
  return Number.isFinite(line) && line > 0 ? line : vertical ? box.width : box.height;
}

/** What the page place needs from the reader around it. */
export interface PlaceHost {
  /** The section shown now, or null. */
  shown(): { scroller: HTMLElement; view: SectionView; endOffer: { row: HTMLElement } | null } | null;
  /** Where the shown section was to be arrived at, while it is not on the page. */
  arrival(): Arrival | null;
  vertical(): boolean;
  busy(): boolean;
  /** The words away from the screen are still being marked: a line above it can still wrap otherwise, and move the text on screen. */
  marking(): boolean;
  /** The shown section's marked word spans, in order. */
  markedSpans(): HTMLElement[];
  /** The shown section's word spans as they are now (section-word-index.ts). */
  shownSpans(): HTMLElement[];
  /** The characters of the section's text before a word. */
  offsetOf(word: HTMLElement): number | undefined;
  /** The shown long section's far paragraphs, while followed (far-text.ts). */
  farText(): FarText | null;
}

/** Where the line of `box` is, from the page's own edge: the list of books opened above the page moves the page, not its text. */
function lineOnPage(box: DOMRect, scroller: HTMLElement, vertical: boolean): number {
  return linePosition(box, vertical).line - startLine(scroller.getBoundingClientRect(), vertical);
}

type PlaceHolder = ReturnType<typeof createPlaceHolder>;

/** Holds one place at a time while the page settles: a new hold ends the one before. */
function createPlaceHolder(host: PlaceHost) {
  /** Stops keeping the place held now. */
  let releasePlace: (() => void) | null = null;
  return {
    release: () => releasePlace?.(),
    holds: () => releasePlace !== null,
    /**
     * Run `keep` each time the text or the chapter's end changes size (the end is drawn once its words are counted: a
     * place at the end stays at the end below it) and as the fonts arrive; see place-hold.ts. Returns what lets go.
     */
    hold(keep: () => void, atRest = false): () => void {
      const { scroller, view, endOffer } = host.shown()!;
      const watched = endOffer ? [view.content, endOffer.row] : [view.content];
      const stop: () => void = holdWhileSettling(scroller, watched, keep, {
        offset: () => scrollAxis(host.vertical()).offset(scroller),
        halfScreen: () => (host.vertical() ? scroller.clientWidth : scroller.clientHeight) / 2,
        length: () => (host.vertical() ? scroller.scrollWidth : scroller.scrollHeight),
        ms: HOLD_PLACE_MS,
        settling: () => host.marking(),
        atRest,
        onReleased: () => {
          if (releasePlace === stop) releasePlace = null;
        },
      });
      releasePlace = stop;
      return stop;
    },
  };
}

/**
 * Keep a word on screen where it is through a rewrap: the word the reader just pressed, when the press opens a column
 * that the text rewraps beside. With the first word on screen kept instead, the pressed word went down by up to
 * 268 px as the lines above it got shorter (24 Dec 2026).
 */
function holdWord(host: PlaceHost, holder: PlaceHolder, word: HTMLElement): void {
  const mounted = host.shown();
  holder.release();
  if (!mounted) return;
  const { scroller } = mounted;
  // Its first line: a word broken over two lines by the rewrap has its middle between them, and went up by half a line.
  const line = () => lineOnPage(word.getClientRects()[0] ?? word.getBoundingClientRect(), scroller, host.vertical());
  const at = line();
  const stop = holder.hold(() => {
    if (!word.isConnected) return stop();
    const axis = scrollAxis(host.vertical());
    const moved = line() - at;
    if (Math.abs(moved) >= 1) axis.setOffset(scroller, axis.offset(scroller) + moved);
  });
}

/**
 * Bring an element of the section to the start of the screen ('start' of the block direction: the top, or the
 * right edge in vertical text) by scrolling the page alone. scrollIntoView also scrolls every box around the
 * page that can scroll, the document among them: on a phone that pushed the book's name off the top of the
 * screen after a jump from Contents. Those are put back.
 */
function scrollPageAlone(scroller: HTMLElement, element: Element): void {
  const around: { box: Element; top: number; left: number }[] = [];
  for (let box = scroller.parentElement; box; box = box.parentElement) around.push({ box, top: box.scrollTop, left: box.scrollLeft });
  const page = scroller.ownerDocument.scrollingElement;
  if (page && !around.some((a) => a.box === page)) around.push({ box: page, top: page.scrollTop, left: page.scrollLeft });
  element.scrollIntoView({ block: 'start' });
  for (const { box, top, left } of around) {
    if (box.scrollTop !== top) box.scrollTop = top;
    if (box.scrollLeft !== left) box.scrollLeft = left;
  }
}

/**
 * The text a place restored by its fraction holds: its word's, or the section's first character for a place kept at the
 * section's start (fraction 0, no word). Without it, a short section not yet drawn to its end is at its start and its
 * end at once, and was held at the end: the starter book reloaded at the end of its first story, the chapter's end card
 * on screen (Must 4.3, 15 Dec).
 */
function heldText(arrival: Arrival): number | undefined {
  if (typeof arrival !== 'object' || !('fraction' in arrival)) return undefined;
  return arrival.textOffset ?? (arrival.fraction === 0 ? 0 : undefined);
}

export type PagePlace = ReturnType<typeof createPagePlace>;

export function createPagePlace(host: PlaceHost) {
  const axis = () => scrollAxis(host.vertical());
  const holder = createPlaceHolder(host);

  /**
   * After a place is restored by its fraction (a reload, an update), keep the
   * first word on screen where it is while the page settles, for HOLD_PLACE_MS
   * or until the reader scrolls, taps or presses a key. A web font that
   * arrives after the place is set, or any other late change of layout, moves
   * the text under a fixed offset; Chrome's scroll anchoring makes up for it,
   * Safari has none, and the same fraction then shows other lines.
   * A place at the very end of the section (a reload there, or a step back
   * into the previous section) keeps the end in view instead, with the row of
   * chapter buttons under the text: keeping the first word there let a
   * reflow push the text and that row down off the screen.
   */
  function holdPlace(textOffset?: number, lineShift = 0, { fromBelow = false, atRest = false } = {}): void {
    const mounted = host.shown();
    holder.release();
    if (!mounted || !laidOut()) return;
    const { scroller, view } = mounted;
    // A restored place is its word: held by its text (which outlives the marking of words), so that a late font that
    // rewraps the lines keeps that word's line at the top, not the line before it.
    const placeBox = () => (textOffset === undefined ? null : textBoxAt(view.content, textOffset));
    // A restored word near the end of a section whose end is not drawn yet (the chapter's end card comes a frame
    // later) is held too: the scroll stops short at the end meanwhile, which is not the reader's place (bug check, 4 Dec:
    // after an update, the page opened at the chapter's end). It is brought to the top once there is room.
    const restored = textOffset !== undefined && placeBox() !== null;
    // The words on screen are marked between the scroll to the place and this hold. Without scroll anchoring (Safari)
    // that can move the place down by several lines (place:reopenedBookShowsTheSameFirstWordWithoutScrollAnchoring,
    // 786 px at 22 px text), so the place is put back at the top before its line is taken.
    if (restored) scrollToText(textOffset, lineShift);
    // A place at the section's first character is its start, with the row above the text: the page stays at its top
    // as the section is drawn. It is not its end, though a section not drawn yet is at both (a starter book opened on
    // its first story went to the story's end once the chapter's end card was drawn below it, Mac run of 6 Dec).
    if (textOffset === 0) return axis().setOffset(scroller, 0);
    // A place given by its text before that text is laid out: brought to the top once it is.
    const waiting = textOffset !== undefined && !restored;
    const atEnd = !restored && !waiting && heldAtEnd(atSectionStart(), atSectionEnd(), fromBelow);
    // A page at the section's start, with the row above the text, stays at its start: holding its first word let a
    // rewrap (a larger text size) move the page by a pixel, the place was then saved as that word, and the next
    // visit opened with the chapter's title scrolled away (surprise probe, laptop, 10 Dec).
    const atStart = !restored && !waiting && !atEnd && atSectionStart();
    const word = atEnd || atStart || waiting ? null : firstVisibleWord();
    if (!atEnd && !atStart && !word && !restored && !waiting) return;
    const held = () => placeBox() ?? word?.getBoundingClientRect() ?? null;
    const lineOf = () => {
      const box = held();
      return box ? lineOnPage(box, scroller, host.vertical()) : 0;
    };
    const at = lineOf();
    const short = restored && atSectionEnd();
    const keep = () => {
      const a = axis();
      if ((short || waiting) && placeBox()) return scrollToText(textOffset!, lineShift);
      if (waiting) return;
      if (atEnd) {
        if (a.range(scroller) - a.offset(scroller) >= 1) a.setOffset(scroller, a.range(scroller));
        return;
      }
      if (atStart) {
        if (a.offset(scroller) !== 0) a.setOffset(scroller, 0);
        return;
      }
      if (placeBox() === null && !word?.isConnected) return stop();
      const moved = lineOf() - at;
      if (Math.abs(moved) >= 1) a.setOffset(scroller, a.offset(scroller) + moved);
    };
    const stop = holder.hold(keep, atRest);
  }

  /**
   * Before the page is taken to node (to the section's end with none), the paragraphs above it are laid out: see
   * late-layout.ts. Chrome's scroll anchoring missed too, once in twelve steps back up from a reopened place (115 px).
   */
  function layOutBefore(node: Node | null): void {
    const mounted = host.shown();
    if (!mounted || mounted.view.content.dataset.hlLong === undefined) return;
    host.farText()?.bringBackAround(node);
    layOutUpTo(mounted.view.content, node);
  }

  /**
   * Once a scroll rests, lay out the paragraphs above the screen that were passed too fast to be drawn, keeping the
   * first word on screen where it is (late-layout.ts): scrolling back up then never meets a paragraph that grows.
   */
  function layOutPassed(): boolean {
    const mounted = host.shown();
    if (!mounted || host.vertical() || mounted.view.content.dataset.hlLong === undefined) return false;
    host.farText()?.follow();
    const word = firstVisibleWord(host.markedSpans());
    if (!word) return false;
    const before = word.getBoundingClientRect().top;
    if (!layOutUpTo(mounted.view.content, word)) return false;
    const moved = word.getBoundingClientRect().top - before;
    if (Math.abs(moved) >= 1) axis().setOffset(mounted.scroller, axis().offset(mounted.scroller) + moved);
    return true;
  }

  /**
   * Once a scroll or a press is over, keep the first word on screen where it is while words above it are still being marked. A slow
   * phone marks a long chapter for ten seconds or more, and in Safari, which has no scroll anchoring, the text the
   * reader had scrolled to went down a line at a time meanwhile (25 Dec 2026).
   */
  function holdWhileMarking(): void {
    if (host.marking() && !holder.holds()) holdPlace(undefined, 0, { atRest: true });
  }

  /** A scroll has come to rest: what it passed is laid out, and the text now on screen stays where it is. */
  function scrollRested(): void {
    layOutPassed();
    holdWhileMarking();
  }

  /** Whether the page is laid out (it is not while hidden, nor in jsdom). */
  function laidOut(): boolean {
    const mounted = host.shown();
    if (!mounted) return false;
    const box = mounted.scroller.getBoundingClientRect();
    return box.width > 0 || box.height > 0;
  }

  function scrollTo(arrival: Arrival): void {
    const mounted = host.shown();
    if (!mounted) return;
    const { scroller, view } = mounted;
    const a = axis();
    if (arrival === 'top') a.setOffset(scroller, 0);
    else if (arrival === 'bottom') {
      layOutBefore(null);
      a.setOffset(scroller, a.range(scroller));
    } else if ('keep' in arrival) {
      layOutBefore(null);
      keepOnScreen(arrival);
    } else if ('fraction' in arrival) {
      layOutBefore(arrival.textOffset === undefined ? null : (textPointAt(view.content, arrival.textOffset)?.node ?? null));
      a.setOffset(scroller, arrival.fraction * a.range(scroller));
      if (arrival.textOffset !== undefined) scrollToText(arrival.textOffset, arrival.lineShift);
    } else {
      const target = view.content.querySelector(`#${CSS.escape(arrival.fragment)}`);
      // 'start' is the start of the block direction: the top, or the right edge in vertical text.
      if (target) scrollToStartOf(target);
      else a.setOffset(scroller, 0);
    }
  }

  /** Bring an element of the section to the start of the screen (scrollPageAlone), its text above laid out first. */
  function scrollToStartOf(element: Element): void {
    const mounted = host.shown();
    if (!element.scrollIntoView || !mounted) return;
    layOutBefore(element);
    scrollPageAlone(mounted.scroller, element);
  }

  /**
   * Scroll so that the pressed button is where it was on screen. The row it is in comes at the same
   * place in every section (the top row above the text, the bottom row at the end or at the screen's
   * bottom edge, see book-theme.css), so this is the start or the end of the section when the button
   * was pressed there. A button's line falls by as much as the offset grows (see linePosition).
   */
  function keepOnScreen({ keep, line }: { keep: HTMLElement; line: number }): void {
    const mounted = host.shown();
    if (!mounted) return;
    const { scroller } = mounted;
    const a = axis();
    a.setOffset(scroller, 0);
    const lineNow = linePosition(keep.getBoundingClientRect(), host.vertical()).line;
    a.setOffset(scroller, Math.min(a.range(scroller), Math.max(0, lineNow - line)));
  }

  /** Whether the place is a kept button scrolled into the section: that place is held while the page settles, as the end is. */
  function keptBelowTheTop(arrival: Arrival): boolean {
    const mounted = host.shown();
    return typeof arrival === 'object' && 'keep' in arrival && !!mounted && axis().offset(mounted.scroller) > 0;
  }

  /** Once a section is brought to where it was to be arrived at, hold that place while the page settles; the top needs no holding. */
  function holdArrival(arrival: Arrival): void {
    const byFraction = typeof arrival === 'object' && 'fraction' in arrival;
    if (arrival !== 'bottom' && !byFraction && !keptBelowTheTop(arrival)) return;
    holdPlace(heldText(arrival), byFraction ? arrival.lineShift : 0, { fromBelow: arrival === 'bottom' });
  }

  /** Whether any part of the span is inside the scroller's box. */
  function onScreen(span: HTMLElement): boolean {
    const mounted = host.shown();
    return mounted !== null && isOnScreen(mounted.scroller, span);
  }

  /**
   * The first word on screen, or null when there is none (screen-words.ts). Among the marked words once the section is
   * marked: finding the words again reads every word of the chapter, which the place saved at each scroll did.
   */
  function firstVisibleWord(spans = host.shownSpans()): HTMLElement | null {
    const mounted = host.shown();
    if (!mounted) return null;
    return firstWordOnScreen({ scroller: mounted.scroller, content: mounted.view.content, vertical: host.vertical(), busy: host.busy() }, spans);
  }

  /**
   * Bring the line of the character at `offset` to the start of the page (its top, or its right edge in vertical text),
   * or `lineShift` of its lines after it (before it, when negative). Does nothing when that text is not laid out.
   */
  function scrollToText(offset: number, lineShift = 0): void {
    const mounted = host.shown();
    if (!mounted) return;
    const { scroller, view } = mounted;
    const point = textPointAt(view.content, offset);
    layOutBefore(point?.node ?? null);
    const box = textBoxAt(view.content, offset);
    if (!box) return;
    const screen = scroller.getBoundingClientRect();
    const a = axis();
    const shift = lineShift === 0 ? 0 : lineShift * lineHeightAt(point?.node ?? null, box, host.vertical());
    a.setOffset(scroller, a.offset(scroller) + (host.vertical() ? screen.right - box.right : box.top - screen.top) - shift);
  }

  /** How far the first word on screen sits from the top of the page, in its lines (see ReadingPlace.lineShift). */
  function firstWordShift(): number | undefined {
    const mounted = host.shown();
    if (!mounted || atSectionStart() || atSectionEnd()) return undefined;
    const word = firstVisibleWord();
    if (!word) return undefined;
    const box = word.getBoundingClientRect();
    const screen = mounted.scroller.getBoundingClientRect();
    const px = host.vertical() ? screen.right - box.right : box.top - screen.top;
    return Math.round((px / lineHeightAt(word, box, host.vertical())) * 100) / 100;
  }

  /** Whether the page is scrolled to the end of the section, with the row of chapter buttons on screen. */
  function atSectionEnd(): boolean {
    const mounted = host.shown();
    return mounted !== null && axis().range(mounted.scroller) - axis().offset(mounted.scroller) < 1;
  }

  /** Whether the page is scrolled to the start of the section, with the row of chapter buttons above the text on screen. */
  function atSectionStart(): boolean {
    const mounted = host.shown();
    return mounted !== null && axis().offset(mounted.scroller) < 1;
  }

  /**
   * The first word on screen as the number of characters of the section's text before it, or undefined when
   * there is none. At the start or the end of the section, the place is kept as that edge (its scroll fraction,
   * 0 or 1) and not as a word: a word put at the top would hide the row above the text.
   */
  function firstWordOffset(): number | undefined {
    const mounted = host.shown();
    if (atSectionStart() || atSectionEnd()) return undefined;
    const word = mounted ? firstVisibleWord() : null;
    return word && mounted ? host.offsetOf(word) : undefined;
  }

  function scrollFraction(): number {
    const mounted = host.shown();
    if (!mounted) {
      const arrival = host.arrival();
      return arrival && typeof arrival === 'object' && 'fraction' in arrival ? arrival.fraction : 0;
    }
    const a = axis();
    const range = a.range(mounted.scroller);
    return range > 0 ? Math.min(1, a.offset(mounted.scroller) / range) : 0;
  }

  /**
   * Keep the first word on screen where it is. With `whole`, a word that runs on from the vertical page before starts
   * at the page's edge instead: the page is cut there in the new size, and the word is then on it, not before it.
   */
  function holdFirstWord(whole: boolean): void {
    const shift = firstWordShift() ?? 0;
    holdPlace(firstWordOffset(), whole ? Math.max(0, shift) : shift);
  }

  return {
    holdPlace,
    holdArrival,
    holdFirstWord,
    holdWord(word: HTMLElement): void {
      if (laidOut()) holdWord(host, holder, word);
    },
    /** Stop keeping a restored place. */
    release: holder.release,
    scrollTo,
    scrollToStartOf,
    keepOnScreen,
    onScreen,
    firstVisibleWord,
    scrollToText,
    firstWordShift,
    atSectionEnd,
    atSectionStart,
    firstWordOffset,
    scrollFraction,
    layOutBefore,
    layOutPassed,
    scrollRested,
    holdWhileMarking,
    laidOut,
  };
}
