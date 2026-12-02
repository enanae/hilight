import { useEffect, useState } from 'preact/hooks';
import { phrasesVersion, phraseStore } from '../../phrases/store';
import type { ShelfBook } from '../../vocab/db';
import { vocabulary } from '../../vocab/vocabulary';
import { changeLanguage, openShelfBook, removeFromShelf } from '../actions';
import { FEEDBACK_URL } from '../feedback';
import { formatCount } from '../format';
import { dueCount } from '../practice-due';
import { shelf } from '../shelf';
import { freeBooksUrl, openStarterBook, starterBook } from '../starter-books';
import { LANGUAGES, language, languageName, learningAsked, markLearningAsked, modal, openVocabulary, vocabularyVersion } from '../state';
import { ExampleLine } from './ExampleLine';
import { Icon } from './Icon';
import { mockVariant, StartMockup } from './StartMockups';

/**
 * The start screen (plan A6, D1, D6). A new reader gets what HiLight is, a
 * book to start with in the language they are learning, and where the idea
 * comes from. A returning reader gets their recent books and the practice
 * that is due first. A file can be dropped anywhere on it.
 * All text here is placeholder text, for the writer's pass (plan C1).
 */
export function StartScreen({ hidden, onBrowse }: { hidden: boolean; onBrowse(): void }) {
  const [dragOver, setDragOver] = useState(false);
  const variant = mockVariant();
  if (variant && !hidden) return <StartMockup variant={variant} />;
  const returning = shelf.value.length > 0;

  // Only the highlight is the start screen's: the window opens what is dropped (App.tsx).
  return (
    <div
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
        {returning ? <RecentBooks books={shelf.value} /> : <Introduction />}
        <DuePractice />
        <FindABook onBrowse={onBrowse} returning={returning} />
        <Inspiration />
        <Links />
      </div>
    </div>
  );
}

/** What HiLight is, with a line as a book shows it: for a reader with no books yet. */
function Introduction() {
  return (
    <section class="start-section start-intro" aria-labelledby="start-intro-title">
      <h2 id="start-intro-title" class="upload-headline">
        Read books in the language you are learning
      </h2>
      <ExampleLine />
      <p class="upload-lead">
        Words you have not met yet are underlined. Touch a word to see what it means, and mark how well you know it. HiLight remembers your
        words from book to book, and you can practise them.
      </p>
    </section>
  );
}

/** The last few books opened, each reopened where it was left with one tap, or taken off the list. */
function RecentBooks({ books }: { books: readonly ShelfBook[] }) {
  return (
    <section class="start-section" aria-labelledby="start-recent-title">
      <h2 id="start-recent-title" class="start-title">
        Keep reading
      </h2>
      <ul class="start-books">
        {books.map((book) => (
          <li key={book.id} class="start-book">
            <button type="button" class="start-book-open" onClick={() => void openShelfBook(book)}>
              <span class="start-book-title" lang={book.language}>
                {book.title}
              </span>
              <span class="start-book-meta">
                {book.author ? <bdi lang={book.language}>{book.author}</bdi> : null}
                {book.author ? ' · ' : null}
                {languageName(book.language)}
              </span>
            </button>
            <button
              type="button"
              class="icon-btn start-book-remove"
              title="Remove from this list"
              aria-label={`Remove ${book.title} from this list`}
              onClick={() => void removeFromShelf(book.id)}
            >
              <Icon name="close" size={18} />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The practice cards due now in the reader's language; nothing when none are. */
function DuePractice() {
  const lang = language.value;
  vocabularyVersion.value;
  phrasesVersion.value;
  useEffect(() => {
    void vocabulary.load(lang).then(() => vocabularyVersion.value++);
    void phraseStore.load(lang).then(() => phrasesVersion.value++);
  }, [lang]);
  const due = dueCount(lang);
  if (due === 0) return null;
  return (
    <section class="start-section start-practice" aria-labelledby="start-practice-title">
      <h2 id="start-practice-title" class="start-title">
        Practice
      </h2>
      <div class="start-practice-row">
        <p class="start-practice-count">
          {formatCount(due)} {due === 1 ? 'card is' : 'cards are'} due in {languageName(lang)}.
        </p>
        <button type="button" class="btn-secondary" onClick={() => (modal.value = 'practice')}>
          Practise now
        </button>
      </div>
    </section>
  );
}

/**
 * The language being learned, asked once (a guess from the browser until
 * then), the starter book for it, the reader's own file, and a free library.
 */
function FindABook({ onBrowse, returning }: { onBrowse(): void; returning: boolean }) {
  const lang = language.value;
  const starter = starterBook(lang);
  const choose = (code: string) => {
    markLearningAsked();
    void changeLanguage(code);
  };
  return (
    <section class="start-section" aria-labelledby="start-find-title">
      <h2 id="start-find-title" class="start-title">
        {returning ? 'Start another book' : 'Start reading'}
      </h2>
      <div class="start-language">
        <label for="start-language-select" class="start-language-label">
          {learningAsked.value ? 'Language you are learning' : 'Which language are you learning?'}
        </label>
        <select id="start-language-select" class="settings-select" value={lang} onChange={(e) => choose(e.currentTarget.value)}>
          {LANGUAGES.map((l) => (
            <option key={l.code} value={l.code}>
              {l.name}
            </option>
          ))}
        </select>
      </div>
      {starter && (
        <div class="start-starter">
          <p class="start-starter-label">A free book to start with</p>
          <p class="start-starter-title" lang={starter.language}>
            {starter.title}
          </p>
          <p class="start-starter-author">{starter.author}</p>
          <button type="button" class={returning ? 'btn-secondary start-starter-open' : 'btn-primary start-starter-open'} onClick={() => void openStarterBook(starter)}>
            Start with this book
          </button>
        </div>
      )}
      <div class="start-own">
        <button type="button" class={starter ? 'btn-secondary upload-browse' : 'btn-primary upload-browse'} onClick={onBrowse}>
          Open an epub
        </button>
        <p class="upload-drop">or drop a book file anywhere on this page</p>
      </div>
      <p class="upload-gutenberg">
        More free books in {languageName(lang)}:{' '}
        <a href={freeBooksUrl(lang)} target="_blank" rel="noopener">
          Project Gutenberg
        </a>
      </p>
    </section>
  );
}

/** Where the app comes from, in the owner's words. */
function Inspiration() {
  return (
    <section class="start-section" aria-labelledby="start-about-title">
      <h2 id="start-about-title" class="start-title">
        Where HiLight comes from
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
    </section>
  );
}

/** Saved words and practice need no book; what the app sends, and where to write. */
function Links() {
  return (
    <footer class="start-links">
      <p class="upload-links">
        <button type="button" class="upload-link" aria-controls="vocab-panel" onClick={() => openVocabulary('all')}>
          Vocabulary
        </button>
        <span aria-hidden="true"> · </span>
        <button type="button" class="upload-link" onClick={() => (modal.value = 'practice')}>
          Practice
        </button>
      </p>
      <p class="upload-links">
        <button type="button" class="upload-link" onClick={() => (modal.value = 'privacy')}>
          What HiLight sends
        </button>
        <span aria-hidden="true"> · </span>
        <a class="upload-link" href={FEEDBACK_URL} target="_blank" rel="noopener noreferrer">
          Send feedback
        </a>
      </p>
    </footer>
  );
}
