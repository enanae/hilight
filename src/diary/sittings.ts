/**
 * The reading diary's record: one entry per sitting, kept on this device. A sitting is one time the reader sat down
 * with a book: it starts when a book is opened, or when reading goes on after a break of SITTING_GAP_MS, and ends with
 * the last moment of reading before the book is closed or the break. Nothing is set by the reader.
 *
 * Each sitting holds the book, when it began and ended, the chapter and the
 * line it began and ended at, and the words looked up or whose level changed
 * in it, with the level each had before the sitting first changed it and the
 * level it ended at, so that a sitting's marks can be undone.
 *
 * For the sorting pile, a sitting also holds the words passed on screen while they had no level, with how many times
 * each was met, the phrases made, and a note for each "Mark the rest known" with the words it marked, so that they can
 * be looked over later. How many times a word was met and looked up across sittings is worked out from these (metIn).
 *
 * Stored in IndexedDB (db.ts), one row per sitting, and held in memory so that reads are synchronous. Older versions
 * kept them as JSON under one localStorage key, which is moved there once (loadSittings). At most MAX_SITTINGS, each
 * with at most MAX_WORDS words, MAX_PASSED passed words, MAX_PHRASES phrases and MAX_BULK notes of at most
 * BULK_NOTE_WORDS words each. A bulk mark of more words is kept as several notes, so that every word of it can be
 * sorted again. The words a bulk mark changed are kept in its notes only, not among the sitting's words, so that a big
 * Mark the rest known does not fill MAX_WORDS.
 */
import { dayName, dayOf, daysBefore } from '../days';
import { searchFold } from '../text/word-key';
import { TIME_AWAY_MS } from '../time-away';
import { onRetrySaving, readStored, removeStored, saveFailed, storedOnce } from '../storage';
import { betweenTabs, type StoredRows } from '../other-tabs';
import { getSittings, writeSittingRows } from './db';
import { isStoredLevel, UNKNOWN, type Level } from '../types';

export const DIARY_KEY = 'hilight-diary';
/** A break longer than this ends a sitting: reading after it is a new one. */
export const SITTING_GAP_MS = 30 * 60 * 1000;
/** A sitting shorter than this with no words is not kept: a book opened and closed again. */
export const MIN_SITTING_MS = 60 * 1000;
/** After a gap this long, opening the book shows where the reader was (Last time). */
export const LONG_GAP_MS = TIME_AWAY_MS;
export const MAX_SITTINGS = 500;
export const MAX_WORDS = 300;
export const MAX_PASSED = 400;
export const MAX_PHRASES = 100;
export const MAX_BULK = 20;
/** A stored sitting with more chapters than this was not written by HiLight. */
const MAX_CHAPTERS = 500;
/** The words one bulk note keeps: a bulk mark of more is kept as several notes (withBulk). */
export const BULK_NOTE_WORDS = 400;
/** How many of a sitting's words a list names before "and N more" (History, the chapter end, Last time). */
export const LISTED_WORDS = 12;
const MAX_LINE_CHARS = 300;

/** A word met in a sitting: looked up, or its level changed (from the level it had before, to the one it ended at). */
export interface DiaryWord {
  word: string;
  looked?: true;
  from?: Level;
  /** When `from` was set, when known: undoing the sitting's marks puts that date back too. */
  fromAt?: number;
  to?: Level;
}

/** A word passed on screen while it had no level, and how many times it was met in the sitting. */
export interface PassedWord {
  word: string;
  n: number;
}

/** One "Mark the rest known" in a sitting: when, in which chapter, the level given and the words it changed. */
export interface BulkMark {
  at: number;
  chapter?: string;
  level: Level;
  words: string[];
}

/** A chapter by its name in the contents and the section it begins in: two parts of a book can each have a chapter I. */
export interface ChapterPlace {
  chapter: string;
  section: number;
}

/** What was read of one chapter in a sitting, counted as the sitting's own `read`, `lookUps` and `walked`. */
export interface ChapterCount extends ChapterPlace {
  read: number;
  lookUps: number;
  walked: number;
}

export interface Sitting {
  id: string;
  language: string;
  /** The book's key (bookKey in state.ts), or its title. */
  book: string;
  title: string;
  start: number;
  end: number;
  /** The chapter it began and ended in, as the footline names it. */
  startChapter?: string;
  endChapter?: string;
  startSection: number;
  endSection: number;
  /** The sentence at the top of the screen when it began, and when it ended. */
  firstLine?: string;
  lastLine?: string;
  words: DiaryWord[];
  /** Words met without a level, most recently met last. */
  passed?: PassedWord[];
  /** The ids of the phrases made in the sitting. */
  phrases?: string[];
  /** The notes of the bulk marks made in the sitting. */
  bulk?: BulkMark[];
  /**
   * Running words that came on screen while reading on, each place in the text once per sitting; a screen reached by a
   * jump is not counted. Sittings kept before this was noted have none.
   */
  read?: number;
  /**
   * Words the reader opened themselves in the sitting, by a tap, a hold or a click, each word once (the look-up rate,
   * look-ups.ts). Not the words the panel went on to by itself, by Next or Previous or after a mark: those are `walked`.
   * Kept on sittings begun from 10 Dec 2026 on; the look-up rate leaves out sittings without it, as before then a
   * word reached by Next counted as looked up and one reached after a mark did not.
   */
  lookUps?: number;
  /** Words the panel went on to by itself in the sitting (Next, Previous, or after a mark), each word once. */
  walked?: number;
  /** The three counts for each chapter read. Kept from 28 Dec 2026 on (chaptersOf). */
  chapters?: ChapterCount[];
}

// ─── Pure rules ──────────────────────────────────────────────────────

/** Whether reading at `now` in `book` goes on the sitting `last`, or starts a new one. */
export function continues(last: Sitting | null | undefined, book: string, now: number): boolean {
  return !!last && last.book === book && now - last.end <= SITTING_GAP_MS && now >= last.start;
}

/** The time of day a sitting is named by: Morning, Afternoon, Evening or Night. */
export function timeOfDay(at: number): 'Morning' | 'Afternoon' | 'Evening' | 'Night' {
  const hour = new Date(at).getHours();
  if (hour >= 5 && hour < 12) return 'Morning';
  if (hour >= 12 && hour < 17) return 'Afternoon';
  if (hour >= 17 && hour < 23) return 'Evening';
  return 'Night';
}

/** The sitting with a lookup of `word` noted. */
export function withLookup(sitting: Sitting, word: string): Sitting {
  const words = [...sitting.words];
  const at = words.findIndex((w) => w.word === word);
  if (at >= 0) words[at] = { ...words[at]!, looked: true };
  else if (words.length < MAX_WORDS) words.push({ word, looked: true });
  return { ...sitting, words };
}

/**
 * The sitting with a change of `word`'s level noted: the first change keeps its `from`, the last its `to`. A word
 * changed back to where it was and never looked up leaves the sitting.
 */
export function withLevel(sitting: Sitting, word: string, from: Level, to: Level, fromAt?: number): Sitting {
  const words = [...sitting.words];
  const at = words.findIndex((w) => w.word === word);
  const before = at >= 0 ? words[at]! : null;
  const first = before?.from === undefined;
  const start = first ? from : before.from!;
  const startAt = first ? fromAt : before.fromAt;
  const next: DiaryWord = { word, ...(before?.looked && { looked: true as const }) };
  if (start !== to) Object.assign(next, { from: start, ...(startAt !== undefined && { fromAt: startAt }), to });
  if (!next.looked && next.from === undefined) {
    if (at >= 0) words.splice(at, 1);
  } else if (at >= 0) words[at] = next;
  else if (words.length < MAX_WORDS) words.push(next);
  return { ...sitting, words };
}

/**
 * The words a sitting gave a level, each once under the word whose level it shows (`keyOf`): those marked one by one,
 * in the order marked, and those marked all at once by a bulk mark (its notes) and not also one by one. The one count
 * of a sitting's marks: History's entry, its Undo question and what Undo did, and the chapter end's "3 words marked
 * this evening" all read it. A sitting kept before bulk marks were left out of its words has them among its words too:
 * they count once.
 */
export function sittingMarks(sitting: Sitting, keyOf: (word: string) => string = (word) => word): { oneByOne: string[]; allAtOnce: string[] } {
  const oneByOne = [...new Set(marksOf(sitting).map(({ word }) => keyOf(word)))];
  const byHand = new Set(oneByOne);
  const allAtOnce = [...new Set((sitting.bulk ?? []).flatMap((mark) => mark.words.map(keyOf)))].filter((key) => !byHand.has(key));
  return { oneByOne, allAtOnce };
}

/**
 * The sitting with the level changes a bulk mark (or its undo) made taken off its words: the mark's words went from
 * `from` to `to` all at once and are kept in its notes. A word also looked up keeps its look-up.
 */
export function withoutBulkLevels(sitting: Sitting, words: readonly string[], from: Level, to: Level): Sitting {
  const marked = new Set(words);
  const kept = sitting.words.flatMap((w): DiaryWord[] => {
    if (!marked.has(w.word) || (w.from ?? UNKNOWN) !== from || w.to !== to) return [w];
    return w.looked ? [{ word: w.word, looked: true }] : [];
  });
  return kept.length === sitting.words.length && kept.every((w, i) => w === sitting.words[i]) ? sitting : { ...sitting, words: kept };
}

/** The words whose level the sitting changed one by one, and the level each goes back to. */
export function marksOf(sitting: Sitting): { word: string; from: Level; fromAt?: number; to: Level }[] {
  return sitting.words.flatMap((w) =>
    w.from !== undefined && w.to !== undefined ? [{ word: w.word, from: w.from, ...(w.fromAt !== undefined && { fromAt: w.fromAt }), to: w.to }] : [],
  );
}

/** The sitting after its marks were undone: each word keeps only its lookup, and its bulk marks' notes go. */
export function withoutMarks(sitting: Sitting, undone: ReadonlySet<string>): Sitting {
  const words = sitting.words.flatMap((w) => {
    if (!undone.has(w.word)) return [w];
    return w.looked ? [{ word: w.word, looked: true as const }] : [];
  });
  const { bulk: _undone, ...rest } = sitting;
  return { ...rest, words };
}

/** The sitting with each of `words` met once more without a level. Words beyond MAX_PASSED are not noted. */
export function withPassed(sitting: Sitting, words: readonly string[]): Sitting {
  if (words.length === 0) return sitting;
  const passed = [...(sitting.passed ?? [])];
  const index = new Map(passed.map((p, i) => [p.word, i]));
  for (const word of words) {
    const at = index.get(word);
    if (at !== undefined) passed[at] = { word, n: passed[at]!.n + 1 };
    else if (passed.length < MAX_PASSED) {
      index.set(word, passed.length);
      passed.push({ word, n: 1 });
    }
  }
  return { ...sitting, passed };
}

/** The sitting with a phrase noted as made in it, or, with `made` false, as forgotten again. */
export function withPhrase(sitting: Sitting, id: string, made = true): Sitting {
  // One changed later keeps its place in the order.
  if (made && sitting.phrases?.includes(id)) return sitting;
  const phrases = (sitting.phrases ?? []).filter((p) => p !== id);
  if (made && phrases.length < MAX_PHRASES) phrases.push(id);
  return { ...sitting, phrases };
}

/**
 * The sitting with a bulk mark noted: every word of it, in notes of at most BULK_NOTE_WORDS words that share its time
 * (so Sort offers all of them, and the number the chapter end says is the number Sort has); the oldest note goes
 * beyond MAX_BULK.
 */
export function withBulk(sitting: Sitting, mark: BulkMark): Sitting {
  if (mark.words.length === 0) return sitting;
  const notes: BulkMark[] = [];
  for (let at = 0; at < mark.words.length; at += BULK_NOTE_WORDS) notes.push({ ...mark, words: mark.words.slice(at, at + BULK_NOTE_WORDS) });
  return { ...sitting, bulk: [...(sitting.bulk ?? []), ...notes].slice(-MAX_BULK) };
}

/**
 * The sitting with a bulk mark's notes taken back (its Undo was pressed): the newest mark (its notes share a time)
 * with the same words.
 */
export function withoutBulk(sitting: Sitting, words: readonly string[]): Sitting {
  const bulk = sitting.bulk ?? [];
  const key = [...words].sort().join('\n');
  const times = [...new Set(bulk.map((mark) => mark.at))].reverse();
  const wordsAt = (at: number) => bulk.filter((mark) => mark.at === at).flatMap((mark) => mark.words);
  const at = times.find((time) => [...wordsAt(time)].sort().join('\n') === key);
  return at === undefined ? sitting : { ...sitting, bulk: bulk.filter((mark) => mark.at !== at) };
}

export const chapterKey = ({ chapter, section }: ChapterPlace): string => `${section}\n${chapter}`;

/** The chapters with `count` added to one of them. */
function withCount(chapters: readonly ChapterCount[], place: ChapterPlace, count: 'read' | 'lookUps' | 'walked', more: number): ChapterCount[] {
  const key = chapterKey(place);
  const before = chapters.find((one) => chapterKey(one) === key) ?? { ...place, read: 0, lookUps: 0, walked: 0 };
  return [...chapters.filter((one) => one !== before && chapterKey(one) !== key), { ...before, [count]: before[count] + more }];
}

/** The sitting with `more` added to one of its counts, and to that of the chapter it happened in when that is known. */
function counting(sitting: Sitting, count: 'read' | 'lookUps' | 'walked', more: number, place: ChapterPlace | null): Sitting {
  const next = { ...sitting, [count]: (sitting[count] ?? 0) + more };
  // Not in a sitting begun before its chapters were counted: half a chapter's count would be wrong.
  return place && sitting.chapters ? { ...next, chapters: withCount(sitting.chapters, place, count, more) } : next;
}

/** The sitting with `count` more running words read. */
export function withRead(sitting: Sitting, count: number, place: ChapterPlace | null = null): Sitting {
  return count > 0 ? counting(sitting, 'read', count, place) : sitting;
}

/**
 * The sitting with one more word opened by the reader (`by: 'reader'`) or reached by the panel going on by itself
 * (`by: 'panel'`). A sitting begun before these were kept is left as it is: half a sitting's count would be wrong.
 */
export function withOpened(sitting: Sitting, by: 'reader' | 'panel', place: ChapterPlace | null = null): Sitting {
  const count = by === 'reader' ? 'lookUps' : 'walked';
  return sitting[count] === undefined ? sitting : counting(sitting, count, 1, place);
}

/** What a sitting read of each chapter. One kept before its chapters were counted tells it only when it stayed in one. */
export function chaptersOf(sitting: Sitting): ChapterCount[] {
  const { chapters, startChapter, endChapter, startSection, endSection, read, lookUps, walked } = sitting;
  if (chapters) return chapters;
  const stayed = startChapter !== undefined && startChapter === endChapter && startSection === endSection;
  if (!stayed || read === undefined || lookUps === undefined || walked === undefined) return [];
  return [{ chapter: startChapter, section: startSection, read, lookUps, walked }];
}

/** Whether a sitting is worth keeping: it has words, or it lasted a minute. */
export function worthKeeping(sitting: Sitting): boolean {
  return sitting.words.length > 0 || (sitting.passed?.length ?? 0) > 0 || (sitting.bulk?.length ?? 0) > 0 || sitting.end - sitting.start >= MIN_SITTING_MS;
}

/** What the record knows of one word: how many times it was met without a level, and in how many sittings it was looked up. */
export interface WordRecord {
  met: number;
  looked: number;
}

/** Each word's record across the sittings of a language (with `book`, of that book only). */
export function metIn(all: readonly Sitting[], language: string, book?: string): Map<string, WordRecord> {
  const words = new Map<string, WordRecord>();
  const get = (word: string) => words.get(word) ?? words.set(word, { met: 0, looked: 0 }).get(word)!;
  for (const s of all) {
    if (s.language !== language || (book !== undefined && s.book !== book)) continue;
    for (const p of s.passed ?? []) get(p.word).met += p.n;
    for (const w of s.words) if (w.looked) get(w.word).looked += 1;
  }
  return words;
}

/** The bulk marks of a language (with `book`, of that book only), newest first, each with its sitting. */
export function bulkMarksOf(all: readonly Sitting[], language: string, book?: string): { sitting: Sitting; mark: BulkMark }[] {
  return sittingsOf(all, language, book).flatMap((sitting) => [...(sitting.bulk ?? [])].reverse().map((mark) => ({ sitting, mark })));
}

/** The sittings of one language, newest first; with `book`, only that book's. */
export function sittingsOf(all: readonly Sitting[], language: string, book?: string): Sitting[] {
  return all.filter((s) => s.language === language && (book === undefined || s.book === book)).reverse();
}

/** The sittings (newest first) holding a word that starts with `query`, case and accents ignored. */
export function sittingsWith(all: readonly Sitting[], language: string, query: string): { sitting: Sitting; words: string[] }[] {
  const q = searchFold(query, language);
  if (!q) return [];
  return sittingsOf(all, language).flatMap((sitting) => {
    const words = sitting.words.map((w) => w.word).filter((w) => searchFold(w, language).startsWith(q));
    return words.length > 0 ? [{ sitting, words }] : [];
  });
}

/** The book's last sitting before now, when it ended more than LONG_GAP_MS ago. */
export function longAgo(all: readonly Sitting[], book: string, now: number): Sitting | null {
  const last = [...all].reverse().find((s) => s.book === book);
  return last && now - last.end >= LONG_GAP_MS ? last : null;
}

/** A line kept short enough to store. */
export const shortLine = (line: string | null | undefined): string | undefined => (line ? line.slice(0, MAX_LINE_CHARS) : undefined);

// ─── Storage ─────────────────────────────────────────────────────────

function isLevel(value: unknown): value is Level {
  return value === 0 || isStoredLevel(value);
}

function cleanWord(value: unknown): DiaryWord | undefined {
  const w = value as Record<string, unknown> | null;
  if (typeof w !== 'object' || w === null || typeof w.word !== 'string' || w.word === '') return undefined;
  const word: DiaryWord = { word: w.word };
  if (w.looked === true) word.looked = true;
  if (isLevel(w.from) && isLevel(w.to) && w.from !== w.to) {
    const fromAt = Number.isSafeInteger(w.fromAt) && (w.fromAt as number) > 0 ? (w.fromAt as number) : undefined;
    Object.assign(word, { from: w.from, ...(fromAt !== undefined && { fromAt }), to: w.to });
  }
  return word.looked || word.from !== undefined ? word : undefined;
}

/** A stored or restored sitting if it is well formed, else undefined. */
export function cleanSitting(value: unknown): Sitting | undefined {
  const s = value as Record<string, unknown> | null;
  if (typeof s !== 'object' || s === null) return undefined;
  const { id, language, book, title, start, end, startSection, endSection } = s;
  if (typeof id !== 'string' || typeof language !== 'string' || typeof book !== 'string' || typeof title !== 'string') return undefined;
  if (!Number.isFinite(start) || !Number.isFinite(end) || !Number.isInteger(startSection) || !Number.isInteger(endSection)) return undefined;
  const text = (v: unknown) => (typeof v === 'string' && v !== '' ? v.slice(0, MAX_LINE_CHARS) : undefined);
  const words = Array.isArray(s.words) ? s.words.map(cleanWord).filter((w): w is DiaryWord => w !== undefined).slice(0, MAX_WORDS) : [];
  const sitting: Sitting = { id, language, book, title, start: start as number, end: end as number, startSection: startSection as number, endSection: endSection as number, words };
  for (const key of ['startChapter', 'endChapter', 'firstLine', 'lastLine'] as const) {
    const t = text(s[key]);
    if (t) sitting[key] = t;
  }
  const passed = cleanList(s.passed, cleanPassed, MAX_PASSED);
  if (passed.length > 0) sitting.passed = passed;
  const phrases = cleanList(s.phrases, (p) => (typeof p === 'string' && p !== '' ? p : undefined), MAX_PHRASES);
  if (phrases.length > 0) sitting.phrases = phrases;
  const bulk = cleanList(s.bulk, cleanBulk, MAX_BULK);
  if (bulk.length > 0) sitting.bulk = bulk;
  for (const key of ['read', 'lookUps', 'walked'] as const) if (isCount(s[key])) sitting[key] = s[key];
  if (Array.isArray(s.chapters)) sitting.chapters = cleanList(s.chapters, cleanChapter, MAX_CHAPTERS);
  return sitting;
}

function cleanList<T>(value: unknown, clean: (item: unknown) => T | undefined, max: number): T[] {
  return Array.isArray(value) ? value.map(clean).filter((x): x is T => x !== undefined).slice(0, max) : [];
}

const isCount = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 0;

function cleanChapter(value: unknown): ChapterCount | undefined {
  const c = value as Record<string, unknown> | null;
  if (typeof c !== 'object' || c === null || typeof c.chapter !== 'string' || c.chapter === '') return undefined;
  const { section, read, lookUps, walked } = c;
  if (!isCount(section) || !isCount(read) || !isCount(lookUps) || !isCount(walked)) return undefined;
  return { chapter: c.chapter.slice(0, MAX_LINE_CHARS), section, read, lookUps, walked };
}

function cleanPassed(value: unknown): PassedWord | undefined {
  const p = value as Record<string, unknown> | null;
  if (typeof p !== 'object' || p === null || typeof p.word !== 'string' || p.word === '') return undefined;
  return Number.isInteger(p.n) && (p.n as number) > 0 ? { word: p.word, n: p.n as number } : undefined;
}

function cleanBulk(value: unknown): BulkMark | undefined {
  const b = value as Record<string, unknown> | null;
  if (typeof b !== 'object' || b === null || !Number.isFinite(b.at) || !isLevel(b.level)) return undefined;
  const words = cleanList(b.words, (w) => (typeof w === 'string' && w !== '' ? w : undefined), BULK_NOTE_WORDS);
  if (words.length === 0) return undefined;
  const chapter = typeof b.chapter === 'string' && b.chapter !== '' ? b.chapter.slice(0, MAX_LINE_CHARS) : undefined;
  return { at: b.at as number, level: b.level, words, ...(chapter && { chapter }) };
}

/** Every well-formed sitting in a value, oldest first, the newest MAX_SITTINGS. */
export function cleanSittings(value: unknown): Sitting[] {
  if (!Array.isArray(value)) return [];
  return value
    .map(cleanSitting)
    .filter((s): s is Sitting => s !== undefined)
    .sort((a, b) => a.start - b.start)
    .slice(-MAX_SITTINGS);
}

/** The sittings held in memory: the stored ones once loadSittings has read them, with every change since. */
let held: Sitting[] | null = null;
/** The sittings as last written to the database, by id: a write puts only those that changed (each change makes a new object). */
let written = new Map<string, Sitting>();
let loading: Promise<Sitting[]> | null = null;
let loaded = false;
const hearers = new Set<(all: Sitting[]) => void>();

/** The localStorage copy put there by an older version, or null. */
function legacySittings(): Sitting[] | null {
  const raw = readStored(DIARY_KEY);
  if (raw === null) return null;
  try {
    return cleanSittings(JSON.parse(raw));
  } catch {
    return [];
  }
}

/** Every sitting kept, oldest first: what is held in memory, or, before the diary is loaded, the old localStorage copy. */
export function readSittings(): Sitting[] {
  return held ?? legacySittings() ?? [];
}

/**
 * Read the diary from the database, once: with the old localStorage copy moved in (its sittings win, as it was written
 * last by whatever wrote it) and with the changes made before the read on top. The localStorage copy is removed once
 * the database holds it.
 */
export function loadSittings(): Promise<Sitting[]> {
  loading ??= (async () => {
    const legacy = legacySittings();
    let stored: Sitting[] = [];
    try {
      stored = cleanSittings(await getSittings());
      written = new Map(stored.map((s) => [s.id, s]));
    } catch {
      // No database: the diary goes on in memory, and its writes say they failed.
    }
    // What was written while the database was read (held from the start's localStorage copy, or a sitting begun since).
    const before = held;
    const byId = new Map(stored.map((s) => [s.id, s]));
    for (const s of legacy ?? []) byId.set(s.id, s);
    for (const s of before ?? []) byId.set(s.id, s);
    held = [...byId.values()].sort((a, b) => a.start - b.start).slice(-MAX_SITTINGS);
    loaded = true;
    if (await writeHeld()) {
      if (legacy !== null) removeStored(DIARY_KEY);
    }
    return held;
  })();
  return loading;
}

/** Each tab holds the whole diary and writes the sittings read in it: the others take those over (see other-tabs.ts). */
const tellOtherTabs = betweenTabs('hilight-diary', ({ rows }) => void loadSittings().then((all) => takeOver(all, rows)));

function takeOver(all: readonly Sitting[], rows: StoredRows['rows']): void {
  const byId = new Map((held ?? all).map((s) => [s.id, s]));
  for (const [id, row] of rows) {
    // Changed here and not written yet: this tab's own change is written over the other's.
    if (byId.get(id) !== written.get(id)) continue;
    const sitting = cleanSitting(row);
    if (sitting?.id === id) {
      byId.set(id, sitting);
      written.set(id, sitting);
    } else if (row === null) {
      byId.delete(id);
      written.delete(id);
    }
  }
  held = [...byId.values()].sort((a, b) => a.start - b.start);
  for (const hear of hearers) hear(held);
}

/** Hear when another tab has changed the diary, with every sitting there is then. */
export function onSittingsElsewhere(hear: (all: Sitting[]) => void): void {
  hearers.add(hear);
}

/** Keep the sittings (in memory at once, in the database after); a write that fails is said and tried again (storage.ts). */
export function writeSittings(sittings: readonly Sitting[]): void {
  held = sittings.slice(-MAX_SITTINGS);
  // Before the diary is read, its changes wait and are written with what is stored (loadSittings).
  if (!loaded) {
    void loadSittings();
    return;
  }
  void writeHeld();
}

let writing: Promise<boolean> = Promise.resolve(true);

/** Write what changed since the last write, one write at a time; true once the database holds what is in memory. */
function writeHeld(): Promise<boolean> {
  writing = writing.then(async () => {
    const now = held ?? [];
    const ids = new Set(now.map((s) => s.id));
    const put = now.filter((s) => written.get(s.id) !== s);
    const removed = [...written.keys()].filter((id) => !ids.has(id));
    if (put.length === 0 && removed.length === 0) return true;
    try {
      await writeSittingRows(put, removed);
    } catch (error) {
      saveFailed('diary', error);
      return false;
    }
    for (const s of put) written.set(s.id, s);
    for (const id of removed) written.delete(id);
    storedOnce();
    tellOtherTabs({ language: '', rows: [...put.map((s): [string, Sitting] => [s.id, s]), ...removed.map((id): [string, null] => [id, null])] });
    return true;
  });
  return writing;
}

/** Resolves once every change made so far is in the database, or was refused. */
export async function sittingsStored(): Promise<void> {
  await loadSittings();
  await writing;
}

onRetrySaving(() => (loaded ? writeHeld() : Promise.resolve(true)));

/** A restored list merged into the stored one, sitting by sitting: the one that ended later wins. */
export function mergeSittings(stored: readonly Sitting[], restored: readonly Sitting[]): Sitting[] {
  const byId = new Map(stored.map((s) => [s.id, s]));
  for (const s of restored) {
    const here = byId.get(s.id);
    if (!here || s.end > here.end) byId.set(s.id, s);
  }
  return [...byId.values()].sort((a, b) => a.start - b.start).slice(-MAX_SITTINGS);
}

// ─── How a sitting is named ──────────────────────────────────────────

/** "08:10". */
export function clockTime(at: number): string {
  return new Date(at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

/** Where in the book a sitting went: "chapter II", or "chapter I to chapter II". */
export function placeOf(sitting: Pick<Sitting, 'startChapter' | 'endChapter'>): string {
  const { startChapter: a, endChapter: b } = sitting;
  if (a && b && a !== b) return `${a} to ${b}`;
  return a ?? b ?? '';
}

/** "this morning", "yesterday evening", "on Thursday 3 December, in the morning". */
export function whenSaid(at: number, now = Date.now()): string {
  const part = timeOfDay(at).toLowerCase();
  const days = daysBefore(at, now);
  if (days === 0) return part === 'night' ? 'tonight' : `this ${part}`;
  if (days === 1) return part === 'night' ? 'last night' : `yesterday ${part}`;
  return `on ${dayName(at, now)}, ${part === 'night' ? 'at night' : `in the ${part}`}`;
}

// ─── Dates for the Vocabulary tab ────────────────────────

/**
 * When each word's level was last changed, as far as the diary knows: the end of the newest sitting that changed it,
 * or the time of a "Mark the rest known" that did. For words saved before the vocabulary kept a date of its own.
 */
export function lastChangeDates(all: readonly Sitting[], language: string): Map<string, number> {
  const dates = new Map<string, number>();
  const note = (word: string, at: number) => {
    if ((dates.get(word) ?? 0) < at) dates.set(word, at);
  };
  for (const sitting of all) {
    if (sitting.language !== language) continue;
    for (const word of sitting.words) if (word.to !== undefined) note(word.word, sitting.end);
    for (const mark of sitting.bulk ?? []) for (const word of mark.words) note(word, mark.at);
  }
  return dates;
}

/** The words each bulk mark of a language gave a level, by the day it was made (the stack in Vocabulary's days). */
export function bulkWordsByDay(all: readonly Sitting[], language: string): Map<string, Set<string>> {
  const days = new Map<string, Set<string>>();
  for (const sitting of all) {
    if (sitting.language !== language) continue;
    for (const mark of sitting.bulk ?? []) {
      const day = dayOf(mark.at);
      const words = days.get(day) ?? new Set<string>();
      for (const word of mark.words) words.add(word);
      days.set(day, words);
    }
  }
  return days;
}

/** Where in a book the reader read on one day: the first and last section of its sittings, and where the last one ended. */
export interface DayReading {
  from: number;
  to: number;
  last: number;
}

export function dayReading(all: readonly Sitting[], book: string, day: string): DayReading | null {
  let found: DayReading | null = null;
  let lastEnd = -Infinity;
  for (const sitting of all) {
    if (sitting.book !== book || (dayOf(sitting.start) !== day && dayOf(sitting.end) !== day)) continue;
    const from = Math.min(sitting.startSection, sitting.endSection);
    const to = Math.max(sitting.startSection, sitting.endSection);
    found = found ? { from: Math.min(found.from, from), to: Math.max(found.to, to), last: found.last } : { from, to, last: sitting.endSection };
    if (sitting.end > lastEnd) {
      lastEnd = sitting.end;
      found.last = sitting.endSection;
    }
  }
  return found;
}
