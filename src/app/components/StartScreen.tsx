import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { whileWorking } from '../while-working';
import { languagesWithWords, STARTER_ID, type ShelfBook } from '../../vocab/db';
import { languageInProgress } from '../last-book';
import { orderLanguages } from '../language-order';
import { isBeta } from '../language-scores';
import { changeLanguage } from '../later-actions';
import { ContactButtons } from './ContactButtons';
import { StarButton } from './StarButton';
import { SiteLinks } from './SiteLinks';
import { refreshShelf, shelf } from '../shelf';
import { freeBooksUrl, openStarterBook, starterBook, storyCount, type StarterBook } from '../starter-books';
import { ComparedCover, ComparedLine, useComparison, useHoldToShow } from './CoverComparison';
import { comparisonsWanted, urlLoader } from '../compare-books';
import { readerLevels } from '../../levels/config';
import { KNOWN, UNKNOWN } from '../../types';
import { LANGUAGES, appLanguage, bookLeaving, chooseLearningLanguage, language, learningChosenAt, learningLanguage, samplePage, sampleWords, languageName, levels, markLearningAsked, modal, openDataPage, openVocabulary } from '../state';
import { BookCover } from './BookCover';
import { pointsWithMouse, pressWord } from '../input-modality';
import { clickChangesLevel } from '../level-ring';
import { HomeScreenNote } from './HomeScreenMove';
import { openCopies } from '../copies';
import { useKeyDown } from '../use-key-down';
import { InkPill } from './InkPill';
import { Icon } from './Icon';
import { LevelMark } from './LevelMark';
import { Home, HomeBand } from './Home';
import { PLACE_NAMES } from '../place-names';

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
  // Seen from the moment the book's card begins to slide off it, so everything is right by then.
  const inView = !hidden || bookLeaving.value;
  // Back on the start page: the page is about the language of the book in progress (story GS2, findings-practice-sort
  // 1), else the language being learned. A book only opened, not read in yet, leaves it as it was (R16 T6, R17 F4).
  useLayoutEffect(() => {
    if (!inView) return;
    // A language the reader picked under "I am learning" stays until a book is read again after it (R22 hana-3: French
    // picked, and the page went back to the Norwegian book read before).
    const followed = languageInProgress(shelf.peek(), learningChosenAt.peek());
    if (followed !== null) learningLanguage.value = followed;
    // Not while the book is still there: it would change the book's language.
    if (!hidden && language.peek() !== learningLanguage.peek()) void changeLanguage(learningLanguage.peek());
  }, [hidden, inView, languageInProgress(shelf.value, learningChosenAt.value)]);
  useShelfOfOtherTabs(hidden);
  // Back from a book (Start page, closing it): the page opens at its top, not where it was left before (R17 S16).
  const area = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (inView && area.current) area.current.scrollTop = 0;
    comparisonsWanted.value = inView;
  }, [inView]);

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
        {returning ? <Returning onBrowse={onBrowse} /> : <Welcome onBrowse={onBrowse} />}
        <footer class="start-footer">
          <Inspiration />
          <Links returning={returning} />
        </footer>
        {returning ? <HomeBand inView={inView} onBrowse={onBrowse} /> : <StartBand />}
      </div>
    </div>
  );
}

/** Another tab may have opened a book since this page was drawn: the shelf is read again when the reader comes back to it. */
function useShelfOfOtherTabs(hidden: boolean): void {
  useEffect(() => {
    if (hidden) return;
    const whenBack = () => {
      if (document.visibilityState === 'visible') refreshShelf();
    };
    document.addEventListener('visibilitychange', whenBack);
    window.addEventListener('focus', whenBack);
    return () => {
      document.removeEventListener('visibilitychange', whenBack);
      window.removeEventListener('focus', whenBack);
    };
  }, [hidden]);
}

/** For a reader with no books yet: the way back from a backup, what HiLight does in four steps, a first book, and their own file. */
function Welcome({ onBrowse }: { onBrowse(): void }) {
  const starter = starterBook(learningLanguage.value);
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
        <FreeBooks language={learningLanguage.value} />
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
  useKeyDown(!hidden, (event) => {
    if (event.key !== 'Tab' || event.shiftKey || event.defaultPrevented || modal.peek() !== null) return;
    const from = document.activeElement;
    if (from && from !== document.body && from !== document.documentElement) return;
    const main = document.querySelector<HTMLButtonElement>('#upload-area .start-band button');
    if (!main) return;
    event.preventDefault();
    main.focus();
  });
}

/**
 * The start page's bottom band: its one main button, pinned at the foot of the screen in thumb reach, on the desk tone,
 * always in sight while the page scrolls above it (story GS1). It is the last thing on the page, after About HiLight: a
 * pinned band stays at the foot only inside the box it is in, so a band placed above the footer was left behind when the
 * reader scrolled to the footer, and its card, drawn to meet the foot of the screen, ended in a straight cut in the
 * middle of the page (Ane, 18 Dec). A new reader's band starts the free book; a returning reader's goes on with
 * the book open last (last-book.ts).
 */
function StartBand() {
  const starter = starterBook(learningLanguage.value);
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

/**
 * What reading in HiLight is, in four steps (GT4), drawn as one small page with numbered markers (story GS1, Ane's
 * option E): a page of the book (1), an underlined word with its definition (2), a word in its level's mark (3) and
 * word cards (4), then the four steps in words under it with the same numbers. The page is a picture: it keeps its
 * size at every text size, and only the captions grow. Step cards were taken for buttons (findings-places 01-2).
 */
function Steps() {
  const learning = readerLevels(levels.value)[0]?.id ?? KNOWN;
  const page = samplePage(learningLanguage.value);
  const sample = sampleWords(learningLanguage.value);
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

/** Home for a reader with books: their books and words (Home.tsx), another book to start, and the note about the Home Screen. */
function Returning({ onBrowse }: { onBrowse(): void }) {
  return (
    <div class="start-books">
      {isBeta(learningLanguage.value) && <BetaLine />}
      <Home onBrowse={onBrowse} />
      <AnotherBook books={shelf.value} />
      <HomeScreenNote />
    </div>
  );
}

/** Must 4.9: a language whose definitions fall short of the measured rule says so, in one line. */
const BetaLine = () => <p class="start-language-beta">Still in beta, so some definitions may be wrong.</p>;

/** The language being learned, in a sentence (rule A4): a guess from the browser until it is chosen. */
function LanguageQuestion() {
  return (
    <div class="start-language ink-sentence">
      <p class="ink-sentence-text start-language-sentence">
        I am learning <LanguagePill />
      </p>
      {isBeta(learningLanguage.value) && <BetaLine />}
    </div>
  );
}

/** The menu of languages to learn: in a new reader's sentence, and beside Settings once there are books (Header.tsx). */
export function LanguagePill() {
  const choose = (code: string) => {
    markLearningAsked();
    chooseLearningLanguage();
    // The page is about it at once. On a slow connection the switch below waits for the reading app, and the free book
    // of the language before it was opened meanwhile (27 Dec 2026).
    learningLanguage.value = code;
    void changeLanguage(code);
  };
  // The reader's own languages first, the one used last at the top (R23 nina-1).
  const withWords = useLanguagesWithWords();
  const books = shelf.value.map((book) => ({ language: appLanguage(book.language) ?? book.language, openedAt: book.openedAt }));
  const ordered = orderLanguages(LANGUAGES, { books, withWords, current: learningLanguage.value, chosenAt: learningChosenAt.value });
  return (
    <InkPill
      name="Language you are learning"
      question="Which language are you learning?"
      value={learningLanguage.value}
      options={ordered.map((l) => ({ value: l.code, label: l.name, group: l.group, tag: isBeta(l.code) ? 'Beta' : undefined }))}
      onChange={choose}
    />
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
  const lang = learningLanguage.value;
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
          <Icon name="open-book" size={24} />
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
            {PLACE_NAMES.vocabulary}
          </button>
          <span aria-hidden="true"> · </span>
          <button type="button" class="upload-link" onClick={() => (modal.value = 'practice')}>
            {PLACE_NAMES.practice}
          </button>
          <span aria-hidden="true"> · </span>
          <button type="button" class="upload-link" onClick={openCopies}>
            {PLACE_NAMES.copies}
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
