/**
 * MOCKUPS ONLY (not for merging): three directions for the start screen,
 * chosen with localStorage 'hilight-start-variant' = shelf | page | desk.
 * Returning readers are faked with 'hilight-start-mock' = returning.
 */
import { ExampleLine } from './ExampleLine';
import { LevelMark } from './LevelMark';
import { Icon } from './Icon';
import { UNKNOWN } from '../../types';
import { LANGUAGES, language, languageName } from '../state';
import { starterBook } from '../starter-books';
import '../../styles/start-mockups.css';

interface Book {
  title: string;
  author: string;
  lang: string;
  part: number;
  parts: number;
}

const BOOKS: Book[] = [
  { title: 'Marianela', author: 'Benito Pérez Galdós', lang: 'es', part: 4, parts: 11 },
  { title: 'Märchen und Erzählungen für Anfänger', author: 'H. A. Guerber', lang: 'de', part: 2, parts: 18 },
  { title: 'El reloj de la montaña', author: 'Ana Ruiz', lang: 'es', part: 9, parts: 9 },
  { title: 'Contes et légendes', author: 'H. A. Guerber', lang: 'fr', part: 1, parts: 24 },
];

export function mockVariant(): string | null {
  try {
    return localStorage.getItem('hilight-start-variant');
  } catch {
    return null;
  }
}

function mockReturning(): boolean {
  try {
    return localStorage.getItem('hilight-start-mock') === 'returning';
  } catch {
    return false;
  }
}

export function StartMockup({ variant }: { variant: string }) {
  const returning = mockReturning();
  const body =
    variant === 'shelf' ? <Shelf returning={returning} /> : variant === 'page' ? <TitlePage returning={returning} /> : <Desk returning={returning} />;
  return (
    <div id="upload-area" class={`upload-area mock mock-${variant}`}>
      <div class="mock-content">{body}</div>
    </div>
  );
}

/* ---------- shared bits ---------- */

function hue(text: string): number {
  let h = 0;
  for (const c of text) h = (h * 31 + c.codePointAt(0)!) % 360;
  return h;
}

/** A cover drawn from the title: a tinted board, the title in the book face. */
function Cover({ book, size = 'm' }: { book: Pick<Book, 'title' | 'author' | 'lang'>; size?: 's' | 'm' | 'l' }) {
  return (
    <span class={`mock-cover mock-cover-${size}`} style={{ '--h': hue(book.title) }} aria-hidden="true">
      <span class="mock-cover-title" lang={book.lang}>
        {book.title}
      </span>
      <span class="mock-cover-author">{book.author}</span>
    </span>
  );
}

function Progress({ book }: { book: Book }) {
  return (
    <span class="mock-progress">
      <span class="mock-progress-bar">
        <span style={{ width: `${Math.round((book.part / book.parts) * 100)}%` }} />
      </span>
      <span class="mock-progress-text">
        Part {book.part} of {book.parts}
      </span>
    </span>
  );
}

function LanguagePicker({ compact }: { compact?: boolean }) {
  return (
    <label class={compact ? 'mock-lang mock-lang-compact' : 'mock-lang'}>
      <span>{compact ? 'Learning' : 'Which language are you learning?'}</span>
      <select class="settings-select" value={language.value}>
        {LANGUAGES.map((l) => (
          <option key={l.code} value={l.code}>
            {l.name}
          </option>
        ))}
      </select>
    </label>
  );
}

function Footer({ withAbout }: { withAbout?: boolean }) {
  return (
    <footer class="mock-footer">
      {withAbout && (
        <p class="mock-about">
          HiLight is my own little take on <a href="#">Vocab Tracker</a>, a free browser extension that is itself inspired by <a href="#">LingQ</a>.
        </p>
      )}
      <p class="mock-links">
        <span><a href="#">Vocabulary</a> · <a href="#">Practice</a></span> · <span><a href="#">What HiLight sends</a> · <a href="#">Send feedback</a></span>
      </p>
    </footer>
  );
}

function useStarter() {
  const s = starterBook(language.value);
  return s ? { title: s.title, author: s.author, lang: s.language } : { title: 'Ratón Pérez', author: 'Luis Coloma', lang: 'es' };
}

/* ---------- A. Shelf ---------- */

function Shelf({ returning }: { returning: boolean }) {
  const starter = useStarter();
  if (!returning) {
    return (
      <>
        <h2 class="mock-a-headline">Read books in the language you are learning</h2>
        <p class="mock-a-lead">Tap any word to see what it means and mark how well you know it. HiLight remembers your words from book to book.</p>
        <div class="mock-a-example">
          <ExampleLine />
        </div>
        <div class="mock-a-section-head">
          <h3 class="mock-h">A book to start with</h3>
          <LanguagePicker compact />
        </div>
        <div class="mock-a-feature">
          <Cover book={starter} size="l" />
          <div class="mock-a-feature-text">
            <p class="mock-book-title" lang={starter.lang}>
              {starter.title}
            </p>
            <p class="mock-book-meta">{starter.author}</p>
            <p class="mock-book-note">Free, public domain</p>
            <button type="button" class="btn-primary">
              Start reading
            </button>
          </div>
        </div>
        <div class="mock-a-own">
          <button type="button" class="btn-secondary">
            Open an epub
          </button>
          <a href="#">More free books in {languageName(starter.lang)}</a>
        </div>
        <Footer withAbout />
      </>
    );
  }
  const current = BOOKS[0]!;
  const rest = BOOKS.slice(1);
  return (
    <>
      <h3 class="mock-h">Keep reading</h3>
      <div class="mock-a-feature mock-a-current">
        <Cover book={current} size="l" />
        <div class="mock-a-feature-text">
          <p class="mock-book-title" lang={current.lang}>
            {current.title}
          </p>
          <p class="mock-book-meta">{current.author}</p>
          <Progress book={current} />
          <button type="button" class="btn-primary">
            Continue
          </button>
        </div>
      </div>
      <a class="mock-a-due" href="#">
        <Icon name="practice" size={20} />
        <span>
          <strong>12 cards</strong> due in Spanish
        </span>
        <span class="mock-a-due-go">Practise</span>
      </a>
      <div class="mock-a-section-head">
        <h3 class="mock-h">Your books</h3>
      </div>
      <ul class="mock-a-row">
        {rest.map((b) => (
          <li key={b.title}>
            <button type="button" class="mock-a-tile">
              <Cover book={b} size="m" />
              <span class="mock-a-tile-meta">
                {b.part === b.parts ? 'Finished' : `Part ${b.part} of ${b.parts}`}
              </span>
            </button>
          </li>
        ))}
        <li>
          <button type="button" class="mock-a-tile mock-a-add">
            <span class="mock-cover mock-cover-m mock-cover-add">
              <span aria-hidden="true">+</span>
              <span>Open an epub</span>
            </span>
          </button>
        </li>
      </ul>
      <div class="mock-a-section-head">
        <h3 class="mock-h">Another book in Spanish</h3>
      </div>
      <div class="mock-a-small">
        <Cover book={starter} size="s" />
        <div>
          <p class="mock-book-title-s">{starter.title}</p>
          <p class="mock-book-meta">{starter.author} · free</p>
        </div>
        <button type="button" class="btn-secondary">
          Start
        </button>
      </div>
      <Footer withAbout />
    </>
  );
}

/* ---------- B. Title page ---------- */

function TitlePage({ returning }: { returning: boolean }) {
  const starter = useStarter();
  if (!returning) {
    return (
      <>
        <p class="mock-b-kicker">HiLight</p>
        <h2 class="mock-b-headline">Read books in the language you are learning</h2>
        <div class="mock-b-ornament" aria-hidden="true" />
        <p class="mock-b-example" lang="es">
          La mañana era <LevelMark level={UNKNOWN}>gris</LevelMark> y la <LevelMark level={1}>calle</LevelMark> estaba casi{' '}
          <LevelMark level={UNKNOWN}>vacía</LevelMark>.
        </p>
        <p class="mock-b-caption">
          New words are underlined. Tap one to see what it means, and mark how well you know it. HiLight remembers your words from book to book.
        </p>
        <div class="mock-b-actions">
          <LanguagePicker compact />
          <button type="button" class="btn-primary mock-wide">
            Start with <i lang={starter.lang}>{starter.title}</i>
          </button>
          <p class="mock-b-or">
            or <a href="#">open your own epub</a>
          </p>
        </div>
        <Footer withAbout />
      </>
    );
  }
  const current = BOOKS[0]!;
  const rest = BOOKS.slice(1);
  return (
    <>
      <p class="mock-b-kicker">You were reading</p>
      <h2 class="mock-b-title" lang={current.lang}>
        {current.title}
      </h2>
      <p class="mock-b-author">{current.author}</p>
      <p class="mock-b-where">Part 4 of 11</p>
      <div class="mock-b-actions">
        <button type="button" class="btn-primary mock-wide">
          Continue reading
        </button>
        <p class="mock-b-or">
          <a href="#">Practise 12 cards</a> that are due
        </p>
      </div>
      <div class="mock-b-ornament" aria-hidden="true" />
      <ul class="mock-b-list">
        {rest.map((b) => (
          <li key={b.title}>
            <button type="button">
              <span class="mock-b-list-title" lang={b.lang}>
                {b.title}
              </span>
              <span class="mock-b-list-meta">
                {b.author} · {b.part === b.parts ? 'finished' : `part ${b.part} of ${b.parts}`}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <p class="mock-b-or mock-b-more">
        <a href="#">Open an epub</a> · <a href="#">A free book in Spanish</a>
      </p>
      <Footer withAbout />
    </>
  );
}

/* ---------- C. Desk ---------- */

function WordCounts() {
  return (
    <div class="mock-c-counts">
      <span>
        <b>214</b> <LevelMark level={UNKNOWN}>unknown</LevelMark>
      </span>
      <span>
        <b>38</b> <LevelMark level={1}>learning</LevelMark>
      </span>
      <span>
        <b>1,020</b> known
      </span>
    </div>
  );
}

function Desk({ returning }: { returning: boolean }) {
  const starter = useStarter();
  if (!returning) {
    return (
      <>
        <h2 class="mock-c-headline">Read books in the language you are learning</h2>
        <ol class="mock-c-steps">
          <li class="mock-tile">
            <span class="mock-c-num">1</span>
            <p class="mock-c-step-title">Open a book</p>
            <p class="mock-c-step-text">Any epub, or a free one below.</p>
          </li>
          <li class="mock-tile">
            <span class="mock-c-num">2</span>
            <p class="mock-c-step-title">Tap a word</p>
            <p class="mock-c-step-text">
              See what <LevelMark level={UNKNOWN}>vacía</LevelMark> means.
            </p>
          </li>
          <li class="mock-tile">
            <span class="mock-c-num">3</span>
            <p class="mock-c-step-title">Mark it</p>
            <p class="mock-c-step-text">
              <LevelMark level={1}>Learning</LevelMark> or known. Practise later.
            </p>
          </li>
        </ol>
        <div class="mock-tile mock-c-start">
          <LanguagePicker />
          <div class="mock-c-start-book">
            <Cover book={starter} size="m" />
            <div>
              <p class="mock-c-label">A free book to start with</p>
              <p class="mock-book-title" lang={starter.lang}>
                {starter.title}
              </p>
              <p class="mock-book-meta">{starter.author}</p>
            </div>
          </div>
          <button type="button" class="btn-primary mock-wide">
            Start reading
          </button>
        </div>
        <div class="mock-tile mock-c-own">
          <div>
            <p class="mock-c-step-title">Have your own book?</p>
            <p class="mock-c-step-text">Open an epub file, or drop it here.</p>
          </div>
          <button type="button" class="btn-secondary">
            Open an epub
          </button>
        </div>
        <Footer withAbout />
      </>
    );
  }
  const current = BOOKS[0]!;
  const rest = BOOKS.slice(1);
  return (
    <>
      <div class="mock-tile mock-c-current">
        <Cover book={current} size="m" />
        <div class="mock-c-current-text">
          <p class="mock-c-label">Keep reading</p>
          <p class="mock-book-title" lang={current.lang}>
            {current.title}
          </p>
          <Progress book={current} />
        </div>
        <button type="button" class="btn-primary mock-wide">
          Continue
        </button>
      </div>
      <div class="mock-c-pair">
        <button type="button" class="mock-tile mock-c-stat">
          <p class="mock-c-label">Practice</p>
          <p class="mock-c-big">12</p>
          <p class="mock-c-step-text">cards due</p>
        </button>
        <button type="button" class="mock-tile mock-c-stat">
          <p class="mock-c-label">Words in Spanish</p>
          <WordCounts />
        </button>
      </div>
      <div class="mock-tile mock-c-books">
        <p class="mock-c-label">Your books</p>
        <ul>
          {rest.map((b) => (
            <li key={b.title}>
              <Cover book={b} size="s" />
              <span>
                <span class="mock-book-title-s" lang={b.lang}>
                  {b.title}
                </span>
                <span class="mock-book-meta">{b.part === b.parts ? 'Finished' : `Part ${b.part} of ${b.parts}`}</span>
              </span>
              <Icon name="chevron-right" size={18} />
            </li>
          ))}
        </ul>
        <div class="mock-c-books-actions">
          <button type="button" class="btn-secondary">
            Open an epub
          </button>
          <button type="button" class="btn-secondary">
            Free books
          </button>
        </div>
      </div>
      <Footer withAbout />
    </>
  );
}
