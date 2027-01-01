/** Opening and closing books: a file chosen or dropped, a book on the shelf, the last book read. */
import { bookLeaves } from '../book-card';
import { hasTwoSetsOfCharacters } from '../languages/writing';
import { batch, untracked } from '@preact/signals';
import { followFirstChineseBook } from './chinese-from-book';
import { OPEN_ERRORS, whyNotOpened } from './open-errors';
import { assumedLine } from './assumed-line';
import { LOCKED_BOOK, openEpub } from '../epub/epub';
import { UnsafeArchiveError } from '../epub/zip';
import { findStoryStart } from '../reader/story-start';
import { loadVietnameseWords } from '../text/vietnamese-words';
import { loadHyphenatedWords } from '../text/hyphenated-words';
import { hasThaiWords, loadThaiWords } from '../text/thai-words';
import type { Book } from '../types';
import { clearBook, leftAt, loadBook, openLast, removeShelfBook, renameShelfBook, saveBook, shelfBookFile, shelfIdHolding, type ShelfBook } from '../vocab/db';
import { keptPlace, type KeptPlace } from './kept-place';
import { carriedPlace, ownPlace, type CarriedPlace } from './edition-places';
import { asRead, assumedSlip, type AsRead } from './book-as-read';
import { chooseBookLanguage, type LanguageSource } from './choose-book-language';
import { charsPerPage } from './chapter-place';
import { failureKind, fileCause, isCopyOfWords, openFailure, type FailureCause, type OpenFailure } from './open-failure';
import { nameBook, takeBackChapterTitle, titleInside, titleOf } from './book-titles';
import { isQuotaError, reportStorageProblem } from '../storage';
import { loadWordClasses } from '../text/english-word-class';
import { grammarListsKey, loadGrammarLists } from '../text/grammar-lists';
import { noteShelfFile } from './shown-book-name';
import { bringKeptAnswers } from './form-tables';
import { inTime } from '../in-time';
import { chosenLanguage, noteShelfId, refreshShelf, shelf, SHELF_BOOK_GONE, shelfFileIsBack, shelfIdOf, type KeptBook } from './shelf';
import { vocabulary } from '../vocab/vocabulary';
import { askForWordList, asksForWordList, dropWordListQuestion, offerAnalyser, packForKeptBook, reloadForAnalyser } from './analysers';
import { updateDictionary } from './offline-dictionaries';
import { noteBookSpelling } from '../forms/book-spelling';
import { openStarterDefinitions } from '../dictionary/starter-definitions';
import { starterThatIs } from './starter-books';
import { expectShelfBook, forgetLastTitle, lastTitle, opening, openingStep, rememberLastTitle, type OpeningFrom } from './opening';
import { bookFontReady } from '../reader/book-fonts';
import { offerTitlePage } from './sort-first';
import {
  actionToast,
  bookKey,
  bookLeaving,
  closeDialog,
  definition,
  lastLooked,
  dismissUndo,
  language,
  defaultBookLanguage,
  learningLanguage,
  markLearningAsked,
  modal,
  panel,
  referenceOpen,
  rememberBookLanguage,
  rememberedLanguage,
  dismissToast,
  showError,
  showNotice,
  toasts,
  wordSplitting,
  type ReadingPosition,
} from './state';
import { descriptionOf } from '../languages/all';
import { prepareAhead } from './prepare-ahead';
import { reader } from './book-reader';
import { changeLanguage, dropLanguageSwitch, switchLanguage, useFormTable } from './book-language';
import { placeOnItsWay, savePlaceOnLeaving, saveReadingPosition } from './reading-place';
import { beginSplitFirst, type SplitFirst } from './split-first';
import { noteTabBook, tabBook } from '../tab-book';

/** How many files the reader has chosen; restoreLastBook gives way to one chosen before it began. */
let fileOpens = 0;
/** How many times the reader has chosen a file or gone back to the start page: an opening under way gives way to either. */
let turns = 0;

/** Said when more than one file is dropped or chosen at once. */
export const ONE_BOOK_AT_A_TIME = 'Only one book can open at a time. Opened the first file.';

/** Open the first of the files the user chose or dropped; with more than one, a notice says the others were left. */
export function openBookFiles(files: ArrayLike<File>): void {
  const first = files[0];
  if (!first) return;
  void openBookFile(first);
  if (files.length > 1) showNotice(ONE_BOOK_AT_A_TIME);
}

/**
 * Open a file the user chose or dropped. `language`, when given, is the
 * book's language as the app knows it (a starter book's), taken over the
 * book's own label unless the reader chose another for this book before.
 */
export async function openBookFile(file: File, language?: string, from: OpeningFrom = 'files'): Promise<void> {
  fileOpens++;
  const mine = ++turns;
  // A question asked for a book still opening is about that book: this one replaces it.
  dropWordListQuestion();
  // A file chosen while this one was still being read wins: this one is left, and the opening shown is the other's.
  const overtaken = () => turns !== mine;
  openFailure.value = null;
  dropOpenErrors();
  // The title of a starter book, or of a book kept here, is known before its file is read: it stays.
  const known = from !== 'files' ? (opening.peek()?.title ?? null) : null;
  opening.value = { title: known, step: 'unpack', first: reader.book.value === null || (opening.peek()?.first ?? false), file: { name: file.name.replace(/\.epub$/i, ''), from, size: file.size } };
  // A Kindle file, a PDF or another file that is not an epub, by its first bytes or its name (story O4).
  const cause = await fileCause(file);
  if (overtaken()) return;
  if (cause === 'other') return (await isCopyOfWords(file)) ? openCopyInstead(file) : failToOpen(file, 'other');
  // A book dropped while Settings, Help or Practice is open opens in front, not hidden behind the place left open over
  // the book before (red team, 21 Dec 2026). A file that is not a book leaves the reader where they are.
  if (modal.peek() !== null) closeDialog();
  const made = cause !== 'epub';
  if (made) {
    // A PDF, a Kindle book, a text file or subtitles is made into an epub on the device, then opens like one.
    // Offline, the code that does it may not be stored yet: the file is fine, and opens with Try again (N-reading-02).
    const original = file;
    const again = { retry: async () => (void openBookFile(original, language, from), false) };
    const convert = await import('../import/convert').catch(() => null);
    if (overtaken()) return;
    if (!convert) return failToOpen(file, 'offline', again);
    const epub = await convert.fileAsEpub(file, cause);
    if (overtaken()) return;
    if (typeof epub === 'string') return failToOpen(file, epub, epub === 'offline' ? again : {});
    file = epub;
  }
  const pasted = from === 'pasted';
  let locked = false;
  const book = await readEpub(file, undefined, () => (locked = true));
  if (overtaken()) return;
  if (locked) return failToOpen(file, 'locked');
  if (!book) {
    opening.value = null;
    return;
  }
  const hasText = await bookHasText(book);
  if (overtaken()) return;
  if (!hasText) {
    // The book stays closed (or the one open stays open): there is nothing here to read.
    const pictures = await picturesIn(book);
    if (overtaken()) return;
    book.close();
    return failToOpen(file, 'pictures', { pictures });
  }
  // A book whose label is only its file's name is named by the title inside it (story O2), unless the reader named it.
  // A book HiLight made from another kind of file already has the best title there is: the file's own, else its name.
  if (!made) await takeBackChapterTitle(book, file.name);
  if (overtaken()) return;
  if (!made && titleOf(book) === book.title) {
    const inside = await titleInside(book, file.name);
    if (overtaken()) return;
    if (inside) nameBook(book, inside);
  }
  openingStep('start', { title: titleOf(book) });
  // The book open now is left where the reader is.
  savePlaceOnLeaving();
  let at: ReadingPosition | undefined;
  let keptOnShelf: (kept: boolean) => void = () => {};
  let splitFirst: SplitFirst | null = null;
  let firstOpen: AsRead | null = null;
  let openedIn: string | null = null;
  let carried: CarriedPlace | null = null;
  try {
    if (language) rememberLanguageOnce(book, language);
    const choice = await bookLanguage(book);
    const lang = choice.language;
    openedIn = lang;
    if (overtaken()) return;
    await switchLanguage(lang);
    if (hasTwoSetsOfCharacters(lang)) await followFirstChineseBook(book);
    // The first Japanese, Chinese or Korean book asks about the word list before its first page (story O3).
    if (asksForWordList(lang)) {
      await askForWordList(lang, { title: titleOf(book), author: book.author });
      if (overtaken()) return;
      // The answer opened this book: the loading page stands there until it is ready, not the book open before.
      openingStep('start', { first: true, since: performance.now() });
    }
    // A book read before opens where it was left; a book from Project Gutenberg opens past its notice and title pages.
    // Each edition of a book keeps its own place; another edition's place is found here by its text (R22, graham-1).
    const key = bookKey(book);
    const keptId = key === null ? null : await shelfIdHolding(key, file).catch(() => null);
    if (keptId !== null) noteShelfFile(book, { id: keptId, bytes: file.size });
    const own = key === null ? null : await ownPlace(book, key, keptId);
    const remembered = own && own.sectionIndex < book.sectionCount ? own : null;
    carried = key === null || remembered ? null : await carriedPlace(book, key, keptId).catch(() => null);
    const start = remembered || carried?.at ? null : await firstLineToRead(book, lang, pasted);
    if (overtaken()) return;
    at = remembered ?? carried?.at ?? (start ? { sectionIndex: start.sectionIndex, textOffset: start.textOffset, scrollFraction: 0 } : undefined);
    firstOpen = remembered || carried ? null : { language: lang, source: choice.source, tag: book.language, start, ...(pasted && { pastedWhileLearning: choice.current }) };
    keptOnShelf = awaitKeeping();
    openingStep('mark');
    splitFirst = await beginSplitFirst(book, lang, overtaken);
    if (splitFirst) {
      // On the shelf before the wait, so that the book opens again, and the split goes on, if HiLight is closed meanwhile.
      const kept = await keepOnShelf(book, file, { name: file.name, pasted }, at, () => {}, overtaken);
      if (!overtaken()) {
        if (kept) rememberLastTitle(titleOf(book));
        waitForSplit();
      }
      await splitFirst.done;
      if (overtaken()) return keptOnShelf(false);
    }
    await showBook(book, at, overtaken);
  } catch (error) {
    keptOnShelf(false);
    throw error;
  } finally {
    splitFirst?.end();
    if (!overtaken()) opening.value = null;
  }
  if (overtaken()) {
    keptOnShelf(false);
    return;
  }
  sayWhatWasAssumed(firstOpen, at?.sectionIndex ?? 0, from !== 'starter');
  if (carried) sayOtherEdition(book, carried);
  if (openedIn) void offerTitlePage(openedIn, firstOpen !== null && hasTitlePage(from));
  const keep = (): Promise<boolean> => keepOnShelf(book, file, { name: file.name, pasted }, at, () => failToOpen(file, 'full', { retry: keep }), overtaken);
  void keep().then(keptOnShelf);
}

/**
 * Whether a book opened for the first time may show its title page. The free book starts at its first line: it was
 * opened with "Start with a free book", and a title page with a second "Start reading" was one press too many
 * (interviews, 24 Dec 2026). A pasted text has no title page.
 */
const hasTitlePage = (from: OpeningFrom): boolean => from !== 'starter' && from !== 'pasted';

/** Where a book opened for the first time starts. Everything in a text the reader pasted is there to be read, from its first word. */
async function firstLineToRead(book: Book, lang: string, pasted: boolean): Promise<Awaited<ReturnType<typeof findStoryStart>>> {
  return pasted ? null : findStoryStart(book, lang);
}

/** A book that is split before it is shown (split-first.ts) takes a while: the loading page stands there, not the book before. */
function waitForSplit(): void {
  if (reader.book.peek() !== null) {
    savePlaceOnLeaving();
    reader.close();
    panel.value = null;
    definition.value = null;
  }
  openingStep('mark', { first: true, pack: true });
}

/**
 * The book opened is another edition of one read before (R22, graham-1): say so, and whether the place from the other
 * copy was found in it. When it was not, the chapter of the same name is offered.
 */
function sayOtherEdition(book: Book, carried: CarriedPlace): void {
  const title = titleOf(book);
  const kept = 'Your place is kept separately for each copy.';
  if (carried.at) return showNotice(`Opened where you were in your other copy of ${title}.`, `This file is a different edition of the book. ${kept}`);
  const missing = `Could not find your place from your other copy of ${title} in this edition.`;
  const was = carried.from ? `You were in ${carried.from}.` : '';
  const chapter = carried.chapter;
  if (!chapter?.location) return showNotice(missing, [was, `This copy opened at its start. ${kept}`].filter(Boolean).join(' '));
  const location = chapter.location;
  actionToast.value = {
    message: missing,
    detail: `${was} In this edition, the chapter you were in is ${chapter.label.trim()}.`.trim(),
    label: 'Go to that chapter',
    run: () => {
      if (reader.book.peek() !== book) return;
      void reader.goTo(location).then(saveReadingPosition);
    },
  };
}

/** Say, in the page's place, why a file did not open and what to do next (story O4). */
/** A copy of the reader's words, opened as a book: shown first and opened if they say so, as from Copies of your words. */
async function openCopyInstead(file: File): Promise<void> {
  opening.value = null;
  const { openCopyFile } = await import('./copies');
  // With no book open the language of the copy can be switched to at once, as on the start page.
  await openCopyFile(file, reader.book.peek() ? undefined : changeLanguage);
}

function failToOpen(file: File, cause: FailureCause, more: Partial<OpenFailure> = {}): void {
  opening.value = null;
  openFailure.value = { cause, file: { name: file.name, kind: failureKind(file.name, cause), size: file.size }, ...more };
}

/** How many pictures a book has, in all its sections. */
async function picturesIn(book: Book): Promise<number> {
  let count = 0;
  for (let i = 0; i < book.sectionCount; i++) count += ((await book.section(i).catch(() => null))?.html.match(/<(img|image)\b/giu) ?? []).length;
  return count;
}

/**
 * The line after a book's first opening saying what HiLight decided, when it differs from the file, with Change (stories
 * O2 and MA5): in the book, above the chapter it opened at, so nothing covers the page as a book opens. A free book
 * from the start page says nothing: HiLight chose its language and its first page itself, so nothing differs from what
 * the reader picked, and "Skipped 1 page before it" in a reader's very first book only puzzled them (first-hour walk,
 * 9 Dec). Its decisions stay in "This book, as HiLight read it".
 */
function sayWhatWasAssumed(read: AsRead | null, sectionIndex: number, sayIt = true): void {
  asRead.value = read;
  const slip = sayIt && read && assumedSlip(read, charsPerPage());
  assumedLine.value = slip ? { ...slip, sectionIndex } : null;
}

/** The title the reader gives the open book in "This book, as HiLight read it": shown at once, and on the shelf. */
export function renameOpenBook(title: string): void {
  const book = reader.book.peek();
  if (!book) return;
  nameBook(book, title);
  rememberLastTitle(titleOf(book));
  // The book open in this tab: the one the device opens again may have been opened in another tab since.
  const id = openShelfId();
  if (id !== null) void renameShelfBook(id, titleOf(book)).then((found) => found && refreshShelf(), () => {});
}

/**
 * Say, from the time a book is shown, whether it is on the shelf yet: a
 * reload to start an analyser (see reloadForAnalyser) waits for that, so that
 * the page opens this book again and not the one before. Returns the answer's setter.
 */
function awaitKeeping(): (kept: boolean) => void {
  let answer: (kept: boolean) => void = () => {};
  const kept = new Promise<boolean>((resolve) => (answer = resolve));
  reloadForAnalyser.shownBookKept = () => kept;
  return answer;
}

/**
 * Put the book shown first on the shelf, so that a reload resumes it and the
 * start screen lists it. Failing to keep it is harmless, except that the
 * reader is told when there was no room for it.
 */
function keepOnShelf(book: Book, file: Blob, { name, pasted = false }: { name: string; pasted?: boolean }, at?: { sectionIndex: number; scrollFraction: number }, onFull?: () => void, overtaken: () => boolean = () => false): Promise<boolean> {
  // Closed, or another book in its place, while this one was being kept. A book kept before it is shown is not in the reader yet.
  const stillOpen = () => reader.book.peek() === book || !overtaken();
  const place = at ?? { sectionIndex: 0, scrollFraction: 0 };
  const entry = {
    id: bookKey(book) ?? name,
    name,
    title: titleOf(book) || name,
    author: book.author,
    language: language.value,
    sectionCount: book.sectionCount,
    ...place,
    ...(pasted && { pasted }),
    file,
  };
  return saveBook(entry, stillOpen).then(
    ({ id, removed }) => {
      if (stillOpen()) {
        noteShelfId(book, id);
        noteTabBook({ title: titleOf(book), id });
      }
      noteShelfFile(book, { id, bytes: file.size });
      refreshShelf();
      if (removed.length > 0) showNotice(roomMadeMessage(removed), roomMadeDetail(removed.length));
      return true;
    },
    (error: unknown) => {
      if (isQuotaError(error)) {
        if (onFull) onFull();
        else reportStorageProblem('book-not-kept');
      }
      return false;
    },
  );
}

/**
 * The browser had no room for the book opened, so the books opened longest ago were
 * taken off Recent books (B3: this happened without a word). Their words and places in other books stay.
 */
export function roomMadeMessage(removed: string[]): string {
  const named = removed.length === 1 ? removed[0] : `${removed.slice(0, -1).join(', ')} and ${removed.at(-1)}`;
  return `The browser was short of space, so ${named} ${removed.length === 1 ? 'was' : 'were'} taken off Recent books to make room for this book.`;
}
/** What the reader keeps and how to get those books back. */
export function roomMadeDetail(count: number): string {
  return count === 1 ? 'Your words are kept. To read that book again, open its file.' : 'Your words are kept. To read those books again, open their files.';
}

/** Open a book from the shelf (the start screen's recent books), where it was left. */
export async function openShelfBook(entry: KeptBook): Promise<void> {
  const mine = ++turns;
  expectShelfBook(entry);
  let file: Blob | null;
  try {
    await shelfFileIsBack(entry.id);
    file = await shelfBookFile(entry.id);
  } catch (error) {
    // The browser's storage did not answer (Safari drops its connection): the file may well be there, so the book stays.
    if (turns !== mine) return;
    opening.value = null;
    throw error;
  }
  // Another book chosen, or the start page gone back to, while the file was fetched.
  if (turns !== mine) return;
  if (!file) {
    opening.value = null;
    showError(SHELF_BOOK_GONE);
    await removeShelfBook(entry.id).catch(() => {});
    refreshShelf();
    return;
  }
  await openBookFile(new File([file], entry.name, { type: file.type }), undefined, 'device');
}

/** Whether any section of the book has a letter in it (a book of pictures only has none). */
async function bookHasText(book: Book): Promise<boolean> {
  for (let i = 0; i < book.sectionCount; i++) {
    const blocks = await book.textBlocks(i).catch(() => []);
    if (blocks.some((block) => /[\p{L}\p{N}]/u.test(block))) return true;
  }
  return false;
}

/** Keep a language for the book unless one is kept already (the reader's own choice wins). */
function rememberLanguageOnce(book: Book, code: string): void {
  const key = bookKey(book);
  if (key && !rememberedLanguage(key)) rememberBookLanguage(key, code);
}

/** The language to open a book in (see chooseBookLanguage), where it came from (the slip says so when HiLight chose it, story O2), and the language being learned before it opened. */
async function bookLanguage(book: Book): Promise<{ language: string; source: LanguageSource; current: string }> {
  const key = bookKey(book);
  const remembered = key === null ? null : rememberedLanguage(key);
  // The sample is only read when there is no remembered choice.
  const sample = remembered ? '' : await textSample(book);
  const current = defaultBookLanguage.value ?? learningLanguage.value;
  const choice = chooseBookLanguage({ remembered, tag: book.language, sample, current });
  if (key && choice.source === 'remembered') rememberBookLanguage(key, choice.language);
  return { ...choice, current };
}

const SAMPLE_PARTS = 5;
const SAMPLE_PART_CHARS = 1000;

/** Text from the first non-empty section of each fifth of the book, up to 1,000 characters from the middle of each, past its front matter. */
async function textSample(book: Book): Promise<string> {
  const parts: string[] = [];
  for (let part = 0; part < SAMPLE_PARTS; part++) {
    const end = Math.floor(((part + 1) * book.sectionCount) / SAMPLE_PARTS);
    for (let i = Math.floor((part * book.sectionCount) / SAMPLE_PARTS); i < end; i++) {
      const text = (await book.textBlocks(i).catch(() => [])).join(' ');
      if (!text) continue;
      const middle = Math.max(0, Math.floor((text.length - SAMPLE_PART_CHARS) / 2));
      parts.push(text.slice(middle, middle + SAMPLE_PART_CHARS));
      break;
    }
  }
  return parts.join(' ');
}

export const RESTORE_FAILED = 'Could not reopen your last book. Open the file again to keep reading where you left off.';

/**
 * Reopen the book that was open when the page was last closed, where it was
 * left. A stored file that cannot be read any more (the browser evicted it,
 * or the record is damaged) is forgotten, and the upload screen stays.
 */
export async function restoreLastBook(): Promise<void> {
  // A file chosen before the restore began (on a slow phone, while the words were still loading) wins outright.
  if (fileOpens > 0) return;
  const mine = turns;
  // The saved words may take a while to read (showBook), and a very long book to be split: a file chosen meanwhile is
  // the one to show.
  const overtaken = () => turns !== mine;
  const title = lastTitle();
  // Forgotten only while it is the title seen at the start: another tab may have kept a newer one meanwhile.
  const forget = () => {
    if (lastTitle() === title) forgetLastTitle();
  };
  const saved = await loadBook(tabBook()?.id).catch(() => null);
  // A file the reader chose meanwhile wins; its opening and its title are left alone.
  if (overtaken()) return;
  if (!saved) {
    // The title was kept but the book was not (storage was cleared, or the record never written): the start screen.
    opening.value = null;
    forget();
    return;
  }
  openingStep('unpack', { first: true, file: { name: (saved.name ?? opening.peek()?.title ?? '').replace(/\.epub$/i, ''), from: 'device', size: saved.file.size } });
  const book = await readEpub(saved.file, RESTORE_FAILED);
  if (overtaken()) return;
  if (!book) {
    opening.value = null;
    forget();
    (saved.id === undefined ? clearBook() : removeShelfBook(saved.id)).then(refreshShelf, () => {});
    return;
  }
  // Its place is kept: no start to find.
  openingStep('mark', { title: titleOf(book) });
  // Stored already: a reload opens it again.
  reloadForAnalyser.shownBookKept = () => Promise.resolve(true);
  if (saved.id !== undefined) {
    noteShelfId(book, saved.id);
    noteTabBook({ title: titleOf(book), id: saved.id });
    noteShelfFile(book, { id: saved.id, bytes: saved.file.size });
  }
  // HiLight may have been closed while a book in another language was opening: the language in use was that book's
  // already, and this one was read, and its words saved, in it (25 Dec 2026).
  const readIn = (saved.id === undefined ? null : chosenLanguage(saved.id)) ?? saved.language;
  if (readIn !== undefined && readIn !== language.peek()) await switchLanguage(readIn);
  if (overtaken()) return;
  const splitFirst = await beginSplitFirst(book, language.value, overtaken);
  if (splitFirst && !overtaken()) waitForSplit();
  const show = async (): Promise<void> => {
    try {
      await splitFirst?.done;
      if (overtaken()) return;
      await showSavedBook(book, saved, overtaken);
    } finally {
      splitFirst?.end();
      if (!overtaken()) opening.value = null;
    }
    if (overtaken()) return;
    // A book kept by a version before the shelf moves onto it.
    if (saved.id === undefined) keepOnShelf(book, saved.file, { name: saved.name }, reader.position(), undefined, overtaken);
  };
  // A long wait for the language pack holds up nothing else the app does as it starts, such as saying why it closed.
  if (splitFirst) void show().catch((error: unknown) => console.error('[hilight] could not show the last book:', error));
  else await show();
}

async function showSavedBook(book: Book, saved: ReadingPosition & { id?: string }, overtaken: () => boolean): Promise<void> {
  // The per-book place is written at once when the page is hidden; the stored book's record is written in the
  // background and may not have finished before the page went away, so it can be older.
  const key = bookKey(book);
  const { sectionIndex, scrollFraction, textOffset, lineShift, fragment, left } = (key === null ? null : await ownPlace(book, key, saved.id ?? null)) ?? saved;
  const placed = Number.isInteger(sectionIndex) && sectionIndex >= 0 && sectionIndex < book.sectionCount && Number.isFinite(scrollFraction);
  // lineShift: the first word's line sat part of a line below the top; reopening puts it back there, not at the top.
  const shift = lineShift === undefined ? {} : { lineShift };
  const chosen = fragment === undefined ? {} : { fragment };
  await showBook(book, placed ? { sectionIndex, scrollFraction: Math.min(1, Math.max(0, scrollFraction)), textOffset, ...shift, ...chosen, ...(left && { left }) } : undefined, overtaken);
}

/** A book file that would unpack to more than a device can hold (a "zip bomb"). */
export const UNSAFE_BOOK = 'This book file looks damaged or unsafe, so HiLight did not open it. Download the book again, or try another copy of it.';


/** A file chosen after one that could not be read: what was said about that one no longer applies. */
function dropOpenErrors(): void {
  for (const toast of toasts.peek()) if (toast.kind === 'error' && (OPEN_ERRORS.includes(toast.message) || toast.message === UNSAFE_BOOK)) dismissToast(toast);
}

/** Open `file` as a book; on failure say why (`failed`, when given, says it instead). */
async function readEpub(file: Blob, failed?: string, onLocked?: () => void): Promise<Book | null> {
  try {
    return await openEpub(file);
  } catch (error) {
    // By its name: the tests' stand-in for the epub reader has no LockedBookError.
    if (error instanceof Error && error.name === LOCKED_BOOK && onLocked) {
      onLocked();
      return null;
    }
    console.error('[hilight] could not open epub:', error);
    showError(error instanceof UnsafeArchiveError ? UNSAFE_BOOK : (failed ?? whyNotOpened(error)));
    return null;
  }
}

async function showBook(book: Book, at?: ReadingPosition, overtaken: () => boolean = () => false): Promise<void> {
  // Started first, and waited for with the rest, so that the page is split with it from the start.
  const wordList = loadWordLists(language.value);
  // Not waited for either: a word looked up before its definitions are here waits for them.
  if (starterThatIs(book)?.language === language.value) openStarterDefinitions(language.value);
  // Not waited for: a definition picked before it is here is picked again at the next tap.
  void loadWordClasses(language.value);
  // The book's face first, so that its lines do not move under the reader's finger when it arrives.
  const [list] = await Promise.all([
    inTime(wordList, WORD_LIST_WAIT_MS),
    vocabulary.load(language.value),
    openingText(book, at).then((text) => bookFontReady(language.value, text)),
    packForKeptBook(book, language.value),
    bringKeptAnswers(language.value),
  ]);
  // Another file chosen while these loaded is the one to show: this book, shown now, would take its place (a large
  // book chosen right after a small one, on a busy machine: the small one stayed).
  if (overtaken()) return;
  panel.value = null;
  definition.value = null;
  lastLooked.value = null;
  dismissUndo();
  try {
    await reader.open(book, language.value, at);
    if (at?.left && reader.book.peek() === book) keepPlaceLeft(at.left);
  } finally {
    opening.value = null;
  }
  rememberLastTitle(titleOf(book));
  // Opening a book tells the start screen the language being learned.
  markLearningAsked();
  // The panel may have been opened while the book was loading.
  panel.value = null;
  // The book is shown with the browser's splitting until the analyser, if any, has loaded.
  offerAnalyser(language.value);
  // Fetched in the background; the page takes the forms' levels when it is in use.
  void useFormTable(language.value);
  // Read in the background too: whether the book is in an older spelling (Hamsun's "gik", "efter").
  void noteBookSpelling(book, language.value);
  // A dictionary downloaded before the site rebuilt it is replaced in the background, the old one answering meanwhile.
  const lang = language.value;
  prepareAhead('newer dictionary', () => updateDictionary(lang));
  // Only a list that came too late for the first split splits the page again: splitting a long novel's page a second
  // time kept it busy 9 to 10 s more on a phone 4x slower (red-team walk, 22 Dec 2026).
  if (list === undefined) {
    void wordList.then((changed) => {
      if (changed) wordSplitting.value = { count: wordSplitting.value.count + 1, language: language.value };
    });
  }
}

/** The book was closed after a jump the reader had not read on from: the place they left is still theirs. */
function keepPlaceLeft(left: KeptPlace): void {
  keptPlace.value = left;
  // Loaded when used, as after a jump: it lets the place go once the reader has read on for a page.
  void import('./back-to-place');
}

/** How long a book waits for its language's word lists before it is shown without them, ms: they are files of the app's own. */
const WORD_LIST_WAIT_MS = 3000;

/** How many characters before the place are asked for too: a line above it, and what the count of a place may be off by. */
const BEFORE_THE_PLACE = 500;

/** The text a book opens at, without its markup, from just before the place on; '' when it cannot be read. */
async function openingText(book: Book, at?: ReadingPosition): Promise<string> {
  const section = await book.section(at?.sectionIndex ?? 0).catch(() => null);
  const text = section?.html.replace(/<[^>]*>/gu, '') ?? '';
  return text.slice(Math.max(0, (at?.textOffset ?? 0) - BEFORE_THE_PLACE));
}

/**
 * The lists a page is split into words with. Every language: its grammar words (text/grammar-lists.ts). Vietnamese: the
 * list of words of more than one syllable (text/vietnamese-words.ts); French and Portuguese: the list of words written
 * with a hyphen (text/hyphenated-words.ts); Thai: the list of compounds the browser cuts in two (text/thai-words.ts).
 * Resolves true when one newly came into use.
 */
export async function loadWordLists(code: string): Promise<boolean> {
  const step = descriptionOf(code)?.words?.afterDividing;
  const [grammar, syllables, hyphens, compounds] = await Promise.all([
    loadGrammarWords(code),
    step === 'join syllables' ? loadVietnameseWords() : false,
    loadHyphenatedWords(code),
    step === 'join compounds' && !hasThaiWords() ? loadThaiWords() : false,
  ]);
  return grammar || syllables || hyphens || compounds;
}

/** Load the language's grammar words. Resolves true when they newly came into use. */
async function loadGrammarWords(code: string): Promise<boolean> {
  const before = grammarListsKey(code);
  await loadGrammarLists(code);
  return grammarListsKey(code) !== before;
}

export function closeBook(): void {
  if (bookLeaving.peek()) return;
  // Also a book still opening: it does not come up over the start page once it is ready, nor does its language.
  turns++;
  dropLanguageSwitch();
  savePlaceOnLeaving();
  panel.value = null;
  modal.value = null;
  definition.value = null;
  dismissUndo();
  const mine = turns;
  const closed = openShelfId();
  const at = Date.now();
  // Before the book's card moves, so that Home is right as it comes into view, and never offers to go on with another book.
  if (closed !== null) shelf.value = openLast(withPlaceLeft(shelf.peek()), closed, at);
  // Its card slides off the start page first, with its page still on it; another book opened meanwhile takes its place.
  bookLeaving.value = bookLeaves(() =>
    batch(() => {
      bookLeaving.value = false;
      if (turns === mine) putBookAway(closed, at);
    }),
  );
}

/** The shelf with the place just left in its book, which is still being stored. */
function withPlaceLeft(books: readonly ShelfBook[]): readonly ShelfBook[] {
  const place = placeOnItsWay();
  return place === null ? books : books.map((book) => (book.id === place.bookId ? leftAt(book, place) : book));
}

/** The book closed, and the start page in its place. */
function putBookAway(closed: string | null, at: number): void {
  reader.close();
  referenceOpen.value = false;
  assumedLine.value = null;
  opening.value = null;
  forgetLastTitle();
  // The book's end may have been on screen: the footline it darkened goes back to its own tone (chapter-end.tsx).
  document.documentElement.removeAttribute('data-book-end-in-view');
  clearBook(closed, at).then(refreshShelf, () => {});
}

/** The id the book on screen is kept under on the shelf, or null when no book is open or it is not kept yet. */
const openShelfId = (): string | null => untracked(() => shelfIdOf(reader.book.value));
