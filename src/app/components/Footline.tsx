/**
 * The footline and the desk (stories R2 and R3): one thin line at the bottom of the reading screen in place of the
 * toolbar and the bottom bar. It shows where the reader is (the chapter and what the reader chose to see of how far,
 * story RK2), a small bar of the book's words in their levels beside "64% known", and ⋯, which opens the desk: the
 * seven places that are not the page, each a drawn desk object, Vocabulary first. The desk lies over the page (design
 * rule 1). On a phone the desk, like every panel, covers the footline and ends in its own Close row where ⋯ was
 * (round E, CF2, CF6); on a computer the footline stays in view and its button turns into Close in ⋯'s place, for the
 * desk, the Text card and every place in the column (Frame A, CF11).
 */
import { openDiary } from '../diary';
import { closeSort, openSort } from '../sort';
import { sidePanelOpen } from '../side-panel';
import { closePopup } from '../../phrases/selection';
import type { JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { displayLevel } from '../../levels/config';
import { knownShare } from '../../vocab/coverage';
import { useBookCoverage } from '../book-coverage';
import { reader } from '../actions';
import { deskOpen, textSheetOpen } from '../light-surfaces';
import { analyserStates, closeDialog, language, languageName, levels, modal, openPractice, openVocabulary, panel } from '../state';
import { columnPlace } from './frame/frame-place';
import { bottomBarKnown, bottomBarShows, type BottomBarShows } from '../bottom-bar';
import { readingOf } from '../book-reading';
import { chapterPlace, pagesLeftText } from '../chapter-place';
import { formatCount } from '../format';
import { percentText } from '../percent';
import { storyProgress } from '../story-range';
import { openCopies } from '../copies';
import { DeskIcon, type DeskIconName } from './DeskIcon';
import { opening } from '../opening';
import { FrameHandle, FrameLastRow } from './frame/FrameParts';
import { useSwipeDownToClose } from '../swipe-close';
import { useBackCloses } from '../back-closes';
import { Icon } from './Icon';

interface Place {
  icon: DeskIconName;
  /** Placeholder text, for the writer's review. */
  name: string;
  title: string;
  run(): void;
  main?: boolean;
}

/** The desk's places, in the locked order (R3): Vocabulary first. The desk holds only places: other books are reached
 * from the shelf under the book's name, whose last tile opens the start page (DD7). The cup is called Practice and is
 * the reading screen's one door to practice (Q4, DD5). */
const PLACES: Place[] = [
  { icon: 'vocabulary', name: 'Vocabulary', title: 'Your words and phrases (V)', run: () => openVocabulary('all'), main: true },
  { icon: 'warm-up', name: 'Practice', title: 'Practise your words, or the words of the pages ahead (L)', run: () => openPractice() },
  { icon: 'diary', name: 'Diary', title: 'Your reading sessions: where you read and the words you saw', run: () => openDiary() },
  // Copies of your words and the changes to many words at once (story KW5): found from the book, not only in Settings.
  { icon: 'copies', name: 'Copies', title: 'Save or open a copy of your words, and undo changes to many words at once', run: () => openCopies() },
  { icon: 'contents', name: 'Contents', title: 'Go to another chapter (T)', run: () => (panel.value = 'toc') },
  { icon: 'text', name: 'Text', title: 'Text size, colour scheme and line spacing', run: () => (textSheetOpen.value = true) },
  { icon: 'settings', name: 'Settings', title: 'Appearance, gestures, levels, language and dictionary', run: () => (modal.value = 'settings') },
  { icon: 'help', name: 'Help', title: 'Help with reading, gestures and shortcuts (?)', run: () => (modal.value = 'help') },
  // The tray (story SP2): no count, no dot, no badge, ever (D6).
  { icon: 'sort', name: 'Sort', title: 'Sort the words you passed without marking, a few at a time', run: () => openSort() },
];

/**
 * Whether something the desk opened lies over the page now, so that the footline's button closes it. On a phone
 * each of these covers the footline with its own Close row (round E, CF2); on a computer they leave it in view and
 * its button, where ⋯ was, is their Close (Frame A, CF11).
 */
function openedFromDesk(): boolean {
  return panel.value !== null || textSheetOpen.value || columnPlace.value !== null;
}

/** Close what the footline's button closes: the desk, or a panel, the text sheet or a place in the column it opened. */
function closeOver(): void {
  deskOpen.value = false;
  // A place in the column closes alone, back to what opened it (Settings from the Text sheet gives the sheet back).
  if (modal.value === 'sort') return closeSort();
  if (columnPlace.value !== null) return closeDialog();
  panel.value = null;
  textSheetOpen.value = false;
}

export function Footline() {
  const book = reader.book.value;
  const open = deskOpen.value;
  // A word's panel beside the columns of vertical text (story V1) is closed here too, where ⋯ was.
  const beside = sidePanelOpen.value;
  const closes = open || openedFromDesk() || beside;
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  /** Set when the desk opens from the keyboard, so that its first place takes focus. */
  const focusFirst = useRef(false);
  const deskSheet = useRef<HTMLElement>(null);
  // On a phone the desk is a sheet: swipe down and the phone's back close it (CF7, CF8).
  useSwipeDownToClose(deskSheet, () => (deskOpen.value = false), open);
  useBackCloses(open, () => (deskOpen.value = false));

  // The desk goes with the book; a click outside it or Escape closes it.
  useEffect(() => () => void (deskOpen.value = false), []);
  useEffect(() => {
    if (!open) return;
    if (focusFirst.current) root.current?.querySelector<HTMLButtonElement>('.desk-place')?.focus();
    focusFirst.current = false;
    const onClick = (event: MouseEvent) => {
      if (!(event.target instanceof Node && root.current?.contains(event.target))) deskOpen.value = false;
    };
    // Captured before the shortcut handler, so that this Escape only closes the desk.
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        if (root.current?.contains(document.activeElement)) button.current?.focus();
        deskOpen.value = false;
        return;
      }
      const places = [...(root.current?.querySelectorAll<HTMLButtonElement>('.desk-place') ?? [])];
      const to = deskKeyTarget(event, places.indexOf(document.activeElement as HTMLButtonElement), places.length, document.activeElement === button.current);
      if (to === null) return;
      event.preventDefault();
      event.stopPropagation();
      if (to === 'button') button.current?.focus();
      else places[to]?.focus();
    };
    document.addEventListener('click', onClick);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('click', onClick);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [open]);

  // Stays mounted without a book (empty and hidden with the reading screen): the toasts measure it (Toasts.tsx).
  if (!book) {
    // While a book opens on an empty page the footline already takes its height, so that the page does not jump up
    // by it when the book arrives (52 px on a phone).
    return (
      <div ref={root} id="footline" class="footline">
        {opening.value?.first && <div class="footline-row" aria-hidden="true" />}
      </div>
    );
  }
  const toggle = (event: MouseEvent) => {
    if (beside && !open) return closePopup();
    if (closes) return closeOver();
    // From the keyboard (Enter or Space: a click without a pointer) the first place takes focus.
    focusFirst.current = event.detail === 0;
    deskOpen.value = true;
  };
  const closeDesk = () => {
    if (root.current?.contains(document.activeElement)) button.current?.focus({ preventScroll: true });
    deskOpen.value = false;
  };
  const go = (place: Place) => () => {
    // The place goes with the desk: focus moves to the footline first, so that what the place opens gives it back there.
    if (root.current?.contains(document.activeElement)) button.current?.focus({ preventScroll: true });
    deskOpen.value = false;
    place.run();
  };

  return (
    <div ref={root} id="footline" class={open ? 'footline desk-open' : 'footline'}>
      {open && (
        <nav ref={deskSheet} id="desk" class="desk frame-sheet" aria-label="Menu">
          <FrameHandle />
          <div class="desk-places">
            {PLACES.map((place) => (
              <button key={place.icon} type="button" class={place.main ? 'desk-place main' : 'desk-place'} title={place.title} onClick={go(place)}>
                <DeskIcon name={place.icon} />
                <span>{place.name}</span>
              </button>
            ))}
          </div>
          {/* On a phone, where ⋯ was: pressing the same spot twice opens and closes the desk (CF6). */}
          <FrameLastRow onClose={closeDesk} closeName="Close the menu" />
        </nav>
      )}
      {/* One button, the whole line: where you are, the book's words, and ⋯ (or Close ▾ in its place). */}
      <button
        ref={button}
        type="button"
        id="btn-desk"
        class="footline-row"
        aria-expanded={closes}
        aria-controls={open ? 'desk' : undefined}
        aria-label={closes ? 'Close' : 'Menu'}
        title={closes ? 'Close' : 'Vocabulary, Practice, Contents, Text, Settings and Help'}
        dir={reader.rtl.value ? 'rtl' : undefined}
        onClick={toggle}
      >
        <Position />
        {/* How much the reader knows only when they asked for it while reading (story PG1). */}
        {bottomBarKnown.value === 'show' && <KnownShare />}
        {/* For the browser tests: the words of the part on screen at each level (e2e/lib/page.mjs, counts). */}
        <span hidden class="footline-counts" data-hl-counts={JSON.stringify(reader.counts.value)} />
        {/* Close is drawn as a button, in ⋯'s place (round E, CF2 and CF11): the whole line still presses it. */}
        <span class={closes ? 'footline-end footline-close' : 'footline-end'} aria-hidden="true">
          {closes ? 'Close' : <Icon name="more" class="footline-end-icon" />}
        </span>
      </button>
      <AnalyserAnnouncer />
    </div>
  );
}

/**
 * The left of the bottom bar (story RK2): the chapter on screen, cut short to fit, and what the reader chose to see
 * of how far they are (bottom-bar.ts): the pages left in the chapter, how far through the book's story, the chapter's
 * number, or nothing. "in this chapter" is never cut: readers read "1 page left" alone as the book. While the
 * language's word analyser downloads, how far that has got stands in its place.
 */
function Position() {
  const download = analyserStates.value[language.value];
  if (download?.kind === 'loading') {
    return (
      <span class="footline-place footline-analyser">
        {languageName(language.value)} language pack {percentText(download.progress)}
      </span>
    );
  }
  const label = reader.partLabel.value;
  const story = storyProgress.value;
  // At the end of the story, reached by reading on (story RK3); a jump to the end does not finish a book.
  if (story !== null && story >= 1 && readingOf(reader.book.value).finished) return <span class="footline-place">Finished</span>;
  const shows = bottomBarShows.value;
  const how = howFar(shows, story);
  return (
    <span class={shows === 'pages-left' && how ? 'footline-place footline-place-long' : 'footline-place'}>
      {/* The chapter's name is the book's text, read in its language. */}
      {label && (
        <bdi class="footline-chapter" lang={language.value}>
          {label}
        </bdi>
      )}
      {label && how && (
        <span class="footline-sep" aria-hidden="true">
          {"\u00a0·\u00a0"}
        </span>
      )}
      {how && <span class="footline-how">{how}</span>}
    </span>
  );
}

/** "1 page left in this chapter", "74% of the book", "Chapter 3 of 12", or null for the chapter's name only. */
function howFar(shows: BottomBarShows, story: number | null): JSX.Element | null {
  if (shows === 'none') return null;
  if (shows === 'book') {
    return story === null ? null : (
      <>
        <b>{percentText(story)}</b> of the book
      </>
    );
  }
  const place = chapterPlace();
  if (shows === 'chapter-of') return place.number ? <>Chapter {formatCount(place.number.at)} of {formatCount(place.number.of)}</> : null;
  // Pages are the reader's own screens at their text size (R19: a short chapter at large text said "Last page" on
  // its first screen, counted in Contents' fixed pages); Contents' count where the screens are not known.
  const screens = reader.screensLeft?.() ?? null;
  const left = screens === null ? place.facts?.pagesLeft : Math.ceil(screens - 0.02);
  if (left === null || left === undefined) return null;
  // "Less than a page left in this chapter" does not fit beside "64% known" on a phone: on the last page it says so.
  if (Math.round(left) < 1) {
    return (
      <>
        <b>Last page</b> of this chapter
      </>
    );
  }
  return (
    <>
      <b>{pagesLeftText(left)}</b> in this chapter
    </>
  );
}

/** "Downloading the Japanese word data", then "Japanese word data is ready"; not every percent. A failure is said by a notice. */
function AnalyserAnnouncer() {
  const lang = language.value;
  const kind = analyserStates.value[lang]?.kind ?? 'off';
  const [message, setMessage] = useState('');
  const previous = useRef(kind);
  useEffect(() => {
    const was = previous.current;
    previous.current = kind;
    if (kind === 'loading' && was !== 'loading') setMessage(`Downloading the ${languageName(lang)} language pack`);
    else if (kind === 'on' && was === 'loading') setMessage(`The ${languageName(lang)} language pack is ready`);
  }, [kind, lang]);
  return (
    <span class="visually-hidden" aria-live="polite">
      {message}
    </span>
  );
}

/**
 * The book's words in their levels beside "64% known" (story RK2): one small bar, known first, as the vocabulary
 * panel's band, from the side the book starts on, and how much of the book's text is known (study D1-A), counted by
 * how often each word comes up (the Vocabulary panel's top line says so). Nothing until the book's words are counted:
 * the chapter's words would give another kind of number.
 */
function KnownShare(): JSX.Element | null {
  const config = levels.value;
  const coverage = useBookCoverage();
  if (!coverage || coverage.total === 0) return null;
  const order = [...config].reverse().map((level) => displayLevel(config, level.id));
  return (
    <span class="footline-words">
      {/* In vertical text it fills from the right, the way the book goes (story V2). */}
      <span class="footline-bar" aria-hidden="true" dir={reader.vertical?.value === true ? 'rtl' : undefined}>
        {order.map((level) => {
          const n = coverage.shares.find((share) => share.level === level)?.words ?? 0;
          return n > 0 ? <i key={level} data-level={level} style={{ flexGrow: n }} /> : null;
        })}
      </span>
      <span class="footline-known">
        <bdi dir="ltr">{percentText(knownShare(coverage))}</bdi> known
      </span>
    </span>
  );
}

/** How many places the desk has in a row (seven places in rows of four, with the Diary): the up and down arrows move by a row. */
const DESK_COLUMNS = 4;

/**
 * Where a key moves focus on the open desk (story RT7), or null to leave the key alone. `at`: the focused place,
 * -1 when focus is elsewhere; `onButton`: focus is on the footline's button. The arrows move between the places,
 * going round at the ends (left and right by one, up and down by a row), Home and End to the first and the last;
 * Tab and Shift+Tab go round the places and the footline's button. From anywhere else (the desk opened with the
 * mouse), Tab or an arrow takes the first place, instead of closing the desk.
 */
export function deskKeyTarget(event: Pick<KeyboardEvent, 'key' | 'shiftKey' | 'ctrlKey' | 'metaKey' | 'altKey'>, at: number, count: number, onButton: boolean): number | 'button' | null {
  if (count === 0 || event.ctrlKey || event.metaKey || event.altKey) return null;
  const arrows: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: DESK_COLUMNS, ArrowUp: -DESK_COLUMNS };
  if (event.key === 'Tab') {
    if (onButton) return event.shiftKey ? count - 1 : 0;
    if (at < 0) return event.shiftKey ? count - 1 : 0;
    if (!event.shiftKey && at === count - 1) return 'button';
    if (event.shiftKey && at === 0) return 'button';
    return at + (event.shiftKey ? -1 : 1);
  }
  if (event.key === 'Home') return 0;
  if (event.key === 'End') return count - 1;
  const step = arrows[event.key];
  if (step === undefined) return null;
  if (at < 0) return 0;
  return (at + step + count) % count;
}
