/**
 * Keeps the reader's place on the page of the shown section while the page settles: a restored place, the first word on
 * screen or a pressed word. Where the reader is now is read in place-now.ts, and page-scrolls.ts takes the page
 * somewhere else; the reader asks for all of it here.
 */
import { linePosition, scrollAxis, startLine } from './axis';
import { layOutUpTo } from './late-layout';
import { createPageScrolls } from './page-scrolls';
import { holdWhileSettling } from './place-hold';
import type { Arrival, PlaceHost } from './place-host';
import { createPlaceNow } from './place-now';
import { textBoxAt } from './text-place';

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

/** Where the line of `box` is, from the page's own edge: the list of books opened above the page moves the page, not its text. */
function lineOnPage(box: DOMRect, scroller: HTMLElement, vertical: boolean): number {
  return linePosition(box, vertical).line - startLine(scroller.getBoundingClientRect(), vertical);
}

type PlaceHolder = ReturnType<typeof createPlaceHolder>;

/** Holds one place at a time while the page settles: a new hold ends the one before. */
function createPlaceHolder(host: PlaceHost) {
  const { open } = host;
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
      const { scroller, view, endOffer } = open.screen!;
      const watched = endOffer ? [view.content, endOffer.row] : [view.content];
      const stop: () => void = holdWhileSettling(scroller, watched, keep, {
        offset: () => scrollAxis(open.vertical.value).offset(scroller),
        halfScreen: () => (open.vertical.value ? scroller.clientWidth : scroller.clientHeight) / 2,
        length: () => (open.vertical.value ? scroller.scrollWidth : scroller.scrollHeight),
        ms: HOLD_PLACE_MS,
        settling: () => open.marking.peek(),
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
  const { open } = host;
  const mounted = open.screen;
  holder.release();
  if (!mounted) return;
  const { scroller } = mounted;
  // Its first line: a word broken over two lines by the rewrap has its middle between them, and went up by half a line.
  const line = () => lineOnPage(word.getClientRects()[0] ?? word.getBoundingClientRect(), scroller, open.vertical.value);
  const at = line();
  const stop = holder.hold(() => {
    if (!word.isConnected) return stop();
    const axis = scrollAxis(open.vertical.value);
    const moved = line() - at;
    if (Math.abs(moved) >= 1) axis.setOffset(scroller, axis.offset(scroller) + moved);
  });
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
  const { open } = host;
  const axis = () => scrollAxis(open.vertical.value);
  const holder = createPlaceHolder(host);
  const now = createPlaceNow(host);
  const scrolls = createPageScrolls(host);
  const { laidOut, atSectionStart, atSectionEnd, firstVisibleWord } = now;
  const { scrollToText } = scrolls;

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
    const mounted = open.screen;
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
      return box ? lineOnPage(box, scroller, open.vertical.value) : 0;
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
   * Once a scroll rests, lay out the paragraphs above the screen that were passed too fast to be drawn, keeping the
   * first word on screen where it is (late-layout.ts): scrolling back up then never meets a paragraph that grows.
   */
  function layOutPassed(): boolean {
    const mounted = open.screen;
    if (!mounted || open.vertical.value || mounted.view.content.dataset.hlLong === undefined) return false;
    open.farText?.follow();
    const word = firstVisibleWord(open.words.spans);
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
    if (open.marking.peek() && !holder.holds()) holdPlace(undefined, 0, { atRest: true });
  }

  /** A scroll has come to rest: what it passed is laid out, and the text now on screen stays where it is. */
  function scrollRested(): void {
    layOutPassed();
    holdWhileMarking();
  }

  /** Whether the place is a kept button scrolled into the section: that place is held while the page settles, as the end is. */
  function keptBelowTheTop(arrival: Arrival): boolean {
    const mounted = open.screen;
    return typeof arrival === 'object' && 'keep' in arrival && !!mounted && axis().offset(mounted.scroller) > 0;
  }

  /** Once a section is brought to where it was to be arrived at, hold that place while the page settles; the top needs no holding. */
  function holdArrival(arrival: Arrival): void {
    const byFraction = typeof arrival === 'object' && 'fraction' in arrival;
    if (arrival !== 'bottom' && !byFraction && !keptBelowTheTop(arrival)) return;
    holdPlace(heldText(arrival), byFraction ? arrival.lineShift : 0, { fromBelow: arrival === 'bottom' });
  }

  /**
   * Keep the first word on screen where it is. With `whole`, a word that runs on from the vertical page before starts
   * at the page's edge instead: the page is cut there in the new size, and the word is then on it, not before it.
   */
  function holdFirstWord(whole: boolean): void {
    const shift = now.firstWordShift() ?? 0;
    holdPlace(now.firstWordOffset(), whole ? Math.max(0, shift) : shift);
  }

  return {
    ...now,
    ...scrolls,
    holdPlace,
    holdArrival,
    holdFirstWord,
    holdWord(word: HTMLElement): void {
      if (laidOut()) holdWord(host, holder, word);
    },
    /** Stop keeping a restored place. */
    release: holder.release,
    layOutPassed,
    scrollRested,
    holdWhileMarking,
  };
}
