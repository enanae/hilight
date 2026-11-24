/** The operations behind the buttons and shortcuts. */
import { effect, untracked } from '@preact/signals';
import { lookupWord } from '../dictionary/lookup';
import { openEpub } from '../epub/epub';
import { createReader } from '../reader/reader';
import { normalizeWord } from '../text/tokenizer';
import type { Book, Level } from '../types';
import { clearBook, loadBook, saveBook, saveBookPosition } from '../vocab/db';
import { vocabulary } from '../vocab/vocabulary';
import { offerAnalyser } from './analysers';
import {
  appLanguage,
  bookKey,
  chooseBookLanguage,
  definition,
  focusMode,
  language,
  languageName,
  modal,
  panel,
  referenceOpen,
  rememberBookLanguage,
  rememberedLanguage,
  showError,
  showNotice,
  showUndo,
  vocabularyVersion,
  wordSplitting,
  type DefinitionPopup,
} from './state';

export const reader = createReader({ vocabulary, onDefine: defineWord });

// When the shown language's analyser is loaded or unloaded, split the shown section again in place.
effect(() => {
  const changed = wordSplitting.value.language;
  untracked(() => {
    if (changed !== null && changed === language.value) reader.setLanguage(changed);
  });
});

/** Load the current language's vocabulary; call once before anything reads levels. */
export async function loadVocabulary(): Promise<void> {
  await vocabulary.load(language.value);
  vocabularyVersion.value++;
}

/** The reader's choice of language; while a book is open it is remembered for that book. */
export async function changeLanguage(code: string): Promise<void> {
  const book = reader.book.value;
  const key = book && bookKey(book);
  if (key) rememberBookLanguage(key, code);
  await switchLanguage(code);
  if (book) offerAnalyser(code);
}

async function switchLanguage(code: string): Promise<void> {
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
  await switchLanguage(await bookLanguage(book));
  await showBook(book);
  // Kept so that a reload can resume the book; failing to keep it is harmless.
  saveBook({ file, name: file.name, sectionIndex: 0, scrollFraction: 0 }).catch(() => {});
}

/** The language to open a book in (see chooseBookLanguage); says so when the text overrides the book's tag. */
async function bookLanguage(book: Book): Promise<string> {
  const key = bookKey(book);
  const remembered = key === null ? null : rememberedLanguage(key);
  // The sample is only read when there is no remembered choice.
  const sample = remembered ? '' : await textSample(book);
  const choice = chooseBookLanguage({ remembered, tag: book.language, sample, current: language.value });
  if (key && choice.source === 'remembered') rememberBookLanguage(key, choice.language);
  const tag = appLanguage(book.language);
  if (choice.source === 'script') {
    const name = languageName(choice.language);
    showNotice(
      tag
        ? `This book is tagged ${languageName(tag)} but is written in ${name}. Reading it as ${name}; change this under Settings.`
        : `This book does not say its language, and it is written in ${name}. Reading it as ${name}; change this under Settings.`,
    );
  }
  return choice.language;
}

const SAMPLE_PARTS = 5;
const SAMPLE_PART_CHARS = 1000;

/** Text from the first non-empty section of each fifth of the book, up to 1,000 characters from each. */
async function textSample(book: Book): Promise<string> {
  const parts: string[] = [];
  for (let part = 0; part < SAMPLE_PARTS; part++) {
    const end = Math.floor(((part + 1) * book.sectionCount) / SAMPLE_PARTS);
    for (let i = Math.floor((part * book.sectionCount) / SAMPLE_PARTS); i < end; i++) {
      const text = (await book.textBlocks(i).catch(() => [])).join(' ');
      if (!text) continue;
      parts.push(text.slice(0, SAMPLE_PART_CHARS));
      break;
    }
  }
  return parts.join(' ');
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
  // The book is shown with the browser's splitting until the analyser, if any, has loaded.
  offerAnalyser(language.value);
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
/** Where each language's analyser takes its glosses from, named under the gloss in the popup. */
const GLOSS_SOURCES: Record<string, string> = { zh: 'CC-CEDICT' };

export function defineWord(span: HTMLElement): void {
  const word = span.dataset.word;
  if (!word) return;
  const pieces = wordPieces(span);
  const printed = pieces.map((piece) => piece.textContent ?? '').join('');
  const reading = pieces.find((piece) => piece.dataset.reading)?.dataset.reading;
  const gloss = pieces.find((piece) => piece.dataset.gloss)?.dataset.gloss;
  const lookup = pieces.find((piece) => piece.dataset.lookup)?.dataset.lookup;
  const popup: Omit<DefinitionPopup, 'result'> = { word, anchor: span.getBoundingClientRect() };
  if (normalizeWord(printed, language.value) !== word) popup.printed = printed;
  if (reading) popup.reading = reading;
  if (gloss) {
    popup.gloss = gloss;
    const source = GLOSS_SOURCES[language.value.toLowerCase().split('-')[0] ?? ''];
    if (source) popup.glossSource = source;
  }
  if (lookup && lookup !== word) popup.lookup = lookup;
  showDefinition(popup, false);
}

/** The spans of the word the span is a piece of (see highlightWords), in order. */
function wordPieces(span: HTMLElement): HTMLElement[] {
  const spans = [...(span.getRootNode() as ParentNode).querySelectorAll<HTMLElement>('.hl-word')];
  let start = spans.indexOf(span);
  if (start < 0) return [span];
  let end = start;
  const sameWord = (other: HTMLElement | undefined) => other?.dataset.word === span.dataset.word;
  while (spans[start]?.dataset.cont !== undefined && sameWord(spans[start - 1])) start--;
  while (spans[end + 1]?.dataset.cont !== undefined && sameWord(spans[end + 1])) end++;
  return spans.slice(start, end + 1);
}

/** Look the word of the open definition popup up again, skipping the cache. */
export function retryDefinition(): void {
  const popup = definition.value;
  if (popup) showDefinition(popup, true);
}

function showDefinition(shown: Omit<DefinitionPopup, 'result'>, fresh: boolean): void {
  const popup: DefinitionPopup = { ...shown, result: null };
  definition.value = popup;
  lookupWord(language.value, popup.lookup ?? popup.word, { fresh }).then((result) => {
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
