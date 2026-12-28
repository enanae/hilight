/**
 * Keeps the reading diary (story RD1): notes each sitting with a book as it
 * happens, from what the app already does: a book open and read (scrolling,
 * a tap, a key), a definition opened (actions.ts calls noteDiaryLookup) and a
 * word's level changed (the vocabulary's change, with the levels before it).
 * For the sorting pile (story SP1) it also notes the words on screen that had
 * no level (each place in the text once per sitting), the phrases made, and
 * each "Mark the rest known" with its words (actions.ts calls noteBulkMark).
 * The record's rules are in diary/sittings.ts.
 *
 * Also opens the diary book (DiaryBook.tsx), at its list or at one sitting, and
 * undoes the marks of a sitting.
 */
import { isTextField } from './page-scroll';
import { effect, signal } from '@preact/signals';
import type { Reader } from '../reader/reader';
import { chapterEndOnScreen } from '../dictionary/fetch-ahead-page';
import { isVocabularySpan } from '../reader/highlighter';
import { afterFrame } from '../browser-turns';
import { phrasesVersion, phraseStore, type SavedPhrase } from '../phrases/store';
import { UNKNOWN, type Book, type Level } from '../types';
import { levelForms } from '../vocab/level-forms';
import { putBack, vocabulary } from '../vocab/vocabulary';
import {
  chapterKey,
  continues,
  longAgo,
  marksOf,
  loadSittings,
  onSittingsElsewhere,
  readSittings,
  shortLine,
  withBulk,
  withLevel,
  withLookup,
  withOpened,
  withoutBulk,
  withoutBulkLevels,
  withoutMarks,
  withPassed,
  withPhrase,
  withRead,
  worthKeeping,
  writeSittings,
  type ChapterPlace,
  type Sitting,
} from '../diary/sittings';
import { chapterEntryAt } from './editions';
import { delayedSave } from './save-when-leaving';
import { exampleAround } from './sentence';
import { bookKey, language, modal } from './state';

/** Every sitting kept, oldest first. */
export const sittings = signal<Sitting[]>(readSittings());
// Read from the database (R22 mats-2: no longer in localStorage), with any sitting begun meanwhile on top.
void loadSittings().then((all) => void (sittings.value = all));
onSittingsElsewhere((all) => void (sittings.value = all));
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

/**
 * The first whole sentence of running text on screen: past a chapter's heading, say. Only words already marked are
 * looked at: waiting for the rest of a long chapter to be marked held the page still for over a second on a phone.
 */
function firstSentenceOnScreen(reader: Reader): string | null {
  const first = reader.firstWordOnScreen();
  for (const span of first ? reader.markedWordsFrom(first, LINE_SEARCH_WORDS) : []) {
    const sentence = exampleAround(span, language.peek());
    if (sentence) return sentence;
  }
  return null;
}

/**
 * The last whole sentence on screen once the chapter's end is there, else null. A reader at the end has read to it: the
 * sentence at the top of a screen that holds a whole short story is its first, and the reading log gave that as the
 * place where they stopped (first test with simulated readers, 25 Dec 2026).
 */
function lastSentenceOfChapter(reader: Reader): string | null {
  const scroller = document.querySelector<HTMLElement>('.epub-scroller');
  if (!scroller || !chapterEndOnScreen(scroller)) return null;
  for (const { span } of reader.wordsOnScreen().slice(-LINE_SEARCH_WORDS).reverse()) {
    const sentence = exampleAround(span, language.peek());
    if (sentence) return sentence;
  }
  return null;
}

/**
 * Where the reader is: the part, its name, the sentence at the top of the screen, and the one they have read to: the
 * same, or the chapter's last.
 */
function here(reader: Reader): { section: number; chapter?: string; line?: string; readTo?: string } {
  const line = shortLine(firstSentenceOnScreen(reader));
  const readTo = shortLine(lastSentenceOfChapter(reader)) ?? line;
  const chapter = reader.partLabel.peek() ?? undefined;
  return { section: reader.sectionIndex.peek(), ...(chapter && { chapter }), ...(line && { line }), ...(readTo && { readTo }) };
}

/** The places in the text (section and word) already noted as passed in the sitting under way. */
let passedPlaces = { sitting: '', seen: new Set<string>() };

/** Whether the words passed are to be noted once the chapter on screen is marked (see withWordsOnScreen). */
let passedOnceMarked = false;

/**
 * The sitting with the words on screen that have no level noted as passed, each place in the text once. While a long
 * chapter is still being marked a word's place among its words is not yet final, so they are noted once it is.
 */
function withWordsOnScreen(reader: Reader, sitting: Sitting): Sitting {
  if (reader.marking.peek()) {
    if (!passedOnceMarked) {
      passedOnceMarked = true;
      void reader.whenMarked().then(() => {
        passedOnceMarked = false;
        noteReading();
      });
    }
    return sitting;
  }
  if (passedPlaces.sitting !== sitting.id) passedPlaces = { sitting: sitting.id, seen: new Set() };
  const section = reader.sectionIndex.peek();
  const words: string[] = [];
  for (const { span, at } of reader.wordsOnScreen()) {
    const place = `${section}:${at}`;
    const word = span.dataset.word;
    if (passedPlaces.seen.has(place) || !word || !isVocabularySpan(span) || Number(span.dataset.level) > 0) continue;
    passedPlaces.seen.add(place);
    words.push(vocabulary.levelWord(sitting.language, word));
  }
  return withPassed(sitting, words);
}

/** Running words read since the sitting under way was last saved (story PG3), by chapter; they go on it at the next note. */
let unsavedRead = new Map<string, { place: ChapterPlace | null; count: number }>();

/**
 * The chapter on screen, with the section it begins in; a long chapter's later files have no name of their own in the
 * contents. Null before the first chapter.
 */
function chapterHere(): ChapterPlace | null {
  const reader = readerRef;
  if (!reader) return null;
  const section = reader.sectionIndex.peek();
  const named = reader.partLabel.peek()?.trim();
  if (named) return { chapter: named, section };
  const entry = chapterEntryAt(reader.book.peek()?.toc ?? [], section);
  const chapter = entry?.label.trim();
  return chapter ? { chapter, section: entry!.location!.sectionIndex } : null;
}

/**
 * Running words came on screen while reading on (reading-tracker.ts, story PG3). Kept until the next note of the
 * sitting, which happens at most every NOTE_EVERY_MS, so that scrolling does not write the diary on every screen.
 */
export function noteWordsRead(count: number): void {
  if (count <= 0) return;
  const place = chapterHere();
  const key = place ? chapterKey(place) : '';
  unsavedRead.set(key, { place, count: (unsavedRead.get(key)?.count ?? 0) + count });
  onActivity();
}

/** The sitting with the words read since the last note added. */
function withUnsavedRead(sitting: Sitting): Sitting {
  const unsaved = unsavedRead;
  unsavedRead = new Map();
  return [...unsaved.values()].reduce((next, { place, count }) => withRead(next, count, place), sitting);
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
      ...(at.readTo && { lastLine: at.readTo }),
      ...(!current.firstLine && at.line && { firstLine: at.line }),
      ...(!current.startChapter && at.chapter && { startChapter: at.chapter }),
    };
    currentSitting.value = next.id;
    const passed = withUnsavedRead(withWordsOnScreen(reader, next));
    replace(passed);
    return passed;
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
    ...(at.line && { firstLine: at.line }),
    ...(at.readTo && { lastLine: at.readTo }),
    words: [],
    lookUps: 0,
    walked: 0,
    chapters: [],
  };
  currentSitting.value = sitting.id;
  closedByReader = false;
  const passed = withUnsavedRead(withWordsOnScreen(reader, sitting));
  save([...all, passed]);
  return passed;
}

let lastNoted = 0;
/** The last sign of reading, noted a little later, or at once when the page is hidden or left. */
const noteLater = delayedSave(() => {
  if (!readerRef?.book.peek()) return;
  lastNoted = Date.now();
  noteReading(lastNoted);
}, NOTE_EVERY_MS);

/** Reading noted at most every NOTE_EVERY_MS: the first sign at once, the last one a little later. */
function onActivity(event?: Event): void {
  if (!readerRef?.book.peek()) return;
  // Typing in a field (Vocabulary's search, a note) is not reading: the place on the page is not read again at each key.
  if (event?.type === 'keydown' && isTextField(event.target)) return;
  const now = Date.now();
  if (now - lastNoted >= NOTE_EVERY_MS) {
    lastNoted = now;
    // Once the press is drawn, and outside the drawing of any frame: noting reads the words on screen, which on a slow
    // phone held the press's first frame back by a tenth of a second (surprise probe, Lane C).
    void afterFrame().then(() => noteReading(now));
    return;
  }
  noteLater.soon();
}

/** The words already counted as opened in the sitting under way, by the reader and by the panel, each once. */
let opened = { sitting: '', reader: new Set<string>(), panel: new Set<string>() };

/**
 * A word's definition opened. `by: 'reader'`, the reader opened it (a tap, a hold, a click): a look-up, and the word
 * goes on the sitting as looked up. `by: 'step'`, the reader pressed Next or Previous: the word goes on the sitting as
 * looked up, as History lists it, but it counts as the panel going on, not as a look-up. `by: 'move-on'`, the panel
 * went on by itself after a mark: counted as the panel going on, and not noted as looked up (R18).
 */
export function noteDiaryLookup(lang: string, word: string, by: 'reader' | 'step' | 'move-on' = 'reader'): void {
  const sitting = noteReading();
  if (!sitting || sitting.language !== lang) return;
  const key = vocabulary.levelWord(lang, word);
  if (opened.sitting !== sitting.id) opened = { sitting: sitting.id, reader: new Set(), panel: new Set() };
  const who = by === 'reader' ? 'reader' : 'panel';
  const counted = opened[who].has(key) ? sitting : withOpened(sitting, who, chapterHere());
  opened[who].add(key);
  replace(by === 'move-on' ? counted : withLookup(counted, key));
}

/** Level changes that wait for the next frame before they are noted (startDiary), oldest first. */
let levelsToNote: (() => void)[] = [];

/** Note the level changes still waiting, now: the frame came, or a note that builds on them is being made. */
function noteWaitingLevels(): void {
  const waiting = levelsToNote;
  levelsToNote = [];
  for (const note of waiting) note();
}

/** Levels changed while a book is open: each word's change goes on the sitting under way. */
function noteLevels(lang: string, entries: { word: string; level: Level }[], before: { word: string; level: Level; changed?: number }[]): void {
  if (!readerRef?.book.peek()) return;
  let sitting = noteReading();
  if (!sitting || sitting.language !== lang) return;
  const was = new Map(before.map((b) => [b.word, b]));
  for (const { word, level } of entries) {
    // A form that lost its own level to its dictionary form is not a change of its own.
    if (levelForms.rowOf(lang, word) !== word) continue;
    sitting = withLevel(sitting, word, was.get(word)?.level ?? 0, level, was.get(word)?.changed);
  }
  replace(sitting);
}

/**
 * A "Mark the rest known" made (story SP1): its note goes on the sitting under way, with the words it changed and the
 * level they were given, so that they can be sorted again later. With `undone`, the note is taken back. Either way the
 * level changes it made are taken off the sitting's words, where noteLevels put them: they are kept in the note, so
 * that a mark of 793 words does not fill the sitting's MAX_WORDS, and History counts them apart (sittingMarks).
 */
export function noteBulkMark(lang: string, words: readonly string[], level: Level, undone = false): void {
  if (words.length === 0) return;
  // The mark's own level changes first. On a busy device the marks can be saved before the next frame: noted after this,
  // they counted as marked one by one, and "Check them" at the chapter's end opened Sort with no words (25 Dec 2026).
  noteWaitingLevels();
  const sitting = noteReading();
  if (!sitting || sitting.language !== lang) return;
  const keys = words.map((word) => vocabulary.levelWord(lang, word));
  if (undone) {
    replace(withoutBulkLevels(withoutBulk(sitting, words), keys, level, UNKNOWN));
    return;
  }
  const chapter = readerRef?.partLabel.peek() ?? undefined;
  replace(withBulk(withoutBulkLevels(sitting, keys, UNKNOWN, level), { at: Date.now(), level, words: [...words], ...(chapter && { chapter }) }));
}

/** The phrases first saved in a sitting that are saved still, in the order saved, for the Reading log and the chapter's end. */
export function phrasesOf(sitting: Sitting): SavedPhrase[] {
  void phrasesVersion.value;
  return (sitting.phrases ?? []).flatMap((id) => phraseStore.get(sitting.language, id) ?? []);
}

/** Phrases saved or forgotten while a book is open: one first saved in the sitting under way goes on it, and off again when forgotten. */
function notePhrases(lang: string, ids: readonly string[]): void {
  if (!readerRef?.book.peek()) return;
  let sitting = noteReading();
  if (!sitting || sitting.language !== lang) return;
  for (const id of ids) {
    const phrase = phraseStore.get(lang, id);
    const saved = phrase ? Date.parse(phrase.saved) : NaN;
    // A phrase changed (a translation added, say) that was first saved before this sitting is not this sitting's.
    if (phrase && !(saved >= sitting.start)) continue;
    if (!phrase && !sitting.phrases?.includes(id)) continue;
    sitting = withPhrase(sitting, id, phrase !== undefined);
  }
  replace(sitting);
}

/**
 * Undo the marks of a sitting: each word goes back to the level it had before the sitting, unless it was changed
 * since; the words of its bulk marks go back to Unknown, unless changed since. Returns how many words went back, each
 * once under the word whose level it shows, as sittingMarks counts them.
 */
export async function undoSittingMarks(id: string): Promise<number> {
  const sitting = sittings.peek().find((s) => s.id === id);
  if (!sitting) return 0;
  // Each mark is set back on the word its level belongs to now: a form marked before its dictionary word was known
  // (tenner, now under tann) keeps no level of its own, so setting the form back changed nothing (R20, Gwen).
  const lang = sitting.language;
  const back = new Map<string, { word: string; level: Level; changed?: number }>();
  const byHand = new Set<string>();
  for (const m of marksOf(sitting)) {
    const key = vocabulary.levelWord(lang, m.word);
    byHand.add(key);
    if (vocabulary.level(lang, key) === m.to && !back.has(key)) back.set(key, { word: key, level: m.from, ...(m.fromAt !== undefined && { changed: m.fromAt }) });
  }
  // Words marked all at once were Unknown before: they go back to it, unless they were changed since.
  for (const mark of sitting.bulk ?? []) {
    for (const word of mark.words) {
      const key = vocabulary.levelWord(lang, word);
      if (!byHand.has(key) && !back.has(key) && vocabulary.level(lang, key) === mark.level) back.set(key, { word: key, level: UNKNOWN });
    }
  }
  undoing = true;
  try {
    // Level and date as they were (putBack): an undo is not a change the reader made today.
    await putBack(vocabulary, lang, [...back.values()]);
  } finally {
    undoing = false;
  }
  const changed = back.size;
  const latest = sittings.peek().find((s) => s.id === id);
  if (latest) replace(withoutMarks(latest, new Set(marksOf(sitting).map((m) => m.word))));
  return changed;
}

/**
 * Change levels without noting them on the sitting under way: words moved to another language with their book (F3,
 * book-words-move.ts) were marked while reading, and stay so in the diary; their move is not a mark.
 */
export async function unnoted<T>(change: () => Promise<T>): Promise<T> {
  undoing = true;
  try {
    return await change();
  } finally {
    undoing = false;
  }
}

/** Forget every sitting. */
export function clearDiary(): void {
  currentSitting.value = null;
  sittings.value = [];
  writeSittings([]);
}

/**
 * Close Where you were once the reader goes on to another chapter: they have read on, by the chapter end's button
 * rather than the card's, and it lay over the new chapter's first lines (a returning simulated reader, 25 Dec 2026).
 * The chapter the book is opened at is the first one shown in full. Returns a function that stops.
 */
function closeLastTimeInAnotherChapter(reader: Reader): () => void {
  let openedAt: { book: Book; section: number } | null = null;
  return effect(() => {
    const book = reader.book.value;
    const section = reader.sectionIndex.value;
    // Until the chapter is on screen, the section may still be the one the last book was in.
    if (!book || reader.busy.value) return;
    if (openedAt?.book !== book) openedAt = { book, section };
    else if (section !== openedAt.section) lastTime.value = null;
  });
}

/** Start keeping the diary for the reader's books. Returns a function that stops. */
export function startDiary(reader: Reader): () => void {
  readerRef = reader;
  const stopBook = effect(() => {
    const book = reader.book.value;
    // A closed book ends its sitting; an opened one starts or goes on with one once it is shown.
    if (!book) {
      if (currentSitting.peek() !== null) {
        // The words read since the last note go on the sitting before it ends.
        if (unsavedRead.size > 0) {
          const open = sittings.peek().find((s) => s.id === currentSitting.peek());
          if (open) replace(withUnsavedRead(open));
        }
        closedByReader = true;
      }
      unsavedRead.clear();
      currentSitting.value = null;
      lastTime.value = null;
      return;
    }
    lastTime.value = longAgo(sittings.peek(), bookIdOf(book), Date.now());
    const timer = setTimeout(() => noteReading(), 1500);
    return () => clearTimeout(timer);
  });
  const stopLastTime = closeLastTimeInAnotherChapter(reader);
  const stopVocab = vocabulary.subscribe((change) => {
    const before = change.before;
    if (!before || change.imported || undoing) return;
    // Once the press is drawn, and outside the drawing of any frame, as reading is noted (onActivity): noting reads the
    // words on screen, which lays out the page the mark has just changed; in a long chapter on a slow phone it held the
    // mark's first frame back by a third of a second (thread "Smooth the word-marking animation", 10 Dec).
    levelsToNote.push(() => noteLevels(change.language, change.entries, before));
    void afterFrame().then(noteWaitingLevels);
  });
  const stopPhrases = phraseStore.subscribe((change) => {
    if (!change.elsewhere) notePhrases(change.language, change.ids);
  });
  const events = ['scroll', 'pointerdown', 'keydown'] as const;
  for (const name of events) window.addEventListener(name, onActivity, { capture: true, passive: true });
  return () => {
    stopBook();
    stopLastTime();
    stopVocab();
    stopPhrases();
    for (const name of events) window.removeEventListener(name, onActivity, { capture: true });
    noteLater.cancel();
    levelsToNote = [];
    readerRef = null;
  };
}

/** Forget the sittings that ended before `time` (to make room, R22 mats-2); the sitting under way stays. Returns how many went. */
export function dropSittingsBefore(time: number): number {
  const all = sittings.peek();
  const kept = all.filter((s) => s.end >= time || s.id === currentSitting.peek());
  if (kept.length === all.length) return 0;
  sittings.value = kept;
  writeSittings(kept);
  return all.length - kept.length;
}
