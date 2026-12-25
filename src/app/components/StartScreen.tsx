import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { whileWorking } from '../while-working';
import { percentOf } from '../../percent';
import { phrasesVersion, phraseStore } from '../../phrases/store';
import { languagesWithWords, STARTER_ID, type ShelfBook } from '../../vocab/db';
import { orderLanguages } from '../language-order';
import { isBeta } from '../language-scores';
import { vocabulary } from '../../vocab/vocabulary';
import { changeLanguage, openShelfBook } from '../later-actions';
import { ContactButtons } from './ContactButtons';
import { StarButton } from './StarButton';
import { SiteLinks } from './SiteLinks';
import { formatCount } from '../format';
import { chaptersRead, copyNote, removedFromShelf, removeFromShelf, shelf, shelfFinished, shelfOfLanguages, shelfReadText, shelfShare, shelfStrip } from '../shelf';
import { ChapterStrip } from './ChapterStrip';
import { isStoryCollection, freeBooksUrl, openStarterBook, starterBook, storyCount, type StarterBook } from '../starter-books';
import { ComparedCover, ComparedLine, ComparisonLine, useComparison, useHoldToShow } from './CoverComparison';
import { comparisonsWanted, currentBookOf, notStarted, shelfLoader, urlLoader } from '../compare-books';
import { readerLevels } from '../../levels/config';
import { KNOWN, UNKNOWN } from '../../types';
import { LANGUAGES, appLanguage, chooseLearningLanguage, language, learningChosenAt, learningLanguage, samplePage, sampleWords, languageName, levels, markLearningAsked, messageAt, modal, openDataPage, openPracticeRound, openVocabulary, undoInPlace, vocabularyVersion, panel } from '../state';
import { practiceRound, roundLabel } from '../practice-round';
import { loadPractice } from '../../practice/store';
import { BookCover } from './BookCover';
import { pointsWithMouse, pressWord } from '../input-modality';
import { clickChangesLevel } from '../level-ring';
import { HomeScreenNote } from './HomeScreenMove';
import { changesSinceBackup, copySavedVersion, lastCopySaved } from '../backup-reminder';
import { COPY_MESSAGE } from '../copies';
import { BACKUP_BRINGS_BACK, BACKUP_BRINGS_BACK_ANYWAY, deletesAfterSevenDays, fewWordsHere, MUCH_TO_LOSE, riskClues, riskToWords, whereWordsAre } from '../backup-risk';
import { InkPill } from './InkPill';
import { PlacedMessage } from './PlacedMessage';
import { Icon } from './Icon';
import { LevelMark } from './LevelMark';
import { daysAgoText } from '../days-ago';

/**
 * The start screen (plan A6, D1, D6), as a desk of tiles. A new reader gets
 * what HiLight does, in a sentence and three steps, one book to start with in the language
 * they are learning, and their own file. A returning reader gets the book
 * they read last with one button to go on, the practice due, their saved
 * words at each level, and their other recent books. Both end with where
 * the idea comes from. A file can be dropped anywhere on it.
 * Plan C1.
 */
export function StartScreen({ hidden, onBrowse }: { hidden: boolean; onBrowse(): void }) {
  const [dragOver, setDragOver] = useState(false);
  const returning = shelf.value.length > 0;
  // Back on the start page: the page is about the language of the book in progress (story GS2, findings-practice-sort
  // 1), else the language being learned. A book only opened, not read in yet, leaves it as it was (R16 T6, R17 F4).
  useEffect(() => {
    if (hidden) return;
    // A language the reader picked under "I am learning" stays until a book is read again after it (R22 hana-3: French
    // picked, and the page went back to the Norwegian book read before).
    const followed = languageInProgress(shelf.peek(), learningChosenAt.peek());
    if (followed !== null) learningLanguage.value = followed;
    if (language.peek() !== learningLanguage.peek()) void changeLanguage(learningLanguage.peek());
  }, [hidden, languageInProgress(shelf.value, learningChosenAt.value)]);
  // Back from a book (Start page, closing it): the page opens at its top, not where it was left before (R17 S16).
  const area = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!hidden && area.current) area.current.scrollTop = 0;
    comparisonsWanted.value = !hidden;
  }, [hidden]);

  useFirstTabOnTheMainButton(hidden);

  // Only the highlight is the start screen's: the window opens what is dropped (App.tsx).
  return (
    <div
      ref={area}
      id="upload-area"
      class={`upload-area${hidden ? ' hidden' : ''}${dragOver ? ' drag-over' : ''}`}
      onDragOver={(e) => {
        if (e.dataTransfer?.types.includes('Files')) setDragOver(true);
      }}
      onDragLeave={(e) => {
        // Leaving for one of the area's own children is not leaving the area.
        if (!(e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget))) setDragOver(false);
      }}
      onDrop={() => setDragOver(false)}
    >
      <div class="upload-content">
        {returning ? <Returning books={shelf.value} hidden={hidden} onBrowse={onBrowse} /> : <Welcome onBrowse={onBrowse} />}
        <footer class="start-footer">
          <Inspiration />
          <Links returning={returning} />
        </footer>
        <StartBand returning={returning} onBrowse={onBrowse} />
      </div>
    </div>
  );
}

/**
 * The language of the book read last, once the reader has read in it; null when there is none, none started, or it
 * was opened before the reader last picked a language (`chosenAt`).
 */
export function languageInProgress(books: readonly ShelfBook[], chosenAt = 0): string | null {
  const [current] = books;
  if (!current || notStarted(current) || current.openedAt <= chosenAt) return null;
  return appLanguage(current.language);
}

/** For a reader with no books yet: the way back from a backup, what HiLight does in four steps, a first book, and their own file. */
function Welcome({ onBrowse }: { onBrowse(): void }) {
  const starter = starterBook(language.value);
  return (
    <div class="start-welcome">
      <section class="start-intro" aria-labelledby="start-intro-title">
        <h2 id="start-intro-title" class="upload-headline">
          Read books in the language you are learning
        </h2>
        <Steps />
      </section>
      <section class="start-tile start-first" aria-labelledby="start-find-title">
        <h2 id="start-find-title" class="visually-hidden">
          Start reading
        </h2>
        <LanguageQuestion />
        {starter && (
          <div class="start-starter">
            <BookCover title={starter.title} author={starter.author} language={starter.language} size="medium" />
            <div class="start-starter-text">
              <p class="start-label">A free book to try</p>
              <p class="start-book-name" lang={starter.language}>
                {starter.title}
              </p>
              <p class="start-book-meta">{starter.author}</p>
              <StoriesLine starter={starter} />
            </div>
          </div>
        )}
        <FreeBooks language={language.value} />
      </section>
      <section class="start-tile start-own" aria-labelledby="start-own-title">
        <div>
          <h2 id="start-own-title" class="start-tile-title">
            Have your own book?
          </h2>
          <p class="start-tile-text">
            Open an EPUB, PDF, Kindle book, text file or subtitle file<span class="upload-drop">, or drop it anywhere on this page</span>.
          </p>
        </div>
        {/* One main button per screen (round B, S1): the free book's Start when there is one. */}
        <button type="button" class={`${starter ? 'btn-secondary' : 'btn-primary'} upload-browse`} onClick={onBrowse}>
          Open a book
          <Icon name="chevron-right" class="btn-arrow" />
        </button>
      </section>
    </div>
  );
}

/**
 * The page's one main button is in its bottom band, which comes last on the page so that it stays at the foot of the
 * screen (see StartBand): with the keyboard it was the last of 17 stops (red team 21 Dec, L8). The first Tab on the
 * page, from nowhere in it, goes to that button; from there Tab goes on as from the end of any page, round to its top.
 */
function useFirstTabOnTheMainButton(hidden: boolean): void {
  useEffect(() => {
    if (hidden) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Tab' || event.shiftKey || event.defaultPrevented || modal.peek() !== null) return;
      const from = document.activeElement;
      if (from && from !== document.body && from !== document.documentElement) return;
      const main = document.querySelector<HTMLButtonElement>('#upload-area .start-band button');
      if (!main) return;
      event.preventDefault();
      main.focus();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [hidden]);
}

/**
 * The start page's bottom band: its one main button, pinned at the foot of the screen in thumb reach, on the desk tone,
 * always in sight while the page scrolls above it (story GS1). It is the last thing on the page, after About HiLight: a
 * pinned band stays at the foot only inside the box it is in, so a band placed above the footer was left behind when the
 * reader scrolled to the footer, and its card, drawn to meet the foot of the screen, ended in a straight cut in the
 * middle of the page (Ane, 18 Dec). A new reader's band starts the free book; a returning reader's goes on with the last
 * book in the language the page is about, not the last of all (R22 hana-3: French picked, and Continue reading opened
 * the Norwegian book).
 */
function StartBand({ returning, onBrowse }: { returning: boolean; onBrowse(): void }) {
  if (!returning) {
    const starter = starterBook(language.value);
    if (!starter) return null;
    return (
      <div class="start-band">
        <button type="button" class="btn-primary start-wide" onClick={whileWorking(() => openStarterBook(starter))}>
          {/* Not "this book": on a phone the book is still below the screen (interviews, 24 Dec 2026). */}
          Start with a free book
          <Icon name="chevron-right" class="btn-arrow" />
        </button>
      </div>
    );
  }
  const book = goOnWith(shelf.value, language.value, learningChosenAt.value);
  if (!book) return null;
  return shelfFinished(book) ? <OpenNextBook onBrowse={onBrowse} /> : <GoOnReading book={book} />;
}

/**
 * What reading in HiLight is, in four steps (GT4), drawn as one small page with numbered markers (story GS1, Ane's
 * option E): a page of the book (1), an underlined word with its definition (2), a word in its level's mark (3) and
 * word cards (4), then the four steps in words under it with the same numbers. The page is a picture: it keeps its
 * size at every text size, and only the captions grow. Step cards were taken for buttons (findings-places 01-2).
 */
function Steps() {
  const learning = readerLevels(levels.value)[0]?.id ?? KNOWN;
  const page = samplePage(language.value);
  const sample = sampleWords(language.value);
  const [fox, dog] = page ? [page.fox, page.dog] : sample.words;
  const lang = page?.lang ?? sample.lang;
  const dir = page?.dir ?? sample.dir;
  return (
    <div class="start-how">
      <div class="start-drawing" aria-hidden="true">
        <span class="start-marker start-marker-page">1</span>
        <div class="start-drawn-page" lang={lang} dir={dir}>
          <p class="start-drawn-text">
            {page?.before}
            <span class="start-drawn-looked-up">
              <span class="start-drawn-definition" dir="ltr" lang="en">
                <span class="start-marker">2</span>a wild animal
              </span>
              <span class="start-step-word" lang={lang}>
                <LevelMark level={UNKNOWN}>{fox}</LevelMark>
              </span>
            </span>
            {page ? page.between : ' '}
            {/* The number stays on its word's line, in every direction (EDGE-V3, option E). */}
            <span class="start-drawn-marked">
              <span class="start-step-word" lang={lang}>
                <LevelMark level={learning}>{dog}</LevelMark>
              </span>
              <span class="start-marker">3</span>
            </span>
            {page?.after}
          </p>
        </div>
        <span class="start-drawn-cards" lang={lang} dir={dir}>
          <span class="start-drawn-card">{fox}</span>
          <span class="start-drawn-card">
            <LevelMark level={learning}>{dog}</LevelMark>
            <span class="start-marker">4</span>
          </span>
        </span>
      </div>
      <ol class="start-steps">
        <li class="start-step">Open a book</li>
        {/* Where the reader's clicks mark, a right-click gives the definition (level-ring.ts): the steps say so, as
            the drawing's definition (2) and mark (3) are then reached the other way round (walks of 21 Dec 2026). */}
        {pointsWithMouse() && clickChangesLevel.value ? (
          <>
            <li class="start-step">Right-click a word to see its definition</li>
            <li class="start-step">Click a word to mark how well you know it</li>
          </>
        ) : (
          <>
            <li class="start-step">{pressWord()} an underlined word</li>
            <li class="start-step">Mark how well you know it</li>
          </>
        )}
        <li class="start-step">Review your words in Practice later</li>
      </ol>
    </div>
  );
}

/** The language being learned, in a sentence with an ink pill (rule A4): a guess from the browser until it is chosen. */
function LanguageQuestion() {
  const choose = (code: string) => {
    markLearningAsked();
    chooseLearningLanguage();
    void changeLanguage(code);
  };
  // The reader's own languages first, the one used last at the top (R23 nina-1).
  const withWords = useLanguagesWithWords();
  const books = shelf.value.map((book) => ({ language: appLanguage(book.language) ?? book.language, openedAt: book.openedAt }));
  const ordered = orderLanguages(LANGUAGES, { books, withWords, current: language.value, chosenAt: learningChosenAt.value });
  return (
    <div class="start-language ink-sentence">
      <p class="ink-sentence-text start-language-sentence">
        I am learning{' '}
        <InkPill
          name="Language you are learning"
          question="Which language are you learning?"
          value={language.value}
          options={ordered.map((l) => ({ value: l.code, label: l.name, group: l.group, tag: isBeta(l.code) ? 'Beta' : undefined }))}
          onChange={choose}
        />
      </p>
      {/* Must 4.9: a language whose definitions fall short of the measured rule says so, in one line. */}
      {isBeta(language.value) && <p class="start-language-beta">Still in beta, so some definitions may be wrong.</p>}
    </div>
  );
}

/**
 * The languages with saved words on this device. Read again when the language changes, not at each word marked: words
 * are saved only in the language read in, which is the chosen one, listed first anyway.
 */
function useLanguagesWithWords(): ReadonlySet<string> {
  const [found, setFound] = useState<ReadonlySet<string>>(new Set());
  const version = language.value;
  useEffect(() => {
    let live = true;
    void languagesWithWords(LANGUAGES.map((l) => l.code))
      .then((codes) => live && setFound(codes))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [version]);
  return found;
}

function FreeBooks({ language: lang }: { language: string }) {
  const url = freeBooksUrl(lang);
  if (url === null) return null;
  return (
    <p class="upload-gutenberg">
      Find more free books in {languageName(lang)}:{' '}
      <a class="btn-secondary btn-small link-button" href={url} target="_blank" rel="noopener">
        Project Gutenberg
      </a>
    </p>
  );
}

/**
 * For a returning reader, on tiles: the book read last with one button to
 * go on; the practice due and the saved words at each level; the other
 * recent books; and another book to start.
 */
function Returning({ books, hidden, onBrowse }: { books: readonly ShelfBook[]; hidden: boolean; onBrowse(): void }) {
  const [current] = books;
  if (!current) return null;
  useLanguageLoaded();
  // A book just removed keeps a row where it was, saying so with Undo, until the reader's next step (MA4).
  const removed = removedFromShelf.value;
  const removedRow = removed && messageAt('shelf-row', removed.book.id) && !books.some((book) => book.id === removed.book.id) ? removed : null;
  const rows: Array<ShelfBook | RemovedRow> = [...books];
  // "Open a book" is offered once: in the band when the last book is finished, else in this list.
  const last = goOnWith(books, language.value, learningChosenAt.value);
  const inBand = last !== null && shelfFinished(last);
  if (removedRow) rows.splice(Math.min(Math.max(removedRow.index, 0), rows.length), 0, { removed: removedRow.book });
  return (
    <div class="start-books">
      <LanguageQuestion />
      <section class="start-group start-recent" aria-labelledby="start-recent-title">
        <h2 id="start-recent-title" class="start-group-title">
          Recent books
        </h2>
        <ul class="start-group-card start-recent-list">
          {rows.map((row) => ('removed' in row ? <RemovedBook key={row.removed.id} book={row.removed} /> : <RecentBook key={row.id} book={row} />))}
          {!inBand && (
            <li>
              <button type="button" class="start-row upload-browse" onClick={onBrowse}>
                <Icon name="add-square" size={22} />
                <span class="start-row-label">Open a book</span>
              </button>
            </li>
          )}
        </ul>
      </section>
      <nav class="start-group-card" aria-label="Your words">
        <button type="button" class="start-row" aria-controls="vocab-panel" onClick={() => openVocabulary('all')}>
          <Icon name="vocabulary" size={22} />
          <span class="start-row-label">Vocabulary</span>
          <Icon name="chevron-right" class="row-go" />
        </button>
        <button type="button" class="start-row" onClick={() => (modal.value = 'practice')}>
          <Icon name="practice" size={22} />
          <span class="start-row-label">Practice</span>
          <Icon name="chevron-right" class="row-go" />
        </button>
        {/* It goes through all the saved words: not while a book covers the page. */}
        {!hidden && <RoundRow />}
      </nav>
      <CopiesLine />
      <AnotherBook books={books} />
      <HomeScreenNote />
    </div>
  );
}

/**
 * One round of Practice, right under Practice (practice-round.ts): the words due, or the new words from the reader's
 * reading, never the size of the whole pile. It starts at once; once practised, the words are no longer offered.
 */
function RoundRow() {
  // Not read yet when a book was opened at the start (main.tsx).
  useEffect(() => void loadPractice(), []);
  vocabularyVersion.value;
  // Counted again when Practice closes: an answer changes a record in place, and the row went on offering "the 3 new
  // words" just reviewed (interviews, 24 Dec 2026).
  void panel.value;
  void modal.value;
  const round = practiceRound(language.value);
  if (!round) return null;
  return (
    <button type="button" class="start-row start-round" onClick={() => openPracticeRound(round.words)}>
      <Icon name="play" size={22} />
      <span class="start-row-label">{roundLabel(round)}</span>
    </button>
  );
}

/**
 * Continue reading, alone in the bottom band where the thumb is (story GS2): the book it opens is the first row of
 * Recent books just above, so the band does not name it again (findings-practice-sort 2).
 */
/** The book of the language opened last: the one Continue reading opens. */
export function lastBookIn(books: readonly ShelfBook[], lang: string): ShelfBook | null {
  return books.find((book) => appLanguage(book.language) === lang || book.language === lang) ?? null;
}

/**
 * The book Continue reading opens: the last one in the language the page is about; with none in it, the book read last,
 * unless the reader picked the language after opening that book (then there is nothing to go on with in it).
 */
export function goOnWith(books: readonly ShelfBook[], lang: string, chosenAt: number): ShelfBook | null {
  const inLanguage = lastBookIn(books, lang);
  if (inLanguage) return inLanguage;
  const [last] = books;
  return last && last.openedAt > chosenAt ? last : null;
}

function GoOnReading({ book }: { book: ShelfBook }) {
  return (
    <div class="start-band">
      <section class="start-current" aria-label={`Continue reading ${book.title}`}>
        <button type="button" class="btn-primary start-wide" onClick={whileWorking(() => openShelfBook(book))}>
          Continue reading
        </button>
      </section>
    </div>
  );
}

/**
 * In place of Continue reading once the last book is finished: "Choose your next book" at a book's end leads here, and
 * the main button used to open the finished book again (first-hour readers, 25 Dec 2026).
 */
function OpenNextBook({ onBrowse }: { onBrowse(): void }) {
  return (
    <div class="start-band">
      <button type="button" class="btn-primary start-wide" onClick={onBrowse}>
        Open a book
      </button>
    </div>
  );
}

function placeKnown(book: ShelfBook): boolean {
  return shelfReadText(book) !== null;
}

/**
 * "15% read", "Finished", or the book's language when how far is not known. A free book of short stories says how many
 * are read: its first stories are a few lines each, so after four of 29 it said "1% read" (interviews, 24 Dec 2026).
 */
function howFar(book: ShelfBook): string {
  const stories = isStoryCollection(book) ? chaptersRead(book) : null;
  if (stories && stories.read < stories.all) return `${formatCount(stories.read)} of ${formatCount(stories.all)} stories read`;
  return shelfReadText(book) ?? languageName(book.language);
}

/** One of the other recent books, as a row: the whole row opens it where it was left. One not started yet says how it compares with the book being read (PG6). */
function RecentBook({ book }: { book: ShelfBook }) {
  const fresh = notStarted(book) && book.language === language.value;
  const compared = useComparison(`shelf:${book.id}`, shelfLoader(book), fresh && book.id !== currentBookOf(shelf.value, language.value)?.id);
  const { shown, handlers } = useHoldToShow();
  return (
    <li class="start-book start-recent-book">
      <button type="button" class="start-recent-open" onClick={whileWorking(() => openShelfBook(book))} {...(compared ? handlers : {})}>
        <BookCover title={book.title} author="" language={book.language} size="small" />
        <span class="start-recent-text">
          <span class="start-book-name start-book-title" lang={book.language}>
            {book.title}
          </span>
          <span class="start-book-meta">
            {howFar(book)}
            {placeKnown(book) && shelfOfLanguages.value ? ` · ${languageName(book.language)}` : null}
          </span>
          {copyNote(book, shelf.value) && <span class="start-book-meta start-book-copy">{copyNote(book, shelf.value)}</span>}
          {placeKnown(book) && shelfStrip(book) ? (
            <span class="start-strip">
              <ChapterStrip strip={shelfStrip(book)!} lens={false} />
            </span>
          ) : placeKnown(book) && (
            <span class="start-progress-bar" aria-hidden="true">
              <span style={{ width: `${shelfFinished(book) ? 100 : percentOf(shelfShare(book) ?? 0)}%` }} />
            </span>
          )}
          <ComparisonLine compared={compared} shown={shown} />
        </span>
      </button>
      <RemoveButton book={book} />
    </li>
  );
}

/** A row of Your books for a book just removed. */
interface RemovedRow {
  removed: ShelfBook;
}

/** The row of a book just removed: its title, "Removed", and Undo where its × was (MA4). */
function RemovedBook({ book }: { book: ShelfBook }) {
  const placed = messageAt('shelf-row', book.id);
  return (
    <li class="start-book start-recent-book start-removed-book placed-message" role="status">
      <span class="start-recent-open">
        <BookCover title={book.title} author="" language={book.language} size="small" />
        <span class="start-recent-text">
          <span class="start-book-name start-book-title" lang={book.language}>
            {book.title}
          </span>
          <span class="start-book-meta">Removed</span>
        </span>
      </span>
      {placed?.undo && (
        <button type="button" class="btn btn-secondary btn-small start-removed-undo" onClick={() => undoInPlace(placed)}>
          Undo
        </button>
      )}
    </li>
  );
}

function RemoveButton({ book }: { book: ShelfBook }) {
  return (
    <button
      type="button"
      class="icon-btn start-book-remove"
      title="Remove from recent books (your saved words stay)"
      aria-label={`Remove ${book.title} from recent books`}
      onClick={whileWorking(() => removeFromShelf(book.id))}
    >
      <Icon name="close" size={18} />
    </button>
  );
}

/** Read the saved words and phrases of the reader's language, so that the tiles can count them. */
function useLanguageLoaded(): void {
  const lang = language.value;
  useEffect(() => {
    void vocabulary.load(lang).then(() => vocabularyVersion.value++);
    void phraseStore.load(lang).then(() => phrasesVersion.value++);
  }, [lang]);
}

/**
 * When a backup was last made, where the reader already looks (story KW6), with Back up now beside the state (story
 * GS2, findings-practice-sort 3): "Your words are only in Safari on this Mac." or "Your last backup was 9 days ago.
 * Since then, 46 words have changed." While some words are in no backup, the one real risk to them in this browser
 * (backup-risk.ts), so that the reader knows why to back up. No coloured dot: readers took one for a level's colour.
 */
function CopiesLine() {
  void vocabularyVersion.value;
  void copySavedVersion.value;
  const saved = lastCopySaved();
  const changed = changesSinceBackup();
  const clues = riskClues();
  const goInAWeek = deletesAfterSevenDays(clues);
  const few = changed < MUCH_TO_LOSE ? fewWordsHere(clues, changed) : null;
  const text =
    saved === undefined
      ? (few?.where ?? whereWordsAre(clues))
      : `Your last backup was ${daysAgoText(saved)}. ${changed === 0 ? 'No word levels have changed since then.' : `Since then, ${formatCount(changed)} ${changed === 1 ? 'word has' : 'words have'} changed.`}`;
  const save = whileWorking(() => import('../backup').then((m) => m.saveCopy(COPY_MESSAGE)));
  return (
    <section class="start-tile start-copies" aria-labelledby="start-copies-title">
      <h2 id="start-copies-title" class="start-copies-title">
        Backups
      </h2>
      <p class="start-copies-text">{text}</p>
      {(saved === undefined || changed > 0) && (
        <>
          <p class={few ? 'start-copies-risk start-copies-risk-few' : 'start-copies-risk'}>
            <Icon name="alert" size={20} />
            <span>{few?.risk ?? riskToWords(clues)}</span>
          </p>
          <p class="start-copies-text">{goInAWeek ? BACKUP_BRINGS_BACK : BACKUP_BRINGS_BACK_ANYWAY}</p>
        </>
      )}
      <button type="button" class="btn btn-secondary btn-small start-copies-now" onClick={save}>
        Back up now
      </button>
      <PlacedMessage place="copies" itemKey={COPY_MESSAGE.key} class="start-copies-message" />
    </section>
  );
}

export { daysAgoText as daysAgo } from '../days-ago';

/**
 * The free book of the language, not opened yet: its cover, filled up to how much of it the reader knows beside the
 * mark of the book being read, and the line that says which is harder (PG6; R21 C).
 */
function StarterCompared({ starter }: { starter: StarterBook }) {
  const compared = useComparison(`${STARTER_ID}${starter.file}`, urlLoader(`${import.meta.env.BASE_URL}starters/${starter.file}`, starter.file));
  const { shown, handlers } = useHoldToShow();
  return (
    <div class="start-starter" {...(compared ? handlers : {})}>
      <ComparedCover compared={compared} shown={shown}>
        <BookCover title={starter.title} author={starter.author} language={starter.language} size="small" />
      </ComparedCover>
      <div class="start-starter-text">
        <p class="start-book-name" lang={starter.language}>
          {starter.title}
        </p>
        <p class="start-book-meta">{starter.author} · free</p>
        <StoriesLine starter={starter} />
        <ComparedLine compared={compared} />
      </div>
    </div>
  );
}

/** What a starter book holds, so that nobody takes it for a book for small children only (interviews, 24 Dec 2026). */
export function StoriesLine({ starter }: { starter: StarterBook }) {
  const stories = storyCount(starter);
  return stories === null ? null : <p class="start-starter-stories">{stories} short stories that start easy and get harder</p>;
}

/**
 * For a returning reader: the starter book when it is not on the shelf yet, and a free library. With neither (the
 * starter already opened, in a language with few free books on Gutenberg) there is no card at all: a card holding
 * only its heading looks like a button that does nothing.
 */
function AnotherBook({ books }: { books: readonly ShelfBook[] }) {
  const lang = language.value;
  const starter = starterBook(lang);
  const showStarter = starter && !books.some((book) => book.name === starter.file);
  if (!showStarter && freeBooksUrl(lang) === null) return null;
  return (
    <section class="start-tile start-another" aria-labelledby="start-find-title">
      <h2 id="start-find-title" class="start-label">
        Start another book
      </h2>
      {showStarter && <StarterCompared starter={starter} />}
      {/* Continue reading is this screen's one main button (round B, S1; guideline 13): a new book is a row of its card,
          as Vocabulary and Practice are, never a second wide button that can sit right above the band. */}
      {showStarter && (
        <button type="button" class="start-row start-another-row" onClick={whileWorking(() => openStarterBook(starter))}>
          <Icon name="open-book" size={22} />
          <span class="start-row-label">Start with this book</span>
          <Icon name="chevron-right" class="row-go" />
        </button>
      )}
      <FreeBooks language={lang} />
    </section>
  );
}

/** Where the app comes from, in the owner's words. */
function Inspiration() {
  return (
    <section class="start-about-section" aria-labelledby="start-about-title">
      <h2 id="start-about-title" class="start-about-title">
        About HiLight
      </h2>
      <p class="start-about">
        HiLight is my own little take on{' '}
        <a href="https://chromewebstore.google.com/detail/vocab-tracker/dmnblpfefmpaflamlfgmimhkmdmhlcda" target="_blank" rel="noopener">
          Vocab Tracker
        </a>
        , a free browser extension that is itself inspired by{' '}
        <a href="https://www.lingq.com/" target="_blank" rel="noopener">
          LingQ
        </a>
        . It adds a few features I find helpful and looks a little different. It reads books you open as files (EPUB, PDF, Kindle, text and subtitles); Vocab Tracker works on almost any website.
      </p>
      <p class="start-about">HiLight is free and has no account. Your words are kept on your own device, not online.</p>
      <p class="start-about">
        What HiLight can do, and how it compares with LingQ, Readlang and Vocab Tracker:
        <SiteLinks />
      </p>
      <p class="start-about">
        Reading with HiLight? I would like to hear from you, on GitHub.
        <ContactButtons />
      </p>
      <p class="start-about">
        Do you like HiLight? A star on GitHub helps other people find it.
        <StarButton />
      </p>
    </section>
  );
}

/**
 * Saved words and practice need no book; what the app sends. A returning reader has the Practice and Words tiles,
 * so Vocabulary and Practice are not offered here a second time (story DD1); without books there are no tiles,
 * and these are the way in.
 */
function Links({ returning }: { returning: boolean }) {
  return (
    <div class="start-links">
      {!returning && (
        <p class="upload-links">
          <button type="button" class="upload-link" aria-controls="vocab-panel" onClick={() => openVocabulary('all')}>
            Vocabulary
          </button>
          <span aria-hidden="true"> · </span>
          <button type="button" class="upload-link" onClick={() => (modal.value = 'practice')}>
            Practice
          </button>
        </p>
      )}
      <p class="upload-links">
        <button type="button" class="upload-link" onClick={() => openDataPage()}>
          Privacy
        </button>
      </p>
    </div>
  );
}
