/**
 * The sorting pile in the app (stories SP2 to SP8): opens Sort from the desk, reads which words wait in the open
 * book, starts a sort, saves what each step decides at once (so the page shows it, SP8), and keeps a sort that was
 * closed half done so that the start screen can offer "Carry on". The rules of a sort are in pile/pile.ts.
 */
import { effect, signal } from '@preact/signals';
import { bulkMarksOf, metIn } from '../diary/sittings';
import { SESSION_SIZES, type SessionSize } from '../practice/settings';
import { readStored, writeStored } from '../storage';
import { UNKNOWN, type Book, type Level } from '../types';
import { findOccurrences } from '../vocab/occurrences';
import { isNotForMe, setNotForMe } from '../vocab/not-for-me';
import { standsFor } from '../vocab/stands-for';
import { vocabulary } from '../vocab/vocabulary';
import { cleanSort, sourcesWithWords, type Before, type Candidate, type Outcome, type PileFacts, type Sort, type SortItem, type SourceId } from '../pile/pile';
import { grammarWords } from '../phrases/grammar-words';
import { bookSections, countsAround, type PilePlace } from '../pile/scan';
import { reader } from './actions';
import { addName, isName, removeName } from './corrections';
import { bookIdOf, sittings } from './diary';
import { language, modal, wordSplitting } from './state';

const SORT_KEY = 'hilight-sort';
const SIZE_KEY = 'hilight-sort-size';

/** How many words a sort takes: 6 unless the reader chose otherwise (D2). */
const storedSize = Number(readStored(SIZE_KEY));
export const sortSize = signal<SessionSize>(SESSION_SIZES.includes(storedSize as SessionSize) ? (storedSize as SessionSize) : 6);
effect(() => void writeStored(SIZE_KEY, String(sortSize.value)));

/** The sort under way, or the one closed half done; null when there is none. */
export const sort = signal<Sort | null>(readSort());
effect(() => void writeStored(SORT_KEY, sort.value ? JSON.stringify(sort.value) : ''));

/** Only these words (one sitting's, from the diary, story SP10) while Sort is open; null for every word. */
export const sortOnly = signal<ReadonlySet<string> | null>(null);
/** The name of that sitting, as the diary heads it ("Friday 4 December, evening"), for the start screen. */
export const sortSitting = signal<string | null>(null);

function readSort(): Sort | null {
  try {
    return cleanSort(JSON.parse(readStored(SORT_KEY) || 'null'));
  } catch {
    return null;
  }
}

/** Open Sort (the desk's tray), at its start screen, or at the sort closed half done; with `only`, one sitting's words. */
export function openSort(only: ReadonlySet<string> | null = null, sitting: string | null = null): void {
  sortOnly.value = only;
  sortSitting.value = only ? sitting : null;
  modal.value = 'sort';
}

/** Close Sort. A sort left half done is kept for Carry on; one at its end is over. */
export function closeSort(): void {
  if (sort.peek()?.step === 'end') sort.value = null;
  if (modal.peek() === 'sort') modal.value = null;
}

/** The sort closed half done in the open book, which the start screen offers to carry on. */
export function draftHere(): Sort | null {
  const kept = sort.value;
  const book = reader.book.value;
  if (!kept || !book || kept.step === 'end' || kept.language !== language.value || kept.book !== bookIdOf(book)) return null;
  return kept;
}

// ─── What waits ──────────────────────────────────────────────────────

/** Where the reader is in the open book. */
function readerPlace(): PilePlace {
  return { sectionIndex: reader.sectionIndex.peek(), fraction: reader.position().scrollFraction };
}

/** The open book's waiting words, by source; null without a book. */
export async function readPile(): Promise<{ id: SourceId; words: Candidate[] }[] | null> {
  const book = reader.book.peek();
  if (!book) return null;
  const lang = language.peek();
  const id = bookIdOf(book);
  const sections = await bookSections(book, lang, wordSplitting.peek().count);
  const records = metIn(sittings.peek(), lang, id);
  const grammar = grammarWords(lang);
  const facts: PileFacts = {
    counts: countsAround(sections, readerPlace()),
    looked: (word) => records.get(word)?.looked ?? 0,
    level: (word) => vocabulary.level(lang, word),
    // Grammar words too: a bulk mark takes them along, and the reader knew them by the first page.
    outside: (word) => isName(lang, word, word) || isNotForMe(lang, word) || grammar(word),
    marked: bulkMarksOf(sittings.peek(), lang, id).flatMap(({ mark }) => mark.words),
    ...(sortOnly.peek() && { only: sortOnly.peek()! }),
    sorted: sortedIn(lang),
  };
  return sourcesWithWords(facts);
}

/** The words of a sort, with each one's sentence and places in the book, read in one pass. */
export async function itemsFor(book: Book, lang: string, words: readonly Candidate[]): Promise<SortItem[]> {
  const wanted = new Set(words.map((w) => w.word));
  const wordOf = (key: string) => (wanted.has(key) ? key : ([...wanted].find((w) => standsFor(key, w, lang)) ?? ''));
  // Two words of a sort can share a sentence: each keeps it (the second card had none).
  const { occurrences, sectionStarts } = await findOccurrences(book, lang, (key) => wordOf(key) !== '', undefined, wordOf);
  const place = readerPlace();
  const start = sectionStarts[place.sectionIndex] ?? 0;
  const readTo = start + place.fraction * ((sectionStarts[place.sectionIndex + 1] ?? 1) - start);
  return words.map((candidate) => {
    const mine = occurrences.filter((o) => o.word === candidate.word || standsFor(o.word, candidate.word, lang));
    const read = mine.filter((o) => o.at <= readTo);
    const lastRead = read.at(-1) ?? mine[0];
    // The card's counts come from the same places as its strip, so the line and the dots agree.
    const counted = mine.length > 0 ? { met: read.length, ahead: mine.length - read.length } : {};
    return { ...candidate, ...counted, sentence: lastRead?.sentence ?? null, places: mine.map((o) => o.at), readTo };
  });
}

// ─── Saving ──────────────────────────────────────────────────────────

/** What a word is now: its level, and whether it is a name or Not for me. */
export function beforeOf(lang: string, word: string): Before {
  return { level: vocabulary.level(lang, word), name: isName(lang, word, word), skip: isNotForMe(lang, word) };
}

// ─── Sorted by hand ──────────────────────────────────────────────────

const SORTED_KEY = 'hilight-sorted';
/** At most this many words per language are remembered as sorted by hand. */
const MAX_SORTED = 5000;

function sortedWords(): Record<string, string[]> {
  try {
    const value: unknown = JSON.parse(readStored(SORTED_KEY) ?? '{}');
    return value && typeof value === 'object' ? (value as Record<string, string[]>) : {};
  } catch {
    return {};
  }
}

/** The words a sort gave an outcome by hand, in this language. */
export function sortedIn(lang: string): ReadonlySet<string> {
  const words = sortedWords()[lang];
  return new Set(Array.isArray(words) ? words.filter((w) => typeof w === 'string') : []);
}

function noteSorted(lang: string, words: readonly string[], sorted: boolean): void {
  const all = sortedWords();
  const now = new Set(Array.isArray(all[lang]) ? all[lang] : []);
  for (const word of words) {
    now.delete(word);
    if (sorted) now.add(word);
  }
  all[lang] = [...now].slice(-MAX_SORTED);
  writeStored(SORTED_KEY, JSON.stringify(all));
}

/** Save where each word ends up. Levels go in one change, without an undo toast: the sort has its own Undo. */
export async function saveOutcomes(lang: string, outcomes: Record<string, Outcome>): Promise<void> {
  const entries = Object.entries(outcomes);
  const levels = entries.map(([word, outcome]) => ({ word, level: typeof outcome === 'object' ? outcome.level : UNKNOWN }));
  const named = entries.filter(([, o]) => o === 'name').map(([w]) => w);
  const skipped = entries.filter(([, o]) => o === 'skip').map(([w]) => w);
  for (const [word] of entries) if (!named.includes(word)) removeName(lang, word, word, { quiet: true });
  for (const word of named) addName(lang, word, word, { quiet: true });
  setNotForMe(lang, entries.map(([w]) => w).filter((w) => !skipped.includes(w)), false);
  setNotForMe(lang, skipped, true);
  noteSorted(lang, entries.map(([w]) => w), true);
  // Under the word's own key, as level() reads it: a form the tables know goes to its dictionary form (niños, niño).
  await vocabulary.set(lang, levels);
}

/** Put words back as they were before the sort. */
export async function restoreWords(lang: string, before: Record<string, Before>, words: readonly string[]): Promise<void> {
  const levels: { word: string; level: Level }[] = [];
  for (const word of words) {
    const was = before[word];
    if (!was) continue;
    if (was.name) addName(lang, word, word, { quiet: true });
    else removeName(lang, word, word, { quiet: true });
    setNotForMe(lang, [word], was.skip);
    levels.push({ word, level: was.level });
  }
  noteSorted(lang, words, false);
  if (levels.length > 0) await vocabulary.set(lang, levels);
}
