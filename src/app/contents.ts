/**
 * What the Contents list shows for each entry (story D2, mockup C1): how long it is, in pages and as a short bar,
 * and whether it is read, where the reader is now, or ahead. Worked out from the characters of text in each spine
 * section (reader/text-lengths.ts) and how far through the book's text the reader is.
 */
import type { TocItem } from '../types';

/** The characters of text on one printed page, roughly: what "11 pages" counts. */
export const CHARS_PER_PAGE = 1500;

export type EntryState = 'read' | 'here' | 'ahead';

export interface EntryFacts {
  state: EntryState;
  /** The entry's length in pages, at least 1 for an entry with text; null while the lengths are unknown. */
  pages: number | null;
  /** The entry's length against the longest entry at its depth, from 0 to 1; null while the lengths are unknown. */
  length: number | null;
  /** How much of the entry is behind the reader, from 0 to 1: 1 when read, 0 when ahead. */
  done: number;
}

interface Span {
  key: string;
  depth: number;
  start: number;
  end: number;
  /** The entry shares its section (one file of the epub) with other entries, so its own length is not known. */
  shared: boolean;
}

/** The characters of text before each section, and the book's total. */
function offsets(lengths: readonly number[]): { before: number[]; total: number } {
  const before: number[] = [];
  let total = 0;
  for (const n of lengths) {
    before.push(total);
    total += n;
  }
  return { before, total };
}

/**
 * Each entry with a place in the book, keyed as TocPanel keys them ("0/2" is the third child of the first entry), with
 * the text it covers: from its section's start to the start of the next entry at its depth or above, else the book's end.
 */
function spans(toc: readonly TocItem[], lengths: readonly number[]): Span[] {
  const { before, total } = offsets(lengths);
  const placed: (Omit<Span, 'end' | 'shared'> & { section: number })[] = [];
  const visit = (items: readonly TocItem[], path: string, depth: number) =>
    items.forEach((item, i) => {
      const key = path + i;
      if (item.location) placed.push({ key, depth, section: item.location.sectionIndex, start: before[item.location.sectionIndex] ?? total });
      visit(item.children, `${key}/`, depth + 1);
    });
  visit(toc, '', 0);
  // Entries that point into the same section (all of a book's tales in one file, a chapter and its notes) are told
  // apart only by an anchor, whose place in the text is not measured: their own lengths are unknown.
  const perSection = new Map<number, number>();
  for (const span of placed) perSection.set(span.section, (perSection.get(span.section) ?? 0) + 1);
  return placed.map(({ section, ...span }, i) => {
    const next = placed.slice(i + 1).find((later) => later.depth <= span.depth && later.start > span.start);
    return { ...span, end: next?.start ?? total, shared: (perSection.get(section) ?? 0) > 1 };
  });
}

/**
 * The facts for every placed entry. `currentKey` is the entry the reader is in (TocPanel's choice); `progress` how far
 * through the book's text the reader is (Reader.progress). Without lengths, only the current entry is known.
 */
export function entryFacts(
  toc: readonly TocItem[],
  lengths: readonly number[] | null,
  currentKey: string | null,
  progress: number | null,
): Map<string, EntryFacts> {
  const facts = new Map<string, EntryFacts>();
  if (!lengths) {
    if (currentKey !== null) facts.set(currentKey, { state: 'here', pages: null, length: null, done: 0 });
    return facts;
  }
  const all = spans(toc, lengths);
  const { total } = offsets(lengths);
  const at = (progress ?? 0) * total;
  const longest = new Map<number, number>();
  for (const span of all) if (!span.shared) longest.set(span.depth, Math.max(longest.get(span.depth) ?? 0, span.end - span.start));
  for (const span of all) {
    const size = span.end - span.start;
    const state: EntryState = span.key === currentKey ? 'here' : size > 0 && span.end <= at ? 'read' : 'ahead';
    if (span.shared) {
      facts.set(span.key, { state, pages: null, length: null, done: state === 'read' ? 1 : 0 });
      continue;
    }
    const done = state === 'read' ? 1 : state === 'here' && size > 0 ? Math.min(1, Math.max(0, (at - span.start) / size)) : 0;
    facts.set(span.key, {
      state,
      pages: size > 0 ? Math.max(1, Math.round(size / CHARS_PER_PAGE)) : 0,
      length: size / (longest.get(span.depth) || 1),
      done,
    });
  }
  return facts;
}

/** The share of the book's text that is one page: reading on by this much counts as reading on for a page. */
export function onePage(lengths: readonly number[] | null): number {
  const total = lengths?.reduce((sum, n) => sum + n, 0) ?? 0;
  return total > 0 ? Math.min(1, CHARS_PER_PAGE / total) : 1;
}
