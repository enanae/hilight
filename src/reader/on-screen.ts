/** What of the shown section is on screen: its words, the share of its text, and the place to keep for coming back. */
import type { PagePlace } from './page-place';
import type { Arrival } from './place-host';
import type { ReadingPlace, ScreenSpan } from './reader';
import { insideBox } from './screen-words';
import type { createSectionWordIndex, SectionWords } from './section-word-index';

interface Options {
  shown: () => { scroller: HTMLElement; view: { content: HTMLElement } } | null;
  /** How the shown section was opened, or null with no section. */
  arrival: () => Arrival | null;
  sectionIndex: () => number;
  busy: () => boolean;
  parts: () => SectionWords['parts'];
  index: Pick<ReturnType<typeof createSectionWordIndex>, 'shownSpans' | 'markedOffsets' | 'offsetOf'>;
  place: Pick<PagePlace, 'firstVisibleWord' | 'firstWordOffset' | 'firstWordShift' | 'scrollFraction' | 'atSectionStart' | 'atSectionEnd'>;
  /** Whether the box above the first paragraph (lead-row.ts) is shown. */
  leadShown: () => boolean;
}

export function createOnScreen({ shown, arrival, sectionIndex, busy, parts, index, place, leadShown }: Options) {
  const { shownSpans, markedOffsets, offsetOf } = index;

  function words(): { span: HTMLElement; at: number }[] {
    const screen = shown();
    if (!screen) return [];
    const box = screen.scroller.getBoundingClientRect();
    if (box.width === 0 && box.height === 0) return [];
    const spans = shownSpans();
    const first = place.firstVisibleWord(spans);
    const found: { span: HTMLElement; at: number }[] = [];
    // The scroller's box is read once, not again for each word: a laptop's screen holds hundreds of words.
    for (let i = first ? spans.indexOf(first) : spans.length; i < spans.length && insideBox(box, spans[i]!); i++) found.push({ span: spans[i]!, at: i });
    return found;
  }

  /** The first word's place in the text: read from the page only once the section on screen is the one counted, else where it was opened. */
  function firstWord(): { textOffset?: number | undefined; lineShift?: number | undefined } {
    const opened = arrival();
    if (opened !== null && shown() && !busy()) {
      const textOffset = place.firstWordOffset();
      return textOffset === undefined ? {} : { textOffset, lineShift: place.firstWordShift() };
    }
    return opened !== null && typeof opened === 'object' && 'fraction' in opened ? opened : {};
  }

  /** Whether the section's text ends with this word, but for its punctuation: false while its words are still being marked. */
  function endsWith(word: HTMLElement): boolean {
    const content = shown()?.view.content;
    if (!content || !markedOffsets() || shownSpans().at(-1) !== word) return false;
    const after = content.ownerDocument.createRange();
    after.setStartAfter(word);
    after.setEndAfter(content.lastChild ?? word);
    return !/[\p{L}\p{N}]/u.test(after.toString());
  }

  /** The section last asked for, null until it is known which, and where in it: see headedFor. */
  let asked: { sectionIndex: number | null; arrival: Arrival } | null = null;

  return {
    words,

    /** A section starts to load; returns which, as it was given. */
    goingTo(target: number | null | Promise<number | null>, to: Arrival): number | null | Promise<number | null> {
      const going: NonNullable<typeof asked> = { sectionIndex: null, arrival: to };
      asked = going;
      const known = (index: number | null) => (going.sectionIndex = index);
      return target instanceof Promise ? target.then(known) : known(target);
    },

    /** The place that will be shown once the section being loaded is there, or null when none is or the book is only being opened. */
    headedFor(): ReadingPlace | null {
      if (!busy() || arrival() === null) return null;
      const { sectionIndex: going = null, arrival: to = 'top' } = asked ?? {};
      if (going === null || going === sectionIndex()) return null;
      if (typeof to === 'object' && 'fraction' in to) {
        const { fraction, ...at } = to;
        return { sectionIndex: going, scrollFraction: fraction, ...at };
      }
      if (typeof to === 'object' && 'fragment' in to) return { sectionIndex: going, scrollFraction: 0, fragment: to.fragment };
      return { sectionIndex: going, scrollFraction: to === 'bottom' ? 1 : 0 };
    },

    wordsFrom(from: HTMLElement, count: number): HTMLElement[] {
      const spans = shownSpans();
      const at = spans.indexOf(from);
      return at < 0 ? [] : spans.slice(at, at + count);
    },

    position(): ReadingPlace {
      const kept: ReadingPlace = { sectionIndex: sectionIndex(), scrollFraction: place.scrollFraction() };
      const { textOffset, lineShift } = firstWord();
      if (textOffset === undefined) return kept;
      kept.textOffset = textOffset;
      if (lineShift !== undefined && lineShift !== 0) kept.lineShift = lineShift;
      return kept;
    },

    span(): ScreenSpan | null {
      const screen = shown();
      if (!screen || arrival() === null || busy()) return null;
      const total = markedOffsets()?.total ?? screen.view.content.textContent?.length ?? 0;
      if (total === 0) return null;
      const share = (node: Node) => Math.min(1, offsetOf(node) / total);
      const seen = words();
      const first = seen[0]?.span;
      const last = seen.at(-1)?.span;
      if (!last && leadShown() && !place.atSectionEnd()) return null;
      const from = place.atSectionStart() || !first ? 0 : share(first);
      const to = place.atSectionEnd() || !last || endsWith(last) ? 1 : Math.min(1, (offsetOf(last) + (last.textContent?.length ?? 0)) / total);
      const several = parts().length > 1 ? parts() : [];
      return { sectionIndex: sectionIndex(), from, to: Math.max(from, to), parts: several.map(({ fragment, start }) => ({ fragment: fragment ?? null, from: start ? share(start) : 0 })) };
    },
  };
}
