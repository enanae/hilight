/**
 * The reading app: the reader, the book on screen and everything that watches it. It is its own chunk, fetched after
 * the start page is drawn, so that a first visit shows the start page without waiting for the reader's code (felt
 * speed, 9 Dec). A returning reader with a book open last time fetches it at once (main.tsx), so the book opens as
 * fast as before. App.tsx draws ReaderArea and ReadingExtras once this module has arrived (reading-part-loader.ts).
 */
import { effect, untracked } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { loadFamilies } from '../families/families';
import { loadParadigms } from '../forms/paradigms';
import { keepFillingIn } from '../phrases/fill-in';
// Gives the reader its answers to taps, and hears of every change to the words.
import './actions';
import { reader } from './book-reader';
import { restoreLastBook } from './open-book';
import { savePlaceOnLeaving, saveReadingPosition } from './reading-place';
import { ChangedList } from './components/ChangedList';
import { handleKeydown } from './shortcuts';
import { language } from './state';
import { watchForKnownWords } from './common-words-offer';
import { saveAnswersFromEarlierVersion } from './sort';
import { startUseRecord } from './use-record';
import { startDiary } from './diary';
import { watchReading } from './reading-tracker';
import { watchReadPast } from './read-past';
import { watchStoryEdges } from './story-range';
import { watchReadingTime } from './requests';
import { saveWhenLeaving } from './save-when-leaving';
import { preloadLazyParts } from './lazy';
import { prepareAhead } from './prepare-ahead';
import { startSoundFeedback } from './sound-feedback';
import { readySoundInFirstPress } from './listen';
import { startTipEvents } from './tip-events';
import { watchForBeginners } from './beginner-slip';
import { startEndHandles } from './end-handles';
import { watchOpenBook } from './book-words';
import { stopWorkOnClosedBooks } from './closed-book';
import { keepBookReads } from './keep-book-reads';
import { watchChapterForms } from './chapter-forms';

export { bookArrives } from '../book-card';
export { PanelResizer } from './components/PanelResizer';
export { ReaderArea } from './components/ReaderArea';
export { restoreLastBook };

/** What watches the reader and the book open, started once when this module arrives (main.tsx). */
export function startReading(): void {
  startTipEvents();
  startSoundFeedback();
  readySoundInFirstPress();
  watchForBeginners();
  watchForKnownWords();
  startEndHandles();
  startUseRecord({ book: reader.book });
  startDiary(reader);
  watchStoryEdges();
  watchReading();
  // Not on the development server, where the app changes without a new version's name.
  if (!import.meta.env.DEV) keepBookReads();
  // The open book's words, for its counts and its start (what the reader knew when they began).
  watchOpenBook();
  watchChapterForms();
  stopWorkOnClosedBooks(reader.book);
  // Words read past become Known, where the reader turned that on (R19 Q4).
  watchReadPast();
  void saveAnswersFromEarlierVersion();
  // Reading time, for a request about words at risk that waits too long for a chapter end (story MA6).
  watchReadingTime(() => reader.book.peek() !== null);

  // Keep the reading position, so that a reload reopens the book where it was left. Phones hide a page more
  // reliably than they fire pagehide; and a second after scrolling stops, so that a killed tab loses little.
  saveWhenLeaving(savePlaceOnLeaving);
  let scrollSave: ReturnType<typeof setTimeout> | undefined;
  // Scroll events do not bubble; the reader's scroller is reached in the capture phase.
  window.addEventListener(
    'scroll',
    () => {
      clearTimeout(scrollSave);
      scrollSave = setTimeout(saveReadingPosition, 1000);
    },
    { capture: true, passive: true },
  );
  // Once a book is shown, the other parts (the word panel, places, dialogs) are fetched when the browser is idle.
  const stopPreload = effect(() => {
    if (reader.book.value === null) return;
    queueMicrotask(() => stopPreload());
    preloadLazyParts();
  });
  // The files that the word panel reads an article, what a form adds, a word's parts and its family from: here before the
  // first word is opened, so that its panel has it all at once.
  effect(() => {
    const lang = language.value;
    if (reader.book.value === null) return;
    return prepareAhead('what the word panel shows', [() => loadParadigms(lang), () => loadFamilies(lang)]);
  });
  effect(() => {
    void reader.sectionIndex.value;
    untracked(saveReadingPosition);
  });
}

/** The reading app's parts outside the page: the list of changes, keys, and the before-you-start page. */
export function ReadingExtras() {
  useEffect(() => {
    document.addEventListener('keydown', handleKeydown);
    return () => document.removeEventListener('keydown', handleKeydown);
  }, []);

  // Saved phrases with no definition fill themselves in while a book is open (story PD5).
  const fillingIn = reader.book.value ? language.value : null;
  useEffect(() => (fillingIn ? keepFillingIn(() => fillingIn) : undefined), [fillingIn]);

  return (
    <>
      <ChangedList />
    </>
  );
}
