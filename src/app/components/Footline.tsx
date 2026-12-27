/**
 * The footline and the desk (stories R2 and R3): one bar at the bottom of the reading screen. At its start is the
 * book's name (Ane, 27 Dec 2026) over where the reader is (the chapter and what the reader chose to see of how far,
 * story RK2), and a press there opens Contents. At its end are "64% known" when it is asked for, the book's words in
 * their levels as a small strip (BookStrip.tsx), and ⋯, which opens the tools menu:
 * the places that are not the page, a list of icons and words growing up from ⋯ (shared parts SP4). The menu lies over
 * the page (design rule 1); the footline stays in view and ⋯ turns into Close in the same spot, for the menu, and
 * for the Text card and every place in the column on a computer (Frame A, CF11).
 */
import { openDiary } from '../diary';
import { closeSort, openSort } from '../sort';
import type { JSX } from 'preact';
import { Fragment } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { knownShare } from '../../vocab/coverage';
import { useBookCoverage } from '../book-coverage';
import { closeBook } from '../open-book';
import { reader } from '../book-reader';
import { titleOf } from '../book-titles';
import { topStrip } from '../top-strip';
import { BookStrip } from './BookStrip';
import { ChapterOf, HowFar, KnownWords, MenuDots, NameAndPlace, PagesLeft, ShareOfBook } from './bottom-bar-parts';
import { HomeMark } from './HouseMark';
import { deskOpen, textSheetOpen } from '../light-surfaces';
import { analyserStates, bookKey, closeDialog, language, languageName, modal, openPractice, openVocabulary, panel } from '../state';
import { columnPlace } from './frame/frame-place';
import { bottomBarKnown, bottomBarShows, type BottomBarShows } from '../bottom-bar';
import { readingOf } from '../book-reading';
import { bookFinished } from '../shelf';
import { titlePageShown } from '../sort-first';
import { chapterPlace, pagesLeftOnScreen } from '../chapter-place';
import { percentText } from '../../percent';
import { storyProgress } from '../story-range';
import { openCopies } from '../copies';
import { frameTitle, opening, type OpeningStep } from '../opening';
import { pageCovered } from '../cover';
import { pointsWithMouse } from '../input-modality';
import { readingHand } from '../word-sheet';
import { useBackCloses } from '../back-closes';
import { useEscapeCloses } from '../escape';
import { Icon, type IconName } from './Icon';
import { useMediaQuery } from '../use-media';
import { useKeyDown } from '../use-key-down';
import { notePageButtonUsed, PAGED_SCREEN, pageButtonUsed } from '../vertical-foot';
import { useArrivesAfterWait } from '../use-arrives-after-wait';
import { PLACE_NAMES } from '../place-names';
import { beginChangingPanel, canChangePanel } from '../own-word-panel';
import { openWordToChangePanel } from '../word-mode';

interface Place {
  /** Its icon; the Home row wears "Hi" in a house in its place (HouseMark.tsx). */
  icon: IconName | 'hi';
  name: string;
  title: string;
  run(): void;
  /** Its key on a computer (shortcuts.ts), shown at the row's end: every place has one (Ane, 25 Dec 2026). */
  key?: string;
}

/**
 * The tools menu (shared parts SP4, drawing 05; guidelines round GR5), in groups, the group nearest the thumb first: it
 * grows up from ⋯, so the first place is at the bottom. Vocabulary, Practice and Sort, the three that work on your
 * words (Ane, 8 Dec); Text and Contents; then Reading log, Backups, Settings and Help, and at the far end Home, the
 * way home (R21 D, M4): the shelf's first tile is the same. Other books are reached from the shelf under the house at
 * the top of the page (DD7). Practice opens its start page here; Vocabulary and a chapter's end start a round of the
 * words they show (practice-offer.ts).
 */
export const MENU_GROUPS: readonly Place[][] = [
  [
    { icon: 'vocabulary', name: PLACE_NAMES.vocabulary, title: 'Your words and phrases', run: () => openVocabulary('all'), key: 'V' },
    { icon: 'practice', name: PLACE_NAMES.practice, title: 'Practise your words, or the words of the pages ahead', run: () => openPractice(), key: 'L' },
    // Sort (story SP2): no count, no dot, no badge, ever (D6).
    { icon: 'sort', name: PLACE_NAMES.sort, title: 'Go through the words you read past without marking, a few at a time', run: () => openSort(), key: 'S' },
  ],
  [
    { icon: 'text', name: PLACE_NAMES.text, title: 'Text size, colour scheme and line spacing', run: () => (textSheetOpen.value = true), key: 'A' },
    { icon: 'contents', name: PLACE_NAMES.contents, title: 'Go to another chapter', run: () => (panel.value = 'toc'), key: 'T' },
  ],
  [
    { icon: 'tab-history', name: PLACE_NAMES.diary, title: 'Where you read and the words you saw', run: () => openDiary(), key: 'G' },
    // Copies of your words and the changes to many words at once (story KW5): found from the book, not only in Settings.
    // Named as the place it opens is titled (GR5).
    { icon: 'copies', name: PLACE_NAMES.copies, title: 'Back up or restore your words, and undo changes to many words at once', run: () => openCopies(), key: 'B' },
    { icon: 'settings', name: PLACE_NAMES.settings, title: 'Appearance, gestures, levels, language and dictionary', run: () => (modal.value = 'settings'), key: ',' },
    { icon: 'help', name: PLACE_NAMES.help, title: 'Help with reading, gestures and keys', run: () => (modal.value = 'help'), key: '?' },
    // The way home (R21 D): the book keeps its place, as the shelf's Start page tile keeps it.
    { icon: 'hi', name: PLACE_NAMES.home, title: 'Go to Home. HiLight keeps your place in this book.', run: () => closeBook(), key: 'H' },
  ],
];

/** Beside Text, only where the panel can be changed (own-word-panel.ts). It has no key while it is tried out. */
const WORD_PANEL: Place = {
  icon: 'word-cards',
  name: 'Word panel',
  title: 'Choose what is on the word panel',
  run: () => {
    if (openWordToChangePanel()) beginChangingPanel();
  },
};

const menuGroups = (): readonly Place[][] => (canChangePanel() ? MENU_GROUPS.map((group) => (group[0]!.icon === 'text' ? [group[0]!, WORD_PANEL, ...group.slice(1)] : group)) : MENU_GROUPS);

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
  // A place in the column closes alone, to the book (Settings opened from the Text sheet does not give the sheet back:
  // Close closes, R23 sam-6; Escape goes back one step).
  if (modal.value === 'sort') return closeSort();
  if (columnPlace.value !== null) return closeDialog();
  panel.value = null;
  textSheetOpen.value = false;
}

/** The strip of the book's words, which ⋯ is described by. */
const STRIP_ID = 'book-strip';

export function Footline() {
  const book = reader.book.value;
  const open = deskOpen.value;
  const closes = open || openedFromDesk();
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  /** Set when the desk opens from the keyboard, so that its first place takes focus. */
  const focusFirst = useRef(false);
  const pagedScreen = useMediaQuery(PAGED_SCREEN);
  const title = frameTitle(book && titleOf(book), opening.value) ?? '';
  // The phone's back closes the menu (CF8).
  useBackCloses(open, () => (deskOpen.value = false));
  useEscapeCloses(open, () => {
    if (root.current?.contains(document.activeElement)) button.current?.focus();
    deskOpen.value = false;
  });

  // The desk goes with the book; a click outside it or Escape closes it.
  useEffect(() => () => void (deskOpen.value = false), []);
  useEffect(() => {
    if (!open) return;
    if (focusFirst.current) root.current?.querySelector<HTMLButtonElement>('.desk-place')?.focus();
    focusFirst.current = false;
    const onClick = (event: MouseEvent) => {
      if (!(event.target instanceof Node && root.current?.contains(event.target))) deskOpen.value = false;
    };
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, [open]);
  // Captured before the shortcut handler, so that the desk's keys move only in it.
  const onKeyDown = (event: KeyboardEvent) => {
    const places = [...(root.current?.querySelectorAll<HTMLButtonElement>('.desk-place') ?? [])];
    const to = deskKeyTarget(event, places.indexOf(document.activeElement as HTMLButtonElement), places.length, document.activeElement === button.current);
    if (to === null) return;
    event.preventDefault();
    event.stopPropagation();
    if (to === 'button') button.current?.focus();
    else places[to]?.focus();
  };
  useKeyDown(open, onKeyDown, { window: true, capture: true });

  // Stays mounted without a book (empty and hidden with the reading screen): the toasts measure it (Toasts.tsx).
  if (!book) {
    // While a book opens on an empty page the footline already takes its height, so that the page does not jump up
    // by it when the book arrives (52 px on a phone).
    return (
      <div ref={root} id="footline" class="footline">
        {opening.value?.first && (
          <div class="footline-row" dir="auto" aria-hidden="true">
            <NameAndPlace id="book-title" title={title} lang={language.value} />
          </div>
        )}
      </div>
    );
  }
  const toggle = (event: MouseEvent) => {
    if (closes) return closeOver();
    // From the keyboard (Enter or Space: a click without a pointer) the first place takes focus.
    focusFirst.current = event.detail === 0;
    deskOpen.value = true;
  };
  // Vertical text on a phone turns whole pages: a round ‹ at the line's start turns to the next one (story VR8).
  // Not at the end of the book, where the bar says Finished and there is no next page to turn to.
  const paged = pagedScreen && reader.vertical?.value === true && opening.value === null && !pageCovered.value && !finishedHere();
  // The strip is of the book on screen, not of one opening over it. In the narrow bar of a paged screen it waits until
  // "Next page" has been pressed once and is only its arrow.
  const settled = opening.value === null && !pageCovered.value;
  const strip = topStrip.value === 'show' && settled && !(paged && !pageButtonUsed.value);
  const go = (place: Place) => () => {
    // The place goes with the desk: focus moves to the footline first, so that what the place opens gives it back there.
    if (root.current?.contains(document.activeElement)) button.current?.focus({ preventScroll: true });
    deskOpen.value = false;
    place.run();
  };

  return (
    <div ref={root} id="footline" class={['footline', open && 'desk-open', paged && 'footline-paged'].filter(Boolean).join(' ')}>
      {paged && <PageButton />}
      {open && <ToolsMenu go={go} />}
      {/* Two buttons fill the line: the book, which opens Contents, and ⋯, which is Close while something is open. */}
      <div class="footline-row" dir={reader.rtl.value ? 'rtl' : undefined}>
        <BookButton title={title} />
        <button
          ref={button}
          type="button"
          id="btn-desk"
          class="footline-menu"
          aria-expanded={closes}
          aria-controls={open ? 'desk' : undefined}
          aria-label={closes ? 'Close' : 'Menu'}
          aria-describedby={strip ? STRIP_ID : undefined}
          title={closes ? 'Close' : 'Open the menu'}
          onClick={toggle}
        >
          <MenuButtonParts closes={closes} strip={strip} settled={settled} />
        </button>
      </div>
      <AnalyserAnnouncer />
    </div>
  );
}

/**
 * The menu. It grows up from ⋯, which has become Close in the same spot (SP4); with the left-handed setting, at the
 * left; in a right-to-left book at the left too, where the line puts ⋯ (R23 youssef-16: it opened at the far right).
 */
function ToolsMenu({ go }: { go(place: Place): () => void }): JSX.Element {
  // The keys only where there is a keyboard to press them.
  const keys = pointsWithMouse();
  return (
    <nav id="desk" class={readingHand.value === 'left' || reader.rtl.value ? 'desk tools-menu tools-menu-left' : 'desk tools-menu'} aria-label="Menu">
      {menuGroups().map((group, i) => (
        <Fragment key={group[0]!.name}>
          {i > 0 && <div class="tools-menu-gap" aria-hidden="true" />}
          {group.map((place) => (
            <button key={place.icon} type="button" class="desk-place" title={place.title} aria-keyshortcuts={place.key} onClick={go(place)}>
              {place.icon === 'hi' ? <HomeMark class="desk-icon" /> : <Icon name={place.icon} size={22} class="desk-icon" />}
              <span class="desk-place-name">{place.name}</span>
              {/* The key is drawn from its attribute, so that the row's text stays its name. */}
              {keys && place.key && <kbd aria-hidden="true" data-key={place.key} />}
            </button>
          ))}
        </Fragment>
      ))}
    </nav>
  );
}

/** The book's name and the reader's place in it, at the bar's start: a press on them opens Contents. */
function BookButton({ title }: { title: string }): JSX.Element {
  // With the menu or the Text card over the page, or Contents itself, a press on the book only closes it, as a press on
  // the page does; Vocabulary or a place in the column gives way to Contents.
  const pressBook = () => {
    const onlyCloses = deskOpen.value || textSheetOpen.value || panel.value === 'toc';
    closeOver();
    if (!onlyCloses) panel.value = 'toc';
  };
  return (
    <button
      type="button"
      id="btn-contents"
      class="footline-contents"
      aria-expanded={panel.value === 'toc'}
      title={PLACE_NAMES.contents}
      onClick={pressBook}
    >
      <span class="visually-hidden" dir="ltr">
        {PLACE_NAMES.contents}:{' '}
      </span>
      <NameAndPlace id="book-title" title={title} lang={language.value}>
        <Position />
        <WaitLine />
      </NameAndPlace>
    </button>
  );
}

/** What stands in ⋯'s button; `settled`: no other book is opening over this one. */
function MenuButtonParts({ closes, strip, settled }: { closes: boolean; strip: boolean; settled: boolean }): JSX.Element {
  const book = reader.book.value;
  return (
    <>
      {/* How much the reader knows only when they asked for it while reading (story PG1); not while another book opens. */}
      {bottomBarKnown.value === 'show' && settled && <KnownShare />}
      {/* Keyed by the book, so that a new book's strip fills at once rather than growing from the last one's. */}
      {book && strip && <BookStrip key={bookKey(book)} id={STRIP_ID} />}
      {/* For the browser tests: the words of the part on screen at each level (e2e/lib/page.mjs, counts). */}
      <span hidden class="footline-counts" data-hl-counts={JSON.stringify(reader.counts.value)} />
      {/* Close is drawn as a button, in ⋯'s place (round E, CF2 and CF11). */}
      <span class={closes ? 'footline-end footline-close' : 'footline-end'} aria-hidden="true">
        {closes ? <span dir="ltr">Close</span> : <MenuDots />}
      </span>
    </>
  );
}

/**
 * The round ‹ at the start of the bottom line in vertical text on a phone (story VR8): it turns to the next page, to
 * the left, as a swipe from left to right does. Until it is first pressed, "Next page" stands beside it.
 */
function PageButton() {
  const named = !pageButtonUsed.value;
  return (
    <button
      type="button"
      class={named ? 'footline-page footline-page-named' : 'footline-page'}
      aria-label="Next page"
      onClick={() => {
        notePageButtonUsed();
        void reader.pageForward();
      }}
    >
      <Icon name="chevron-left" size={18} />
      {named && <span aria-hidden="true">Next page</span>}
    </button>
  );
}

/**
 * At the end of the story of a finished book (bookFinished, the one rule, story RK3); a jump to the end does not
 * finish a book. The bottom bar says where the reader is: back on an earlier page, it shows the pages left there.
 */
function finishedHere(): boolean {
  const story = storyProgress.value;
  return story !== null && story >= 1 && bookFinished(readingOf(reader.book.value), story);
}

/**
 * Under the book's name in the bottom bar (story RK2): the chapter on screen, cut short to fit, and what the reader chose to see
 * of how far they are (bottom-bar.ts): the pages left in the chapter, how far through the book's story, the chapter's
 * number, or nothing. "in this chapter" is never cut: readers read "1 page left" alone as the book. While the
 * language's word analyser downloads, how far that has got stands in its place.
 */
export function Position() {
  // Under the loading page the bar is empty, as the page is: it fills with it when the page is finished (cover.ts).
  if (pageCovered.value) return <span class="footline-place" />;
  const download = analyserStates.value[language.value];
  if (download?.kind === 'loading') {
    return (
      <span class="footline-place footline-analyser" dir="ltr">
        {languageName(language.value)} language pack {percentText(download.progress)}
      </span>
    );
  }
  // While another book opens over this one, the place and the pages left are this one's, not the opening book's: the
  // bar names neither (the name over them is the opening book's, frameTitle).
  if (opening.value !== null) return <span class="footline-place" />;
  const label = reader.partLabel.value;
  const story = storyProgress.value;
  if (finishedHere()) return <span class="footline-place" dir="ltr">Finished</span>;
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
      {/* The app's own words keep their direction in a right-to-left book's line (R23 youssef-3: "page left in this
          chapter 1"): the line follows the book, its sentences stay as they are written. */}
      {how && <HowFar>{how}</HowFar>}
    </span>
  );
}

/** Over a book already on screen, what is opening, in a few words. */
const OPENING_STEP_SHORT: Record<OpeningStep, string> = {
  unpack: 'Opening the book…',
  start: 'Finding where the story starts…',
  mark: 'Showing your marks…',
};

/**
 * What the footline says while a chapter, or a book over the one on screen, opens (motion round 8, 1C): the page is no
 * longer dimmed, and readers wanted the wait in words, at the foot of the screen where the thumb is. It lies over the
 * place, under the book's name, and is drawn as soon as the wait starts, before the work fills the main thread;
 * it shows only from 200 ms on (word-panel-details.css), so a quick chapter turn changes nothing on screen.
 */
function WaitLine(): JSX.Element | null {
  const open = opening.value;
  // Optional: the tests' stand-in readers have no busy.
  const busy = reader.busy?.value === true || open !== null;
  if (!busy || open?.first === true || pageCovered.value) return null;
  return (
    <span class="footline-wait" role="status" dir="ltr">
      <span class="hl-loading-spinner" aria-hidden="true" />
      {open ? OPENING_STEP_SHORT[open.step] : 'Opening the chapter…'}
    </span>
  );
}

/** "1 page left in this chapter", "74% of the book", "Chapter 3 of 12", or null for the chapter's name only. */
function howFar(shows: BottomBarShows, story: number | null): JSX.Element | null {
  if (shows === 'none') return null;
  if (shows === 'book') {
    return story === null ? null : <ShareOfBook share={story} />;
  }
  // The title page stands before the first chapter: "1 page left in this chapter" there made a reader doubt that there
  // was a book after it (interviews, 24 Dec 2026).
  if (titlePageShown.value) return null;
  const place = chapterPlace();
  if (shows === 'chapter-of') return place.number ? <ChapterOf at={place.number.at} of={place.number.of} /> : null;
  // Counted as Contents counts them (chapter-place.ts): the reader's own screens.
  const left = place.facts?.pagesLeft ?? pagesLeftOnScreen(null);
  if (left === null || left === undefined) return null;
  return <PagesLeft pages={left} />;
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
 * "64% known" (story RK2): how much of the book's text is known (study D1-A), counted by how often each word comes up (the Vocabulary panel's top line says so). Nothing until the book's words are counted:
 * the chapter's words would give another kind of number.
 */
export function KnownShare(): JSX.Element | null {
  const coverage = useBookCoverage();
  // While the book is counted, its room is kept, hidden, and the share fades in there: before, it popped in beside
  // the place a moment after the book showed (launch checklist F4, 20 Dec 2026).
  const arrived = useArrivesAfterWait(!coverage);
  if (!coverage) {
    return (
      <span class="footline-words footline-words-waiting" aria-hidden="true">
        <span class="footline-known">0% known</span>
      </span>
    );
  }
  if (coverage.total === 0) return null;
  return <KnownWords known={knownShare(coverage)} arrived={arrived} />;
}

/**
 * Where a key moves focus on the open desk (story RT7), or null to leave the key alone. `at`: the focused place,
 * -1 when focus is elsewhere; `onButton`: focus is on the footline's button. The menu is a list growing up from ⋯,
 * the first place at the bottom: ↑ goes to the next place and ↓ back, going round at the ends, Home and End to the
 * first and the last;
 * Tab and Shift+Tab go round the places and the footline's button. From anywhere else (the desk opened with the
 * mouse), Tab or an arrow takes the first place, instead of closing the desk.
 */
export function deskKeyTarget(event: Pick<KeyboardEvent, 'key' | 'shiftKey' | 'ctrlKey' | 'metaKey' | 'altKey'>, at: number, count: number, onButton: boolean): number | 'button' | null {
  if (count === 0 || event.ctrlKey || event.metaKey || event.altKey) return null;
  const arrows: Record<string, number> = { ArrowUp: 1, ArrowDown: -1 };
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
