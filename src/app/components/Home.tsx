/**
 * Home for a reader with books (Ane, 29 Dec 2026, numbers 2 and 23): the book being read in a card, with the text of the
 * page where they stopped; their other books as covers; then their backups and their words. At the foot, in the thumb's
 * reach, are the two things done most days: on with the book, and today's words. The whole list of books, where one is
 * removed, is a page of its own (HomeBooks.tsx).
 */
import type { JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { phrasesVersion, phraseStore } from '../../phrases/store';
import { loadPractice } from '../../practice/store';
import type { ShelfBook } from '../../vocab/db';
import { vocabulary } from '../../vocab/vocabulary';
import { changesSinceBackup, copySavedVersion, lastCopySaved, savedChanges } from '../backup-tally';
import { deletesAfterSevenDays, homeSentence, MUCH_TO_LOSE, riskClues } from '../backup-risk';
import { COPY_MESSAGE, openCopies } from '../copies';
import { bookToContinue } from '../last-book';
import { openShelfBook } from '../later-actions';
import { CHOOSE_WORDS, PASTE_PLACE_NAME, PLACE_NAMES } from '../place-names';
import { practiseLabel } from '../practice-round';
import { DONE_FOR_TODAY, practiceToday } from '../practice-today';
import { howFar, shelf, shelfFinished, shelfOfLanguages } from '../shelf';
import { language, languageName, learningChosenAt, learningLanguage, modal, openPracticeRound, openVocabulary, panel, positionsOf, vocabularyVersion } from '../state';
import { whileWorking } from '../while-working';
import { BookCover, coverHue } from './BookCover';
import { Icon, type IconName } from './Icon';
import { PlacedMessage } from './PlacedMessage';

/** The book Continue reading opens; null when there is none in the language picked, or the last one is finished. */
function bookToRead(): ShelfBook | null {
  const book = bookToContinue(shelf.value, learningLanguage.value, learningChosenAt.value);
  return book === null || shelfFinished(book) ? null : book;
}

export function Home({ onBrowse }: { onBrowse(): void }): JSX.Element {
  useLanguageLoaded();
  const books = shelf.value;
  const reading = bookToRead();
  const first = reading ?? bookToContinue(books, learningLanguage.value, learningChosenAt.value) ?? books[0]!;
  return (
    <div class="home">
      <div class="home-head">
        <h2 class="start-group-title">Recent books</h2>
        <button type="button" class="btn btn-secondary btn-small" aria-label="See all books" onClick={() => (modal.value = 'books')}>
          See all
        </button>
      </div>
      <FirstBook book={first} />
      <ul class="home-covers">
        {books
          .filter((book) => book !== first)
          .map((book) => (
            <li key={book.id}>
              <button type="button" class="home-cover" onClick={whileWorking(() => openShelfBook(book))}>
                <BookCover title={book.title} author="" language={book.language} size="medium" titleClass="start-book-title" languageName={shelfOfLanguages.value ? languageName(book.language) : undefined} />
                <small>{howFar(book)}</small>
              </button>
            </li>
          ))}
        {/* Offered once: in the band when there is no book to go on with. */}
        {reading && <AddTile icon="add-book" label="Open a book" class="upload-browse" onClick={onBrowse} />}
        <AddTile icon="paste" label={PASTE_PLACE_NAME} onClick={() => (modal.value = 'paste')} />
      </ul>
      <Rows />
    </div>
  );
}

/** The book being read, with a strip of its cover's colour at the side. The whole card opens it. */
function FirstBook({ book }: { book: ShelfBook }): JSX.Element {
  // A book last read before the page's text was kept has the start of its sentence, which finds its place (editions.ts).
  const text = book.pageText ?? positionsOf(book.id)[0]?.sentence;
  return (
    <button type="button" class="home-first" style={{ '--cover-hue': coverHue(book.title) }} onClick={whileWorking(() => openShelfBook(book))}>
      <span class="home-first-title start-book-title" lang={book.language}>
        {book.title}
      </span>
      <span class="start-book-meta">{howFar(book)}</span>
      {text && (
        <span class="home-first-text" lang={book.language} dir="auto">
          {text}
        </span>
      )}
    </button>
  );
}

function AddTile({ icon, label, class: extra = '', onClick }: { icon: IconName; label: string; class?: string; onClick(): void }): JSX.Element {
  return (
    <li>
      <button type="button" class={`home-cover home-add ${extra}`} onClick={onClick}>
        <span class="home-add-tile">
          <Icon name={icon} size={28} />
        </span>
        <small>{label}</small>
      </button>
    </li>
  );
}

/** The reader's backups and words. Backups stands first until there is one, and keeps the place it had when Home was opened. */
function Rows(): JSX.Element {
  const [backupsFirst] = useState(() => lastCopySaved() === undefined);
  return (
    <nav class="start-group-card" aria-label="Your words">
      {backupsFirst && <BackupsRow />}
      <PlaceRow icon="vocabulary" label={PLACE_NAMES.vocabulary} controls="vocab-panel" onClick={() => openVocabulary('all')} />
      <PlaceRow icon="practice" label={CHOOSE_WORDS} onClick={() => (modal.value = 'practice')} />
      {!backupsFirst && <BackupsRow />}
    </nav>
  );
}

function PlaceRow({ icon, label, controls, onClick }: { icon: IconName; label: string; controls?: string; onClick(): void }): JSX.Element {
  return (
    <button type="button" class="start-row" aria-controls={controls} onClick={onClick}>
      <Icon name={icon} size={24} />
      <span class="start-row-label">{label}</span>
      <Icon name="chevron-right" class="row-go" />
    </button>
  );
}

/**
 * The state of the reader's backups in a sentence (homeSentence), with Back up now beside it while there is none. In
 * red, with the button, from MUCH_TO_LOSE changes, only where the browser deletes them after seven days without a visit
 * (Ane, 15 Dec). No coloured dot: readers took one for a level's colour.
 */
function BackupsRow(): JSX.Element {
  void vocabularyVersion.value;
  void copySavedVersion.value;
  const saved = lastCopySaved();
  const atRisk = changesSinceBackup() >= MUCH_TO_LOSE && deletesAfterSevenDays(riskClues());
  const save = whileWorking(() => import('../backup').then((m) => m.saveCopy(COPY_MESSAGE)));
  return (
    <div class={`home-backups${atRisk ? ' home-backups-risk' : ''}`}>
      <button type="button" class="start-row" onClick={openCopies}>
        <Icon name={atRisk ? 'alert' : 'back-up'} size={24} />
        <span class="start-row-label">
          {PLACE_NAMES.copies}
          <small>{homeSentence(atRisk, saved, savedChanges())}</small>
        </span>
        {saved !== undefined && !atRisk && <Icon name="chevron-right" class="row-go" />}
      </button>
      {(saved === undefined || atRisk) && (
        <button type="button" class="btn btn-secondary btn-small" onClick={save}>
          Back up now
        </button>
      )}
      <PlacedMessage place="copies" itemKey={COPY_MESSAGE.key} class="home-backups-message" />
    </div>
  );
}

/**
 * The two large buttons at the foot. With no book to go on with (the last one is finished, or there is none in the
 * language just picked), the first offers the next book: "Choose your next book" at a book's end leads here, and the
 * button used to open the finished book again (first-hour readers, 25 Dec 2026).
 */
export function HomeBand({ hidden, onBrowse }: { hidden: boolean; onBrowse(): void }): JSX.Element {
  const book = bookToRead();
  const label = book ? 'Continue reading' : 'Open a book';
  return (
    <div class="start-band home-band">
      <button type="button" class="btn-primary home-go" aria-label={label} aria-describedby={book ? 'home-go-title' : undefined} onClick={book ? whileWorking(() => openShelfBook(book)) : onBrowse}>
        <b>{label}</b>
        {book && <span id="home-go-title" lang={book.language}>{book.title}</span>}
      </button>
      {/* What is left for today goes through all the saved words: not while a book covers the page. */}
      {!hidden && <PractiseButton />}
    </div>
  );
}

/**
 * One round (practice-round.ts): the words and phrases due, or the new ones from the reader's reading, never the size of
 * the whole pile. It starts at once. With nothing left for today it says so, and opens Practice.
 */
function PractiseButton(): JSX.Element {
  // Not read yet when a book was opened at the start (main.tsx).
  useEffect(() => void loadPractice(), []);
  // Counted again when the words or the phrases are read, and when Practice closes: an answer changes a record in place,
  // and Home went on offering "the 3 new words" just reviewed (interviews, 24 Dec 2026).
  void [vocabularyVersion.value, phrasesVersion.value, panel.value, modal.value];
  const { round, words, phrases, done } = practiceToday(language.value);
  const nothingToSay = done ? DONE_FOR_TODAY : PLACE_NAMES.practice;
  return (
    <button type="button" class="home-practise" onClick={() => (round.length > 0 ? openPracticeRound(round, 'home') : (modal.value = 'practice'))}>
      {done && <Icon name="practice-done" size={22} />}
      <b>{round.length > 0 ? practiseLabel(round, words + phrases > 0) : nothingToSay}</b>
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

