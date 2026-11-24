/** The operations behind the buttons and shortcuts. */
import { lookupWord } from '../dictionary/lookup';
import { openEpub } from '../epub/epub';
import { createReader } from '../reader/reader';
import type { Book, Level } from '../types';
import { clearBook, loadBook, saveBook, saveBookPosition } from '../vocab/db';
import { vocabulary } from '../vocab/vocabulary';
import {
  definition,
  focusMode,
  LANGUAGES,
  language,
  modal,
  panel,
  referenceOpen,
  showError,
  showUndo,
  vocabularyVersion,
} from './state';

export const reader = createReader({ vocabulary, onDefine: defineWord });

/** Load the current language's vocabulary; call once before anything reads levels. */
export async function loadVocabulary(): Promise<void> {
  await vocabulary.load(language.value);
  vocabularyVersion.value++;
}

export async function changeLanguage(code: string): Promise<void> {
  await vocabulary.load(code);
  language.value = code;
  vocabularyVersion.value++;
  definition.value = null;
  reader.setLanguage(code);
}

// ─── Opening and closing books ───────────────────────────────────────

/** Open a file the user chose or dropped. */
export async function openBookFile(file: File): Promise<void> {
  if (!file.name.toLowerCase().endsWith('.epub')) {
    showError('That file is not an epub. Choose a file ending in .epub.');
    return;
  }
  const book = await readEpub(file);
  if (!book) return;
  // The book's metadata names its language; the selector follows it.
  if (book.language && LANGUAGES.some((l) => l.code === book.language)) {
    await changeLanguage(book.language);
  }
  await showBook(book);
  // Kept so that a reload can resume the book; failing to keep it is harmless.
  saveBook({ file, name: file.name, sectionIndex: 0, scrollFraction: 0 }).catch(() => {});
}

/** Reopen the book that was open when the page was last closed, where it was left. */
export async function restoreLastBook(): Promise<void> {
  const saved = await loadBook().catch(() => null);
  if (!saved) return;
  const book = await readEpub(saved.file);
  if (book) await showBook(book, saved);
  else clearBook().catch(() => {});
}

async function readEpub(file: Blob): Promise<Book | null> {
  try {
    return await openEpub(file);
  } catch (error) {
    console.error('[hilight] could not open epub:', error);
    showError('Could not open this file. Make sure it is a valid .epub file.');
    return null;
  }
}

async function showBook(book: Book, at?: { sectionIndex: number; scrollFraction: number }): Promise<void> {
  await vocabulary.load(language.value);
  panel.value = null;
  definition.value = null;
  await reader.open(book, language.value, at);
  // A phone has no room for the toolbars.
  if (window.matchMedia('(max-width: 600px)').matches) focusMode.value = true;
}

export function closeBook(): void {
  reader.close();
  panel.value = null;
  modal.value = null;
  definition.value = null;
  focusMode.value = false;
  referenceOpen.value = false;
  clearBook().catch(() => {});
}

/** Enter or leave focus mode; entering closes the panels, dialogs and the reference pane first. */
export function toggleFocusMode(): void {
  if (!focusMode.value) {
    panel.value = null;
    modal.value = null;
    referenceOpen.value = false;
  }
  focusMode.value = !focusMode.value;
}

/** Remember where the reader is, for restoreLastBook(). */
export function saveReadingPosition(): void {
  if (!reader.book.value) return;
  const { sectionIndex, scrollFraction } = reader.position();
  saveBookPosition(sectionIndex, scrollFraction).catch(() => {});
}

// ─── Words ───────────────────────────────────────────────────────────

/** Show the definition popup for a word span and look the word up. */
export function defineWord(span: HTMLElement): void {
  const word = span.dataset.word;
  if (!word) return;
  const popup = { word, anchor: span.getBoundingClientRect(), result: null };
  definition.value = popup;
  lookupWord(language.value, word).then((result) => {
    if (definition.value === popup) definition.value = { ...popup, result };
  });
}

export async function markChapterKnown(): Promise<void> {
  const lang = language.value;
  const previous = await reader.markSectionKnown();
  if (previous.length === 0) return;
  showUndo(`Marked ${previous.length} words as known`, () => vocabulary.set(lang, previous));
}

// ─── Review mode ─────────────────────────────────────────────────────

export function exitReview(): void {
  definition.value = null;
  reader.review.exit();
}

export async function gradeFocused(level: Level): Promise<void> {
  const span = reader.review.focused();
  if (!span) return;
  await reader.grade(span, level);
}

/** Give the focused word the last grade again and move on. */
export async function repeatGradeAndAdvance(): Promise<void> {
  const last = reader.review.lastGrade;
  if (last !== null) await gradeFocused(last);
  await reader.reviewMove('next');
}

export function defineFocused(): void {
  const span = reader.review.focused();
  if (span) defineWord(span);
}
