/**
 * The shown section's marked words as the reader asks about them (reader.ts): which spans are shown, how many
 * characters of text come before a word, and the parts the words fall into (parts.ts).
 */
import { wordSpans } from './highlighter';
import type { OpenSection } from './open-section';
import { partAt, type Part } from './parts';
import { textOffsetOf, textOffsets, type TextOffsets } from './text-place';
import { stopIn, type StopRule } from './word-stops';

/** The shown section's word spans in text order, and the parts they fall into. */
export interface SectionWords {
  spans: HTMLElement[];
  parts: Part[];
}

interface Sources {
  open: OpenSection;
  words(): SectionWords;
  /** Whether the words are being marked now, so that the spans held may not be the ones on the page. */
  marking(): boolean;
}

export function createSectionWordIndex(sources: Sources) {
  /**
   * The word spans of the shown section, in reading order. Once it is marked they are the list found then (finding
   * them again reads every word of a long chapter: a tenth of a second on a phone, each time the reading is noted).
   */
  function shownSpans(): HTMLElement[] {
    const content = sources.open.screen?.view.content;
    if (!content) return [];
    const { spans } = sources.words();
    const found = !sources.marking() && spans.length > 0 && spans[0]!.isConnected && spans[spans.length - 1]!.isConnected;
    return found ? spans : wordSpans(content);
  }

  /** The text offsets of the marked words, worked out once for each list of them (see offsetOf). */
  let offsetIndex: { spans: HTMLElement[]; index: TextOffsets } | null = null;
  function markedOffsets(): TextOffsets | null {
    const content = sources.open.screen?.view.content;
    const words = sources.words();
    if (!content || shownSpans() !== words.spans || words.spans.length === 0) return null;
    if (offsetIndex?.spans !== words.spans) offsetIndex = { spans: words.spans, index: textOffsets(content, words.spans) };
    return offsetIndex.index;
  }

  /**
   * How many characters of the shown section's text come before a word: from the marked words' index when the section
   * is marked, read from the text otherwise. Asked at scroll frames, so not read from the whole text each time.
   */
  function offsetOf(span: Node): number {
    return markedOffsets()?.of(span) ?? textOffsetOf(sources.open.screen?.view.content!, span);
  }

  /** The words of a part; all of the section's when it has no such part. */
  function partSpans(index: number): HTMLElement[] {
    const words = sources.words();
    const part = words.parts[index];
    return part ? words.spans.slice(part.from, part.to) : words.spans;
  }

  /**
   * Where each word span is among the section's words, found once for each list of them: a press of Next word asked
   * for it by searching the whole list, word by word (a chapter of 30,000 words: 30,000 comparisons a press).
   */
  let positions: { spans: HTMLElement[]; at: Map<HTMLElement, number> } | null = null;
  function positionOf(span: HTMLElement): number {
    const { spans } = sources.words();
    if (positions?.spans !== spans) {
      const at = new Map<HTMLElement, number>();
      spans.forEach((s, i) => at.set(s, i));
      positions = { spans, at };
    }
    return positions.at.get(span) ?? -1;
  }

  function partOf(span: HTMLElement | null): number {
    const words = sources.words();
    return span && words.parts.length > 1 ? partAt(words.parts, positionOf(span)) : 0;
  }

  /** The first (dir 1) or last (dir -1) word to stop at in the first part from index `first` on, in direction dir, that has one. */
  function stopFrom(first: number, dir: 1 | -1, rule: StopRule): { span: HTMLElement; label: string | null } | null {
    const words = sources.words();
    for (let i = first; i >= 0 && i < Math.max(1, words.parts.length); i += dir) {
      const spans = partSpans(i);
      const span = stopIn(spans, dir === 1 ? 0 : spans.length - 1, dir, rule);
      if (span) return { span, label: words.parts[i]?.label ?? null };
    }
    return null;
  }

  /** The spans of the part that holds `from`, or null when `from` is not a word of the shown section. */
  function partAround(from: HTMLElement): { spans: HTMLElement[]; at: number; part: number } | null {
    const span = stopAround(from);
    if (!span) return null;
    const words = sources.words();
    return { spans: words.spans.slice(span.from, span.to), at: span.at - span.from, part: span.part };
  }

  /**
   * Where `from` is among the section's words, and the range of its part: [from, to). Null when `from` is not a word
   * of the shown section. Nothing is copied: a step reads the section's own list of words.
   */
  function stopAround(span: HTMLElement): { at: number; part: number; from: number; to: number } | null {
    const words = sources.words();
    const at = positionOf(span);
    if (at < 0) return null;
    const part = words.parts.length > 1 ? partAt(words.parts, at) : 0;
    const range = words.parts.length > 1 ? words.parts[part] : undefined;
    return { at, part, from: range?.from ?? 0, to: range?.to ?? words.spans.length };
  }

  /** The word after (dir 1) or before (dir -1) `from` to stop at, inside the part that holds it; null at the part's end. */
  function stopBeside(from: HTMLElement, dir: 1 | -1, rule: StopRule): HTMLElement | null {
    const around = stopAround(from);
    return around ? stopIn(sources.words().spans, around.at + dir, dir, rule, around.from, around.to) : null;
  }

  /** The first word to stop at from `span` on, itself included; from the section's start with none. */
  function stopFromWord(span: HTMLElement | null, rule: StopRule): HTMLElement | null {
    return stopIn(sources.words().spans, span ? Math.max(0, positionOf(span)) : 0, 1, rule);
  }

  return { shownSpans, markedOffsets, offsetOf, partSpans, partOf, stopFrom, partAround, stopAround, stopBeside, stopFromWord };
}
