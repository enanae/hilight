/**
 * What the Contents list shows for each entry (story D2, mockup C1): how long it is, in pages and as a short bar,
 * and whether it is read to its end (story RK1), where the reader is now, or ahead. Worked out from the characters of
 * text in each spine section (reader/text-lengths.ts), how far through the book's text the reader is, and the record
 * of the entries read (reading-record.ts).
 */
import type { TocItem } from '../types';

/** The characters of text on one printed page, roughly: what "11 pages" counts. */
export const CHARS_PER_PAGE = 1500;

export type EntryState = 'read' | 'here' | 'ahead';

/** Whether an entry is the book's story, or comes before or after it (a title page, credits: story RK3). */
export type EntryKind = 'story' | 'before' | 'after';

export interface EntryFacts {
  state: EntryState;
  kind: EntryKind;
  /** The entry's length in pages, at least 1 for an entry with text; null while the lengths are unknown. */
  pages: number | null;
  /** The entry's length against the longest entry at its depth, from 0 to 1; null while the lengths are unknown. */
  length: number | null;
  /** How much of the entry is before the reader's place, from 0 to 1 (Back to my place says it); 0 when not here. */
  done: number;
  /** For the entry the reader is in: the pages after the place, as Contents counts pages (may be under 1); else null. */
  pagesLeft: number | null;
}

/** An entry's text, in characters from the book's start (see offsets): from its start to the next entry's at its depth or above. */
export interface EntryBounds {
  key: string;
  depth: number;
  section: number;
  start: number;
  end: number;
  /** The entry shares its section (one file of the epub) with other entries; its own length is known only while that section is shown. */
  shared: boolean;
}

/** Where the story starts and ends, in characters from the book's start (story RK3). */
export interface StoryChars {
  start: number;
  end: number;
}

/**
 * Where the parts of the section on screen start (Reader.screenSpan): entries that share that section are measured
 * by them, as shares of its text.
 */
export interface ShownParts {
  sectionIndex: number;
  parts: readonly { fragment: string | null; from: number }[];
}

/** The characters of text before each section, and the book's total. */
export function offsets(lengths: readonly number[]): { before: number[]; total: number } {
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
 * the text it covers: from its start to the start of the next entry at its depth or above, else the book's end. An
 * entry that shares its section starts at the section's start, unless `shown` says where its part starts.
 */
export function entryBounds(toc: readonly TocItem[], lengths: readonly number[], shown: ShownParts | null = null): EntryBounds[] {
  const { before, total } = offsets(lengths);
  const placed: { key: string; depth: number; section: number; start: number }[] = [];
  const visit = (items: readonly TocItem[], path: string, depth: number) =>
    items.forEach((item, i) => {
      const key = path + i;
      const location = item.location;
      if (location) {
        const section = location.sectionIndex;
        const sectionStart = before[section] ?? total;
        const part = shown?.sectionIndex === section ? shown.parts.find((p) => p.fragment === location.fragment) : undefined;
        placed.push({ key, depth, section, start: sectionStart + (part ? part.from * (lengths[section] ?? 0) : 0) });
      }
      visit(item.children, `${key}/`, depth + 1);
    });
  visit(toc, '', 0);
  // Entries that point into the same section (all of a book's tales in one file, a chapter and its notes) are told
  // apart only by an anchor, whose place in the text is measured only on screen.
  const perSection = new Map<number, number>();
  for (const entry of placed) perSection.set(entry.section, (perSection.get(entry.section) ?? 0) + 1);
  return placed.map((entry, i) => {
    const next = placed.slice(i + 1).find((later) => later.depth <= entry.depth && later.start > entry.start);
    const shared = (perSection.get(entry.section) ?? 0) > 1 && shown?.sectionIndex !== entry.section;
    return { ...entry, end: next?.start ?? total, shared };
  });
}

/** Whether an entry is the story, or before or after it. */
function kindOf(entry: Pick<EntryBounds, 'start' | 'end'>, story: StoryChars | null): EntryKind {
  if (!story) return 'story';
  if (entry.end <= story.start && entry.end > entry.start) return 'before';
  if (entry.start >= story.end) return 'after';
  return 'story';
}

/** What Contents needs to say about each entry, besides the entry's own place (see entryFacts). */
export interface ContentsState {
  /** The entry the reader is in (TocPanel's choice). */
  currentKey: string | null;
  /** How far through the book's text the reader is (Reader.progress). */
  progress: number | null;
  /** The entries read to their end (story RK1). */
  read: ReadonlySet<string>;
  /** Where the story starts and ends, once known. */
  story: StoryChars | null;
  shown?: ShownParts | null;
  /** The characters of text on one page: the reader's screen where it is measured (chapter-place.ts), else CHARS_PER_PAGE. */
  charsPerPage?: number;
  /** The pages a whole section fills, where it was measured on screen (Reader.sectionScreens); null where not. */
  pagesOf?: (section: number) => number | null;
}

/**
 * A length in pages as a whole number of them, as the bottom bar counts the pages left (chapter-place.ts): a chapter of
 * 20.3 screens is 21 pages, and its first says "20 pages left". At least 1.
 */
export function wholePages(pages: number): number {
  return Math.max(1, Math.ceil(pages - 0.02));
}

/** An entry's pages: each whole section in it as measured on screen, where it was, and the rest by its characters. */
function pagesIn(entry: EntryBounds, lengths: readonly number[], before: readonly number[], charsPerPage: number, pagesOf: ContentsState['pagesOf']): number {
  let pages = 0;
  for (let section = entry.section; section < lengths.length; section++) {
    const start = before[section] ?? 0;
    const end = start + (lengths[section] ?? 0);
    if (start >= entry.end) break;
    const from = Math.max(start, entry.start);
    const to = Math.min(end, entry.end);
    if (to <= from) continue;
    const measured = from === start && to === end ? (pagesOf?.(section) ?? null) : null;
    pages += measured ?? (to - from) / charsPerPage;
  }
  return pages;
}

/**
 * The facts for every placed entry. An entry is read only when it was read to its end (story RK1): a place past it
 * says nothing. Without lengths, only the current entry and the entries read are known.
 */
export function entryFacts(toc: readonly TocItem[], lengths: readonly number[] | null, { currentKey, progress, read, story, shown = null, charsPerPage = CHARS_PER_PAGE, pagesOf }: ContentsState): Map<string, EntryFacts> {
  const facts = new Map<string, EntryFacts>();
  const none = { pages: null, length: null, done: 0, pagesLeft: null, kind: 'story' as const };
  if (!lengths) {
    for (const key of read) facts.set(key, { ...none, state: 'read' });
    if (currentKey !== null) facts.set(currentKey, { ...none, state: 'here' });
    return facts;
  }
  const all = entryBounds(toc, lengths, shown);
  const { before, total } = offsets(lengths);
  const at = (progress ?? 0) * total;
  const longest = new Map<number, number>();
  for (const entry of all) if (!entry.shared) longest.set(entry.depth, Math.max(longest.get(entry.depth) ?? 0, entry.end - entry.start));
  for (const entry of all) {
    const size = entry.end - entry.start;
    const kind = kindOf(entry, story);
    const state: EntryState = entry.key === currentKey ? 'here' : kind === 'story' && read.has(entry.key) ? 'read' : 'ahead';
    if (entry.shared) {
      facts.set(entry.key, { state, kind, pages: null, length: null, done: 0, pagesLeft: null });
      continue;
    }
    const here = state === 'here' && size > 0;
    facts.set(entry.key, {
      state,
      kind,
      pages: size > 0 ? wholePages(pagesIn(entry, lengths, before, charsPerPage, pagesOf)) : 0,
      length: size / (longest.get(entry.depth) || 1),
      done: here ? Math.min(1, Math.max(0, (at - entry.start) / size)) : 0,
      pagesLeft: here ? Math.max(0, entry.end - Math.max(at, entry.start)) / charsPerPage : null,
    });
  }
  return facts;
}

/**
 * The entries of the story that end before a place in the book (0..1 of its text), as Contents ticked them before
 * story RK1: given once to a book read before, so that nobody loses a record of past reading.
 */
export function entriesBefore(toc: readonly TocItem[], lengths: readonly number[], place: number, story: StoryChars | null): string[] {
  const at = place * offsets(lengths).total;
  return entryBounds(toc, lengths)
    .filter((entry) => !entry.shared && entry.end > entry.start && entry.end <= at && kindOf(entry, story) === 'story')
    .map((entry) => entry.key);
}

/** The share of the book's text that is one page: reading on by this much counts as reading on for a page. */
export function onePage(lengths: readonly number[] | null): number {
  const total = lengths?.reduce((sum, n) => sum + n, 0) ?? 0;
  return total > 0 ? Math.min(1, CHARS_PER_PAGE / total) : 1;
}

/**
 * The path (child indices from the top) of the entry for the shown section.
 * Where the shown section holds several chapters, the entries of the one on screen (`part`, its entry's fragment):
 * the one last chosen among them, else the last of them, the most deeply nested. Otherwise the entry last chosen,
 * while its section is shown. Otherwise, when entries
 * point into the shown section, the first of them in reading order (the
 * section's top is nearest to it); of entries at that same place the last,
 * which is the most deeply nested. Otherwise the last entry in reading order
 * whose section is the nearest before the shown one.
 */
export function pathTo(items: TocItem[], sectionIndex: number, chosen: number[] | null, part?: string | null): number[] | null {
  const entries: { path: number[]; at: number; fragment: string | null }[] = [];
  const visit = (list: TocItem[], path: number[]) => {
    list.forEach((item, i) => {
      const here = [...path, i];
      if (item.location) entries.push({ path: here, at: item.location.sectionIndex, fragment: item.location.fragment });
      visit(item.children, here);
    });
  };
  visit(items, []);

  const key = chosen?.join('/');
  if (part !== undefined) {
    const inPart = entries.filter((e) => e.at === sectionIndex && e.fragment === part);
    if (inPart.some((e) => e.path.join('/') === key)) return chosen;
    if (inPart.length > 0) return inPart.at(-1)!.path;
  }
  if (entries.some((e) => e.at === sectionIndex && e.path.join('/') === key)) return chosen;
  const here = entries.filter((e) => e.at === sectionIndex);
  if (here.length > 0) return here.filter((e) => e.fragment === here[0]!.fragment).at(-1)!.path;
  let best: number[] | null = null;
  let bestAt = -1;
  for (const { path, at } of entries) {
    if (at < sectionIndex && bestAt <= at) {
      best = path;
      bestAt = at;
    }
  }
  return best;
}
