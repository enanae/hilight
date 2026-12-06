/**
 * The footline and the desk (stories R2 and R3): one thin line at the bottom of the reading screen in place of the
 * toolbar and the bottom bar. It shows where the reader is (the chapter and how far through the book), one bar of
 * the book's words in their levels, and ⋯, which opens the desk: the seven places that are not the page, each a
 * drawn desk object, Vocabulary first. The desk lies over the page (design rule 1). On a phone the desk, like every
 * panel, covers the footline and ends in its own Close row where ⋯ was (round E, CF2, CF6); on a computer the
 * footline stays in view and its button turns into Close in ⋯'s place, for the desk, the Text card and every place
 * in the column (Frame A, CF11).
 */
import { openDiary } from '../diary';
import { closeSort, openSort } from '../sort';
import { sidePanelOpen } from '../side-panel';
import { closePopup } from '../../phrases/selection';
import type { JSX } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { displayLevel } from '../../levels/config';
import { bookCoverage, knownShare } from '../../vocab/coverage';
import { vocabulary } from '../../vocab/vocabulary';
import { openBookWords } from '../book-words';
import { reader } from '../actions';
import { deskOpen, textSheetOpen } from '../light-surfaces';
import { offPath } from '../level-order';
import { analyserStates, closeDialog, language, languageName, levels, modal, openPractice, openVocabulary, panel, vocabularyVersion } from '../state';
import { columnPlace } from './frame/frame-place';
import { DeskIcon, type DeskIconName } from './DeskIcon';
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
  if (!book) return <div ref={root} id="footline" class="footline" />;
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
        <WordsBar />
        <KnownShare />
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
 * "II · 62%": the chapter on screen, cut short to fit, and how far through the book's text. While the language's
 * word analyser downloads, how far that has got stands in its place.
 */
function Position() {
  const download = analyserStates.value[language.value];
  if (download?.kind === 'loading') {
    return (
      <span class="footline-place footline-analyser">
        {languageName(language.value)} language pack {Math.round(download.progress * 100)}%
      </span>
    );
  }
  const label = reader.partLabel.value;
  const progress = reader.progress.value;
  const percent = progress === null ? null : `${Math.round(progress * 100)}%`;
  // At the end of the book, as its cover on the shelf says (story Q14).
  if (percent === '100%') return <span class="footline-place">Finished</span>;
  return (
    <span class="footline-place">
      {/* The chapter's name is the book's text, read in its language. */}
      {label && (
        <bdi class="footline-chapter" lang={language.value}>
          {label}
        </bdi>
      )}
      {label && percent && <span aria-hidden="true">{"\u00a0·\u00a0"}</span>}
      {percent && <bdi dir="ltr">{percent}</bdi>}
    </span>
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
 * The book's running words in their levels, known first (as the vocabulary panel's band): one thin bar, from the
 * side the book starts on. Until the
 * book's words are read (book-words.ts), the chapter's different words stand in.
 */
function WordsBar(): JSX.Element {
  const config = levels.value;
  const lang = language.value;
  const version = vocabularyVersion.value;
  const words = openBookWords();
  const chapter = reader.counts.value;
  const off = offPath.value;
  const parts = useMemo(() => {
    if (words) return bookCoverage(words, (word) => vocabulary.level(lang, word), config, off).shares.map((share) => ({ level: share.level, n: share.words }));
    return config.map((level) => ({ level: level.id, n: off.has(level.id) ? 0 : (chapter[level.id] ?? 0) }));
  }, [words, chapter, config, lang, version, off]);
  const order = [...config].reverse().map((level) => displayLevel(config, level.id));
  return (
    // For the browser tests: the words of the part on screen at each level (e2e/lib/page.mjs, counts).
    // In vertical text it fills from the right, the way the book goes (story V2).
    <span class="footline-bar" aria-hidden="true" dir={reader.vertical?.value === true ? 'rtl' : undefined} data-hl-counts={JSON.stringify(chapter)}>
      {order.map((level) => {
        const n = parts.find((part) => part.level === level)?.n ?? 0;
        return n > 0 ? <i key={level} data-level={level} style={{ flexGrow: n }} /> : null;
      })}
    </span>
  );
}

/**
 * "74% known" beside the bar (study D1-A): how much of the book's text the reader knows, counted by how often each
 * word comes up (the Vocabulary panel's top line says so, with the share when the book was begun). Only once the
 * book's words are read: the chapter's different words would give another kind of number.
 */
function KnownShare(): JSX.Element | null {
  const config = levels.value;
  const lang = language.value;
  const version = vocabularyVersion.value;
  const words = openBookWords();
  const off = offPath.value;
  const share = useMemo(() => {
    if (!words) return null;
    const coverage = bookCoverage(words, (word) => vocabulary.level(lang, word), config, off);
    return coverage.total > 0 ? knownShare(coverage) : null;
  }, [words, config, lang, version, off]);
  if (share === null) return null;
  return (
    <span class="footline-known">
      <bdi dir="ltr">{Math.round(share * 100)}%</bdi> known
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
