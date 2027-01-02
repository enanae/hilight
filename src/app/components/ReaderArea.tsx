import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import { reader } from '../book-reader';
import { frameTitle, opening } from '../opening';
import { cover, coverLong, coverSaysSteps, pageCovered } from '../cover';
import { OpeningPage, type PackStep } from './OpeningPage';
import { analyserFor } from '../../text/analysers/index';
import { bookArrives, bookWaits } from '../../book-card';
import { useReadyToShow } from '../use-ready-to-show';
import { usePageClickCloses } from '../page-click-closes';
import { makeRoomForColumn } from '../page-room';
import { PANEL_RESIZED } from '../panel-width';
import { pressedWordSpan } from '../pressed-word';
import { analyserDownloaded, analyserStates, languageName, fontSize, justify, language, LINE_SPACINGS, lineSpacing, panel, practiceAnswerHidden, referenceOpen, referenceSplit } from '../state';
import { Footline } from './Footline';
import { columnPlace } from './frame/frame-place';
import { RunningHead } from './RunningHead';
import { TipLine } from './TipLine';
import { ReferencePane } from './ReferencePane';
import { WhatChanged } from './WhatChanged';
import { TextSheet } from './TextSheet';
import { BookAsRead } from './BookAsRead';
import { HomeScreenHow } from './HomeScreenHow';
import { LanguagePackProgress } from './LanguagePackProgress';
import { WordListQuestion } from './WordListQuestion';
import { OpenFailurePage } from './OpenFailure';
import { titleOf } from '../book-titles';
import { LastTime } from './diary/LastTime';
import { VerticalFoot } from './VerticalFoot';

/** Hold the pressed word where it is on screen (page-room.ts); false when there is none in sight. */
function holdPressedWord(): boolean {
  const word = pressedWordSpan();
  if (!word || !reader.wordsOnScreen().some(({ span }) => span === word)) return false;
  reader.holdWord(word);
  return true;
}

/** Beside the line that fills while a long chapter's words are marked. */
export const MARKING_WORDS = 'Showing your marks…';

/**
 * A book opened from the start page slides up over it (book-card.ts) once its page is drawn: it came up empty, and its
 * text popped in on the way (filmed 29 Dec 2026). A book that is there as this screen arrives lies there already:
 * index.html drew the same page before the script ran, and moving it in again flashed (Ane, 17 Dec).
 */
function useBookSlidesIn(open: boolean): void {
  const wasOpen = useRef(open);
  useLayoutEffect(() => {
    if (open && !wasOpen.current) bookWaits();
    wasOpen.current = open;
  }, [open]);
  const ready = useReadyToShow(open, !pageCovered.value);
  useLayoutEffect(() => {
    if (ready) bookArrives();
  }, [ready]);
}

/**
 * The reading screen. It stays mounted while no book is open (hidden), so
 * the reader has its elements before a book is restored.
 */
export function ReaderArea({ open, onOpenBook }: { open: boolean; onOpenBook(): void }) {
  const scroller = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);

  useBookSlidesIn(open);

  // A layout effect runs during render(), before main.tsx restores the last book.
  useLayoutEffect(() => reader.mount({ scroller: scroller.current!, host: host.current! }), []);

  // A book opened: focus that the start page held went with it (to <body>); the text takes it, so that the keys mean the
  // page and Shift+Tab reaches the footline. Focus somewhere real (a dialog over the book) is left where it is.
  useEffect(() => {
    const active = document.activeElement;
    if (open && (active === null || active === document.body)) scroller.current?.focus({ preventScroll: true });
  }, [open]);

  // Contents, Vocabulary or a place in the column (Settings, Help, the Diary, Practice, Sort) open wider than a phone: the page steps left if the column would cover line ends (W1).
  const columnOpen = open && (panel.value !== null || columnPlace.value !== null);
  // In the same frame as the column comes in or goes, so that the page moves together with it (motion.css 1).
  useLayoutEffect(() => (columnOpen ? makeRoomForColumn(scroller.current!, host.current!, { onScreen: () => reader.placeOnScreen(), hold: (at) => reader.holdPlace(at), holdPressed: holdPressedWord, jumps: () => reader.jumps.peek() }) : undefined), [columnOpen]);
  // A place opened over another (Help over Vocabulary), or closed back to it: the page makes room for the widest again.
  useLayoutEffect(() => {
    if (columnOpen) window.dispatchEvent(new Event(PANEL_RESIZED));
  }, [panel.value, columnPlace.value]);

  usePageClickCloses();

  const split = referenceOpen.value ? referenceSplit.value : null;
  // The page's heading for a screen reader: the book's title (the start screen's "HiLight" is hidden while reading).
  const book = reader.book.value;
  const title = frameTitle(book && titleOf(book), opening.value);

  return (
    // A right-to-left book's footline puts ⋯ at the left: what rises from it (Text) rises there too (footline.css).
    <div id="reader-area" class={['reader-area', open && 'open', open && reader.rtl.value && 'book-rtl'].filter(Boolean).join(' ')}>
      {open && title && (
        <h1 class="visually-hidden" lang={language.value} dir="auto">
          {title}
        </h1>
      )}
      <RunningHead onOpenBook={onOpenBook} />
      {/* Before the text in the document, so that Shift+Tab goes from the text to the footline and a screen reader hears
          the place before the page; shown at the foot (vertical-text.css, order). */}
      <Footline />
      <div
        id="reader-content-area"
        class={referenceOpen.value ? 'reader-content-area ref-open' : 'reader-content-area'}
        style={{ '--hl-font-size': `${fontSize.value}px`, '--hl-line-factor': String(LINE_SPACINGS[lineSpacing.value]) }}
      >
        <div class="main-reader-pane" style={split === null ? undefined : { flex: `0 0 ${split * 100}%` }}>
          <div class={practiceAnswerHidden.value ? 'epub-viewer answer-hidden' : 'epub-viewer'}>
            {/* Focused by a click in the text, so that Shift+Tab goes from there to the footline; not a Tab stop of its own. */}
            <div ref={scroller} class="epub-scroller" tabIndex={-1}>
              {/* The book's stylesheet reads the reader's settings from these (book-theme.css, book-words.css). */}
              <div ref={host} class="book-host" data-justify={justify.value === 'auto' ? undefined : justify.value} />
            </div>
            <VerticalFoot />
            <LastTime />
            <Waiting />
            <WordListQuestion />
            <LanguagePackProgress />
            <OpenFailurePage onChooseFile={onOpenBook} />
          </div>
        </div>
        {referenceOpen.value && <ReferencePane />}
      </div>
      <TipLine />
      <TextSheet />
      <BookAsRead />
      <HomeScreenHow />
      <WhatChanged />
    </div>
  );
}

/**
 * What the page shows while it waits. While a section or a book loads over a page already shown, the page is not
 * dimmed (it glared in dark rooms, motion round 8, 1C): it only stops taking taps, and the footline says what is
 * opening, with a small turning circle, after 200 ms (WaitLine in Footline.tsx), so that a short wait shows none.
 * With no book on screen yet (the last book being restored), the book's title and the step show from
 * the start, in place of the text. While a long section's words are marked after it is shown, a line
 * at the top fills, also only after 200 ms.
 */
function Waiting() {
  const open = opening.value;
  // The loading page, from a first opening until the page under it is finished (cover.ts).
  const held = cover.value;
  const loading = reader.busy.value || open !== null;
  // Optional: the tests' stand-in readers have no marking.
  const marking = reader.marking?.value === true;
  const first = held !== null;
  const classes = ['hl-loading-overlay', (loading || first) && 'visible', first && 'first', coverSaysSteps.value && 'says-steps'].filter(Boolean).join(' ');
  return (
    <>
      {/* For the browser tests: the reader is loading or marking (e2e/lib/page.mjs, busy), or the book is open under the
          loading page, which waits for the page to be finished: for the language pack, say (data-hl-finishing). */}
      <div class={classes} aria-live="polite" data-hl-busy={loading || marking || (held !== null && !held.pack) ? '' : undefined} data-hl-finishing={held !== null && open === null ? '' : undefined}>
        {/* Over a page already shown nothing is drawn here: the footline says what is opening (motion round 8, 1C). */}
        {held && <OpeningPage open={held.open} pack={held.pack ? packStep() : undefined} long={coverLong.value} />}
      </div>
      {marking && (
        <div class="hl-marking" role="progressbar" aria-label={MARKING_WORDS} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((reader.markProgress?.value ?? 0) * 100)}>
          <div class="hl-marking-line" style={{ transform: `scaleX(${reader.markProgress?.value ?? 0})` }} />
          <span class="hl-marking-label">{MARKING_WORDS}</span>
        </div>
      )}
    </>
  );
}

/** The loading page's last step while the language pack gets ready, as LanguagePackProgress names it. */
function packStep(): PackStep {
  const code = language.value;
  const state = analyserStates.value[code];
  const progress = state?.kind === 'loading' ? state.progress : 1;
  const name = languageName(code);
  const share = analyserFor(code)?.downloadShare ?? 1;
  const downloading = progress < share && analyserDownloaded.value[code] !== true;
  const size = Math.round(analyserFor(code)?.sizeMb ?? 0);
  return { label: downloading ? `Downloading the ${name} language pack (${size}\u00a0MB)` : `Getting the ${name} language pack ready`, progress };
}
