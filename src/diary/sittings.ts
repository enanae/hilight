/**
 * The reading diary's record (story RD1): one entry per sitting, kept on this
 * device. A sitting is one time the reader sat down with a book: it starts when
 * a book is opened, or when reading goes on after a break of SITTING_GAP_MS,
 * and ends with the last moment of reading before the book is closed or the
 * break. Nothing is set by the reader.
 *
 * Each sitting holds the book, when it began and ended, the chapter and the
 * line it began and ended at, and the words looked up or whose level changed
 * in it, with the level each had before the sitting first changed it and the
 * level it ended at, so that a sitting's marks can be undone.
 *
 * Stored as JSON under one localStorage key, newest sittings last, at most
 * MAX_SITTINGS, each with at most MAX_WORDS words. The sorting pile reads the
 * same record.
 */
import { readStored, writeStored } from '../storage';
import { isStoredLevel, type Level } from '../types';

export const DIARY_KEY = 'hilight-diary';
/** A break longer than this ends a sitting: reading after it is a new one. */
export const SITTING_GAP_MS = 30 * 60 * 1000;
/** A sitting shorter than this with no words is not kept: a book opened and closed again. */
export const MIN_SITTING_MS = 60 * 1000;
/** After a gap this long, opening the book shows where the reader was (Last time). */
export const LONG_GAP_MS = 14 * 24 * 60 * 60 * 1000;
export const MAX_SITTINGS = 500;
export const MAX_WORDS = 300;
const MAX_LINE_CHARS = 300;

/** A word met in a sitting: looked up, or its level changed (from the level it had before, to the one it ended at). */
export interface DiaryWord {
  word: string;
  looked?: true;
  from?: Level;
  to?: Level;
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
export function withLevel(sitting: Sitting, word: string, from: Level, to: Level): Sitting {
  const words = [...sitting.words];
  const at = words.findIndex((w) => w.word === word);
  const before = at >= 0 ? words[at]! : null;
  const start = before?.from ?? from;
  const next: DiaryWord = { word, ...(before?.looked && { looked: true as const }) };
  if (start !== to) Object.assign(next, { from: start, to });
  if (!next.looked && next.from === undefined) {
    if (at >= 0) words.splice(at, 1);
  } else if (at >= 0) words[at] = next;
  else if (words.length < MAX_WORDS) words.push(next);
  return { ...sitting, words };
}

/** The words whose level the sitting changed, and the level each goes back to. */
export function marksOf(sitting: Sitting): { word: string; from: Level; to: Level }[] {
  return sitting.words.flatMap((w) => (w.from !== undefined && w.to !== undefined ? [{ word: w.word, from: w.from, to: w.to }] : []));
}

/** The sitting after its marks were undone: each word keeps only its lookup. */
export function withoutMarks(sitting: Sitting, undone: ReadonlySet<string>): Sitting {
  const words = sitting.words.flatMap((w) => {
    if (!undone.has(w.word)) return [w];
    return w.looked ? [{ word: w.word, looked: true as const }] : [];
  });
  return { ...sitting, words };
}

/** Whether a sitting is worth keeping: it has words, or it lasted a minute. */
export function worthKeeping(sitting: Sitting): boolean {
  return sitting.words.length > 0 || sitting.end - sitting.start >= MIN_SITTING_MS;
}

/** The sittings of one language, newest first; with `book`, only that book's. */
export function sittingsOf(all: readonly Sitting[], language: string, book?: string): Sitting[] {
  return all.filter((s) => s.language === language && (book === undefined || s.book === book)).reverse();
}

/** The sittings (newest first) holding a word that starts with `query`, case and accents ignored. */
export function sittingsWith(all: readonly Sitting[], language: string, query: string): { sitting: Sitting; words: string[] }[] {
  const q = fold(query.trim());
  if (!q) return [];
  return sittingsOf(all, language).flatMap((sitting) => {
    const words = sitting.words.map((w) => w.word).filter((w) => fold(w).startsWith(q));
    return words.length > 0 ? [{ sitting, words }] : [];
  });
}

/** The first sitting the word was met in, and how many other days it was met on. */
export function firstMet(all: readonly Sitting[], language: string, word: string): { sitting: Sitting; otherDays: number } | null {
  const met = all.filter((s) => s.language === language && s.words.some((w) => w.word === word));
  if (met.length === 0) return null;
  const first = met.reduce((a, b) => (b.start < a.start ? b : a));
  const days = new Set(met.map((s) => dayOf(s.start)));
  days.delete(dayOf(first.start));
  return { sitting: first, otherDays: days.size };
}

/** The book's last sitting before now, when it ended more than LONG_GAP_MS ago. */
export function longAgo(all: readonly Sitting[], book: string, now: number): Sitting | null {
  const last = [...all].reverse().find((s) => s.book === book);
  return last && now - last.end >= LONG_GAP_MS ? last : null;
}

/** The local day of a time, as "2026-12-04". */
export function dayOf(at: number): string {
  const d = new Date(at);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const fold = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase();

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
  if (isLevel(w.from) && isLevel(w.to) && w.from !== w.to) Object.assign(word, { from: w.from, to: w.to });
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
  return sitting;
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

export function readSittings(): Sitting[] {
  try {
    return cleanSittings(JSON.parse(readStored(DIARY_KEY) ?? '[]'));
  } catch {
    return [];
  }
}

export function writeSittings(sittings: readonly Sitting[]): void {
  writeStored(DIARY_KEY, JSON.stringify(sittings.slice(-MAX_SITTINGS)));
}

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

/** "Thursday 3 December", with the year when it is not this year's. */
export function dayName(at: number, now = Date.now()): string {
  const d = new Date(at);
  const sameYear = d.getFullYear() === new Date(now).getFullYear();
  return d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', ...(!sameYear && { year: 'numeric' }) });
}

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
  const day = dayOf(at);
  if (day === dayOf(now)) return part === 'night' ? 'tonight' : `this ${part}`;
  if (day === dayOf(now - 24 * 60 * 60 * 1000)) return part === 'night' ? 'last night' : `yesterday ${part}`;
  return `on ${dayName(at, now)}, ${part === 'night' ? 'at night' : `in the ${part}`}`;
}
