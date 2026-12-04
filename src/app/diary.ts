/**
 * Keeps the reading diary (story RD1): notes each sitting with a book as it
 * happens, from what the app already does: a book open and read (scrolling,
 * a tap, a key), a definition opened (actions.ts calls noteDiaryLookup) and a
 * word's level changed (the vocabulary's change, with the levels before it).
 * The record's rules are in diary/sittings.ts.
 *
 * Also opens the diary book (DiaryBook.tsx), at its list or at one sitting, and
 * undoes the marks of a sitting.
 */
import { effect, signal } from '@preact/signals';
import type { Reader } from '../reader/reader';
import type { Book, Level } from '../types';
import { vocabulary } from '../vocab/vocabulary';
import {
  continues,
  longAgo,
  marksOf,
  readSittings,
  shortLine,
  withLevel,
  withLookup,
  withoutMarks,
  worthKeeping,
  writeSittings,
  type Sitting,
} from '../diary/sittings';
import { exampleAround } from './sentence';
import { bookKey, language, modal } from './state';

/** Every sitting kept, oldest first. */
export const sittings = signal<Sitting[]>(readSittings());
/** The sitting the diary book opens at; null for its list. */
export const diarySitting = signal<string | null>(null);
/** The book's last sitting, when the book is opened again after a long gap (story RD7, Last time); null once read on. */
export const lastTime = signal<Sitting | null>(null);
/** The sitting under way, while a book is open. */
export const currentSitting = signal<string | null>(null);

/** Reading notes the place at most this often. */
const NOTE_EVERY_MS = 5000;

let readerRef: Reader | null = null;
/** The reader closed the book: the next opening starts a new sitting, however short the break. */
let closedByReader = false;
/** While the diary undoes a sitting's marks, the changes it makes are not noted as new ones. */
let undoing = false;

export function bookIdOf(book: Pick<Book, 'title' | 'author'>): string {
  return bookKey(book) ?? book.title;
}

/** Open the diary book: at a sitting, or at its list. */
export function openDiary(sittingId: string | null = null): void {
  diarySitting.value = sittingId;
  modal.value = 'diary';
}

function save(all: Sitting[]): void {
  const kept = all.filter((s) => s.id === currentSitting.peek() || worthKeeping(s));
  sittings.value = kept;
  writeSittings(kept);
}

function replace(next: Sitting): void {
  save(sittings.peek().map((s) => (s.id === next.id ? next : s)));
}

/** How many words past a heading or a broken sentence the first line on screen is looked for. */
const LINE_SEARCH_WORDS = 40;

/** The first whole sentence of running text on screen: past a chapter's heading, say. */
function firstSentenceOnScreen(reader: Reader): string | null {
  let span = reader.firstWordOnScreen();
  for (let i = 0; span && i < LINE_SEARCH_WORDS; i++) {
    const sentence = exampleAround(span, language.peek());
    if (sentence) return sentence;
    span = reader.wordBeside(span, 1, true)?.span ?? null;
  }
  return null;
}

/** Where the reader is: the part, its name, and the sentence at the top of the screen. */
function here(reader: Reader): { section: number; chapter?: string; line?: string } {
  const line = shortLine(firstSentenceOnScreen(reader));
  const chapter = reader.partLabel.peek() ?? undefined;
  return { section: reader.sectionIndex.peek(), ...(chapter && { chapter }), ...(line && { line }) };
}

/** Note that the reader is reading now: the sitting under way goes on, or a new one starts. Returns it. */
export function noteReading(now = Date.now()): Sitting | null {
  const reader = readerRef;
  const book = reader?.book.peek();
  if (!reader || !book) return null;
  const id = bookIdOf(book);
  const all = sittings.peek();
  // After a reload the sitting under way is the last one kept, if the break since is short.
  const current = all.find((s) => s.id === currentSitting.peek()) ?? (currentSitting.peek() === null && !closedByReader ? all.at(-1) : undefined);
  const at = here(reader);
  if (current && continues(current, id, now)) {
    const next: Sitting = {
      ...current,
      end: now,
      endSection: at.section,
      ...(at.chapter && { endChapter: at.chapter }),
      ...(at.line && { lastLine: at.line }),
      ...(!current.firstLine && at.line && { firstLine: at.line }),
      ...(!current.startChapter && at.chapter && { startChapter: at.chapter }),
    };
    currentSitting.value = next.id;
    replace(next);
    return next;
  }
  const sitting: Sitting = {
    id: `${now.toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    language: language.peek(),
    book: id,
    title: book.title,
    start: now,
    end: now,
    startSection: at.section,
    endSection: at.section,
    ...(at.chapter && { startChapter: at.chapter, endChapter: at.chapter }),
    ...(at.line && { firstLine: at.line, lastLine: at.line }),
    words: [],
  };
  currentSitting.value = sitting.id;
  closedByReader = false;
  save([...all, sitting]);
  return sitting;
}

let lastNoted = 0;
let pending: ReturnType<typeof setTimeout> | undefined;

/** Reading noted at most every NOTE_EVERY_MS: the first sign at once, the last one a little later. */
function onActivity(): void {
  if (!readerRef?.book.peek()) return;
  const now = Date.now();
  if (now - lastNoted >= NOTE_EVERY_MS) {
    lastNoted = now;
    noteReading(now);
    return;
  }
  clearTimeout(pending);
  pending = setTimeout(() => {
    lastNoted = Date.now();
    noteReading(lastNoted);
  }, NOTE_EVERY_MS);
}

/** A definition opened: the word goes on the sitting under way. */
export function noteDiaryLookup(lang: string, word: string): void {
  const sitting = noteReading();
  if (!sitting || sitting.language !== lang) return;
  replace(withLookup(sitting, vocabulary.levelWord(lang, word)));
}

/** Levels changed while a book is open: each word's change goes on the sitting under way. */
function noteLevels(lang: string, entries: { word: string; level: Level }[], before: { word: string; level: Level }[]): void {
  if (undoing || !readerRef?.book.peek()) return;
  let sitting = noteReading();
  if (!sitting || sitting.language !== lang) return;
  const was = new Map(before.map((b) => [b.word, b.level]));
  for (const { word, level } of entries) {
    // A form that lost its own level to its dictionary form is not a change of its own.
    if (vocabulary.levelWord(lang, word) !== word) continue;
    sitting = withLevel(sitting, word, was.get(word) ?? 0, level);
  }
  replace(sitting);
}

/**
 * Undo the marks of a sitting: each word goes back to the level it had before the sitting, unless it was changed
 * since. Returns how many went back.
 */
export async function undoSittingMarks(id: string): Promise<number> {
  const sitting = sittings.peek().find((s) => s.id === id);
  if (!sitting) return 0;
  const back = marksOf(sitting).filter((m) => vocabulary.level(sitting.language, m.word) === m.to);
  undoing = true;
  try {
    if (back.length > 0) await vocabulary.set(sitting.language, back.map((m) => ({ word: m.word, level: m.from })), { exact: true });
  } finally {
    undoing = false;
  }
  const latest = sittings.peek().find((s) => s.id === id);
  if (latest) replace(withoutMarks(latest, new Set(marksOf(sitting).map((m) => m.word))));
  return back.length;
}

/** Forget every sitting. */
export function clearDiary(): void {
  currentSitting.value = null;
  sittings.value = [];
  writeSittings([]);
}

/** Start keeping the diary for the reader's books. Returns a function that stops. */
export function startDiary(reader: Reader): () => void {
  readerRef = reader;
  const stopBook = effect(() => {
    const book = reader.book.value;
    // A closed book ends its sitting; an opened one starts or goes on with one once it is shown.
    if (!book) {
      if (currentSitting.peek() !== null) closedByReader = true;
      currentSitting.value = null;
      lastTime.value = null;
      return;
    }
    lastTime.value = longAgo(sittings.peek(), bookIdOf(book), Date.now());
    const timer = setTimeout(() => noteReading(), 1500);
    return () => clearTimeout(timer);
  });
  const stopVocab = vocabulary.subscribe((change) => {
    if (change.before) noteLevels(change.language, change.entries, change.before);
  });
  const events = ['scroll', 'pointerdown', 'keydown'] as const;
  for (const name of events) window.addEventListener(name, onActivity, { capture: true, passive: true });
  return () => {
    stopBook();
    stopVocab();
    for (const name of events) window.removeEventListener(name, onActivity, { capture: true });
    readerRef = null;
  };
}
