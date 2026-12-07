import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { displayLevel, type LevelConfig } from '../../levels/config';
import type { Level, WordLevel } from '../../types';
import { percentOf } from '../percent';
import { shelfReadText } from '../shelf';
import { phrasesVersion, phraseStore } from '../../phrases/store';
import { shelfProgress, type ShelfBook } from '../../vocab/db';
import { vocabulary } from '../../vocab/vocabulary';
import { changeLanguage, openShelfBook, removeFromShelf } from '../actions';
import { ContactButtons } from './ContactButtons';
import { SiteLinks } from './SiteLinks';
import { formatCount } from '../format';
import { openOnShelf, removedFromShelf, shelf, shelfOfLanguages } from '../shelf';
import { freeBooksUrl, openStarterBook, starterBook, type StarterBook } from '../starter-books';
import { ComparisonLine, ComparisonNote, useComparison, useHoldToShow } from './CoverComparison';
import { currentBookOf, notStarted, shelfLoader, urlLoader, wordsReady } from '../compare-books';
import { readerLevels } from '../../levels/config';
import { KNOWN, UNKNOWN } from '../../types';
import { LANGUAGES, language, learningLanguage, sampleWords, languageName, levels, markLearningAsked, messageAt, modal, openDataPage, openVocabulary, undoInPlace, vocabularyVersion } from '../state';
import { BookCover } from './BookCover';
import { pressWord } from '../input-modality';
import { HomeScreenNote } from './HomeScreenMove';
import { changesSinceBackup, copySavedVersion, lastCopySaved } from '../backup-reminder';
import { openCopies, openCopyFile } from '../copies';
import { deviceHere } from '../device-kind';
import { InkPill } from './InkPill';
import { Icon } from './Icon';
import { LevelMark, levelWord } from './LevelMark';

/**
 * The start screen (plan A6, D1, D6), as a desk of tiles. A new reader gets
 * what HiLight does, in a sentence and three steps, one book to start with in the language
 * they are learning, and their own file. A returning reader gets the book
 * they read last with one button to go on, the practice due, their saved
 * words at each level, and their other recent books. Both end with where
 * the idea comes from. A file can be dropped anywhere on it.
 * All text here is placeholder text, for the writer's pass (plan C1).
 */
export function StartScreen({ hidden, onBrowse }: { hidden: boolean; onBrowse(): void }) {
  const [dragOver, setDragOver] = useState(false);
  const returning = shelf.value.length > 0;
  // Back on the start page after a book in another language: the page is about the language being learned again.
  useEffect(() => {
    if (!hidden && language.peek() !== learningLanguage.peek()) void changeLanguage(learningLanguage.peek());
  }, [hidden]);
  // Back from a book (More books, closing it): the page opens at its top, not where it was left before (R17 S16).
  const area = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!hidden && area.current) area.current.scrollTop = 0;
  }, [hidden]);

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
        {returning ? <Returning books={shelf.value} onBrowse={onBrowse} /> : <Welcome onBrowse={onBrowse} />}
        <footer class="start-footer">
          <Inspiration />
          <Links returning={returning} />
        </footer>
      </div>
    </div>
  );
}

/** For a reader with no books yet: what HiLight does in three steps, a first book, and their own file. */
function Welcome({ onBrowse }: { onBrowse(): void }) {
  const starter = starterBook(language.value);
  return (
    <>
      <section class="start-intro" aria-labelledby="start-intro-title">
        <h2 id="start-intro-title" class="upload-headline">
          Read epub books in the language you are learning
        </h2>
        <p class="upload-lead">
          Words you have not seen yet are underlined. See what any word means and mark how well you know it. HiLight remembers your
          words across every book so you can practise them later.
        </p>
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
            </div>
          </div>
        )}
        {starter && (
          <button type="button" class="btn-primary start-wide" onClick={() => void openStarterBook(starter)}>
            Start with this book
            <Icon name="chevron-right" class="btn-arrow" />
          </button>
        )}
        <FreeBooks language={language.value} />
      </section>
      <section class="start-tile start-own" aria-labelledby="start-own-title">
        <div>
          <h2 id="start-own-title" class="start-tile-title">
            Have your own book?
          </h2>
          <p class="start-tile-text">
            Open an epub file<span class="upload-drop">, or drop it anywhere on this page</span>.
          </p>
        </div>
        {/* One main button per screen (round B, S1): the free book's Start when there is one. */}
        <button type="button" class={`${starter ? 'btn-secondary' : 'btn-primary'} upload-browse`} onClick={onBrowse}>
          Open an epub
          <Icon name="chevron-right" class="btn-arrow" />
        </button>
      </section>
      <BringWordsBack />
    </>
  );
}

/**
 * A way back from an empty start (story KW7): on a first visit, or after the browser's data was cleared, the reader who
 * saved a copy can bring their words back beside starting fresh. The last line answers the belief most new readers
 * held, that their words were kept in an account.
 */
function BringWordsBack() {
  const input = useRef<HTMLInputElement>(null);
  const open = async (field: HTMLInputElement) => {
    const file = field.files?.[0];
    field.value = '';
    if (file) await openCopyFile(file, changeLanguage);
  };
  return (
    <section class="start-tile start-own start-back" aria-labelledby="start-back-title">
      <div>
        <h2 id="start-back-title" class="start-tile-title">
          Used HiLight before?
        </h2>
        <p class="start-tile-text">Your words are kept on each device separately. If you made a backup, restore it here.</p>
      </div>
      <button type="button" class="btn-secondary upload-browse" onClick={() => input.current?.click()}>
        Restore from backup
        <Icon name="chevron-right" class="btn-arrow" />
      </button>
      <input ref={input} type="file" class="backup-open-input" aria-label="Choose a backup file" accept=".json" hidden onChange={(e) => void open(e.currentTarget)} />
      <p class="start-tile-text start-back-note">
        Your words stay on this device only. HiLight has no account. Closing tabs does not clear them; clearing the browser’s website data does.
      </p>
    </section>
  );
}

/** What reading in HiLight is, in three steps, each with what the book shows. */
function Steps() {
  const learning = readerLevels(levels.value)[0]?.id ?? KNOWN;
  const sample = sampleWords(language.value);
  const [newWord, learnedWord] = sample.words;
  return (
    <ol class="start-steps">
      <li class="start-tile start-step">
        <p class="start-tile-title">Open a book</p>
        <Icon name="open-book" size={22} class="start-step-picture" />
      </li>
      <li class="start-tile start-step">
        <p class="start-tile-title">{pressWord()} a word</p>
        <p class="start-step-picture start-step-word" lang={sample.lang} dir={sample.dir}>
          <LevelMark level={UNKNOWN}>{newWord}</LevelMark>
        </p>
      </li>
      <li class="start-tile start-step">
        <p class="start-tile-title">Mark how well you know it</p>
        <p class="start-step-picture start-step-word" lang={sample.lang} dir={sample.dir}>
          <LevelMark level={learning}>{learnedWord}</LevelMark>
        </p>
      </li>
    </ol>
  );
}

/** The language being learned, in a sentence with an ink pill (rule A4): a guess from the browser until it is chosen. */
function LanguageQuestion() {
  const choose = (code: string) => {
    markLearningAsked();
    void changeLanguage(code);
  };
  return (
    <div class="start-language ink-sentence">
      <p class="ink-sentence-text start-language-sentence">
        I am learning{' '}
        <InkPill
          name="Language you are learning"
          question="Which language are you learning?"
          value={language.value}
          options={LANGUAGES.map((l) => ({ value: l.code, label: l.name }))}
          onChange={choose}
        />
      </p>
    </div>
  );
}

function FreeBooks({ language: lang }: { language: string }) {
  return (
    <p class="upload-gutenberg">
      Find more free books in {languageName(lang)}:{' '}
      <a class="btn-secondary btn-small link-button" href={freeBooksUrl(lang)} target="_blank" rel="noopener">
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
function Returning({ books, onBrowse }: { books: readonly ShelfBook[]; onBrowse(): void }) {
  const [current, ...shown] = books;
  if (!current) return null;
  useLanguageLoaded();
  // A book just removed keeps a row where it was, saying so with Undo, until the reader's next step (MA4). The book
  // that was read last is the first row of Your books then.
  const removed = removedFromShelf.value;
  const removedRow = removed && messageAt('shelf-row', removed.book.id) && !books.some((book) => book.id === removed.book.id) ? removed : null;
  const others: Array<ShelfBook | RemovedRow> = [...shown];
  if (removedRow) others.splice(Math.min(Math.max(removedRow.index - 1, 0), others.length), 0, { removed: removedRow.book });
  return (
    <div class="start-books">
      <CurrentBook book={current} />
      <div class="start-pair">
        <PracticeTile />
        <WordsTile />
      </div>
      <CopiesLine />
      {others.length > 0 && (
        <section class="start-tile start-recent" aria-labelledby="start-recent-title">
          <h2 id="start-recent-title" class="start-label">
            Your books
          </h2>
          <ul class="start-recent-list">
            {others.map((row) =>
              'removed' in row ? <RemovedBook key={row.removed.id} book={row.removed} /> : <RecentBook key={row.id} book={row} />,
            )}
          </ul>
          {comparedRows(others) && <ComparisonNote />}
        </section>
      )}
      <AnotherBook books={books} onBrowse={onBrowse} />
      <HomeScreenNote />
    </div>
  );
}

/** The book read last: its cover, how far the reader is, and Continue. */
function CurrentBook({ book }: { book: ShelfBook }) {
  return (
    <section class="start-tile start-book start-current" aria-labelledby="start-current-title">
      <BookCover title={book.title} author={book.author} language={book.language} size="medium" />
      <div class="start-current-text">
        <h2 id="start-current-title" class="start-label">
          Keep reading
        </h2>
        <p class="start-book-name start-book-title" lang={book.language}>
          {book.title}
        </p>
        <p class="start-book-meta">
          {book.author ? <bdi lang={book.language}>{book.author}</bdi> : null}
          {book.author ? ' · ' : null}
          {languageName(book.language)}
        </p>
        <Progress book={book} />
      </div>
      <button type="button" class="btn-primary start-wide" onClick={() => void openShelfBook(book)}>
        Continue
      </button>
      <RemoveButton book={book} />
    </section>
  );
}

/** "15% read" and a bar, for a book whose place in it is known; the same share the footline gives. */
function Progress({ book }: { book: ShelfBook }) {
  if (!placeKnown(book)) return null;
  return (
    <div class="start-progress">
      <span class="start-progress-bar" aria-hidden="true">
        <span style={{ width: `${percentOf(shelfProgress(book))}%` }} />
      </span>
      <span class="start-progress-text">{howFar(book)}</span>
    </div>
  );
}

function placeKnown(book: ShelfBook): boolean {
  return book.progress !== undefined || Boolean(book.sectionCount);
}

/** "15% read", "Finished", or the book's language when how far is not known. */
function howFar(book: ShelfBook): string {
  if (!placeKnown(book)) return languageName(book.language);
  return shelfReadText(book);
}

/** Whether a row of Your books says how it compares with the book being read (PG6). */
function comparedRows(rows: ReadonlyArray<ShelfBook | RemovedRow>): boolean {
  const current = currentBookOf(shelf.value, language.value);
  if (!current || !(wordsReady(`shelf:${current.id}`) || openOnShelf.value?.id === current.id)) return false;
  return rows.some((row) => !('removed' in row) && row.id !== current.id && row.language === language.value && notStarted(row) && wordsReady(`shelf:${row.id}`));
}

/** One of the other recent books, as a row: the whole row opens it where it was left. One not started yet says how it compares with the book being read (PG6). */
function RecentBook({ book }: { book: ShelfBook }) {
  const fresh = notStarted(book) && book.language === language.value;
  const compared = useComparison(`shelf:${book.id}`, shelfLoader(book), fresh && book.id !== currentBookOf(shelf.value, language.value)?.id);
  const { shown, handlers } = useHoldToShow();
  return (
    <li class="start-book start-recent-book">
      <button type="button" class="start-recent-open" onClick={() => void openShelfBook(book)} {...(compared ? handlers : {})}>
        <BookCover title={book.title} author="" language={book.language} size="small" />
        <span class="start-recent-text">
          <span class="start-book-name start-book-title" lang={book.language}>
            {book.title}
          </span>
          <span class="start-book-meta">
            {howFar(book)}
            {placeKnown(book) && shelfOfLanguages.value ? ` · ${languageName(book.language)}` : null}
          </span>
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
      onClick={() => void removeFromShelf(book.id)}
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

/** Practice, with no count of cards waiting (practice design rule 2, no guilt pile); the tile opens it. */
function PracticeTile() {
  return (
    <button type="button" class="start-tile start-stat" onClick={() => (modal.value = 'practice')}>
      <span class="start-label">Practice</span>
      <span class="start-tile-text">A few minutes with your saved words</span>
    </button>
  );
}

/**
 * How many words the reader has saved at each level, counted as Vocabulary counts its rows (RK5): each word once,
 * its forms under its dictionary form, at the level it shows.
 */
function savedWordsByLevel(lang: string, config: LevelConfig, saved: readonly WordLevel[]): Map<Level, number> {
  const levelOf = new Map<string, Level>();
  for (const w of saved) {
    const key = vocabulary.levelWord(lang, w.word);
    if (!levelOf.has(key)) levelOf.set(key, displayLevel(config, vocabulary.level(lang, key)));
  }
  const tally = new Map<Level, number>();
  for (const level of levelOf.values()) tally.set(level, (tally.get(level) ?? 0) + 1);
  return tally;
}

/** How many words the reader has saved at each level in their language; the tile opens Vocabulary. */
function WordsTile() {
  const lang = language.value;
  const config = levels.value;
  vocabularyVersion.value;
  const saved = vocabulary.saved(lang);
  const shown = config.filter((level) => level.id !== UNKNOWN);
  const byLevel = savedWordsByLevel(lang, config, saved);
  return (
    <button type="button" class="start-tile start-stat start-words" aria-controls="vocab-panel" onClick={() => openVocabulary('all')}>
      <span class="start-label">Words in {languageName(lang)}</span>
      {saved.length === 0 ? (
        <span class="start-tile-text">No saved words yet.</span>
      ) : (
        <span class="start-words-rows">
          {shown.map((level) => (
            <span key={level.id} class="start-words-row">
              <span class="start-words-count">{formatCount(byLevel.get(level.id) ?? 0)}</span>
              <LevelMark level={level.id}>{levelWord(config, level.id)}</LevelMark>
            </span>
          ))}
        </span>
      )}
    </button>
  );
}

/**
 * When a copy of the words was last saved, where the reader already looks (story KW6): "Last copy saved 9 days ago. 46
 * words changed since." It opens Copies of your words. No coloured dot: readers took one for a level's colour.
 */
function CopiesLine() {
  void vocabularyVersion.value;
  void copySavedVersion.value;
  const saved = lastCopySaved();
  const changed = changesSinceBackup();
  const text =
    saved === undefined
      ? `No backup yet. Your words are only on ${deviceHere()}.`
      : `Last backup ${daysAgo(saved)}. ${changed === 0 ? 'No words changed since.' : `${formatCount(changed)} ${changed === 1 ? 'word' : 'words'} changed since.`}`;
  return (
    <button type="button" class="start-tile start-stat start-copies" onClick={openCopies}>
      <span class="start-label">Backups</span>
      <span class="start-tile-text">{text}</span>
    </button>
  );
}

/** "today", "yesterday", "9 days ago". */
export function daysAgo(at: number, now = Date.now()): string {
  const day = (t: number) => {
    const d = new Date(t);
    return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000;
  };
  const days = Math.max(0, Math.round(day(now) - day(at)));
  return days === 0 ? 'today' : days === 1 ? 'yesterday' : `${formatCount(days)} days ago`;
}

/** The free book of the language, not opened yet: its cover, and how it compares with the book being read (PG6). */
function StarterCompared({ starter }: { starter: StarterBook }) {
  const compared = useComparison(`starter:${starter.file}`, urlLoader(`${import.meta.env.BASE_URL}starters/${starter.file}`, starter.file));
  const { shown, handlers } = useHoldToShow();
  return (
    <>
      <div class="start-starter" {...(compared ? handlers : {})}>
        <BookCover title={starter.title} author={starter.author} language={starter.language} size="small" />
        <div class="start-starter-text">
          <p class="start-book-name" lang={starter.language}>
            {starter.title}
          </p>
          <p class="start-book-meta">{starter.author} · free</p>
          <ComparisonLine compared={compared} shown={shown} />
        </div>
      </div>
      {compared && <ComparisonNote />}
    </>
  );
}

/** For a returning reader: the language, the starter book when it is not on the shelf yet, their own file and a free library. */
function AnotherBook({ books, onBrowse }: { books: readonly ShelfBook[]; onBrowse(): void }) {
  const lang = language.value;
  const starter = starterBook(lang);
  const showStarter = starter && !books.some((book) => book.name === starter.file);
  return (
    <section class="start-tile start-another" aria-labelledby="start-find-title">
      <h2 id="start-find-title" class="start-label">
        Start another book
      </h2>
      <LanguageQuestion />
      {showStarter && <StarterCompared starter={starter} />}
      {/* Continue is this screen's one main button (round B, S1): a new book is an ordinary one. */}
      <div class="start-another-actions">
        {showStarter && (
          <button type="button" class="btn-secondary" onClick={() => void openStarterBook(starter)}>
            Start with this book
            <Icon name="chevron-right" class="btn-arrow" />
          </button>
        )}
        <button type="button" class="btn-secondary upload-browse" onClick={onBrowse}>
          Open an epub
          <Icon name="chevron-right" class="btn-arrow" />
        </button>
      </div>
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
        . It adds a few features I find helpful and looks a little different. It only reads epub books; Vocab Tracker works on almost any website.
      </p>
      <p class="start-about">
        What HiLight can do, and how it compares with LingQ, Readlang and Vocab Tracker:
        <SiteLinks />
      </p>
      <p class="start-about">
        Reading with HiLight? I would like to hear from you, on GitHub.
        <ContactButtons />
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
          Privacy & data
        </button>
      </p>
    </div>
  );
}
