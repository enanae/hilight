import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import { reader } from '../actions';
import { OPENING_STEP_ORDER, frameTitle, opening, type Opening, type OpeningFrom, type OpeningStep } from '../opening';
import { makeRoomForColumn } from '../page-room';
import { PANEL_RESIZED } from '../panel-width';
import { fontSize, justify, language, LINE_SPACINGS, lineSpacing, panel, practiceAnswerHidden, referenceOpen, referenceSplit } from '../state';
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

/** The steps of opening a book, as the page names them (story O1). */
export const OPENING_STEPS: Record<OpeningStep, string> = {
  unpack: 'Book opened',
  start: 'Finding where the story starts',
  mark: 'Marking the words you know',
};
/** How far the bar is along at each step. */
const OPENING_PROGRESS: Record<OpeningStep, number> = { unpack: 0.15, start: 0.45, mark: 0.75 };
const FROM: Record<OpeningFrom, string> = { files: 'from Files', device: 'kept on this device', starter: 'from the starter books' };

/** "1.4 MB", "640 KB": a file's size as the page says it. */
export function fileSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/** Placeholder text, for the writer's review: beside the line that fills while a long chapter's words are marked. */
export const MARKING_WORDS = 'Marking words…';

/**
 * The reading screen. It stays mounted while no book is open (hidden), so
 * the reader has its elements before a book is restored.
 */
export function ReaderArea({ open, onOpenBook }: { open: boolean; onOpenBook(): void }) {
  const scroller = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);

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
  useLayoutEffect(() => (columnOpen ? makeRoomForColumn(scroller.current!, host.current!, { onScreen: () => reader.placeOnScreen(), hold: (at) => reader.holdPlace(at) }) : undefined), [columnOpen]);
  // A place opened over another (Help over Vocabulary), or closed back to it: the page makes room for the widest again.
  useLayoutEffect(() => {
    if (columnOpen) window.dispatchEvent(new Event(PANEL_RESIZED));
  }, [panel.value, columnPlace.value]);

  const split = referenceOpen.value ? referenceSplit.value : null;
  // The page's heading for a screen reader: the book's title (the start screen's "HiLight" is hidden while reading).
  const book = reader.book.value;
  const title = frameTitle(book && titleOf(book), opening.value);

  return (
    // A right-to-left book's footline puts ⋯ at the left: what rises from it (Text) rises there too (reading-screen.css).
    <div id="reader-area" class={['reader-area', open && 'open', open && reader.rtl.value && 'book-rtl'].filter(Boolean).join(' ')}>
      {open && title && (
        <h1 class="visually-hidden" lang={language.value} dir="auto">
          {title}
        </h1>
      )}
      <RunningHead onOpenBook={onOpenBook} />
      {/* Before the text in the document, so that Shift+Tab goes from the text to the footline and a screen reader hears
          the place before the page; shown at the foot (reading-screen.css, order). */}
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
  const loading = reader.busy.value || open !== null;
  // Optional: the tests' stand-in readers have no marking.
  const marking = reader.marking?.value === true;
  const first = open?.first === true;
  return (
    <>
      {/* For the browser tests: the reader is loading or marking (e2e/lib/page.mjs, busy). */}
      <div class={`hl-loading-overlay${loading ? ' visible' : ''}${first ? ' first' : ''}`} aria-live="polite" data-hl-busy={loading || marking ? '' : undefined}>
        {/* Over a page already shown nothing is drawn here: the footline says what is opening (motion round 8, 1C). */}
        {first && <OpeningPage open={open} />}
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

/**
 * In the page's place while a book opens with none on screen (story O1): the book's title (the file's name until the
 * title is read), where it came from and its size, a bar, and the three steps with the current one in bold.
 */
function OpeningPage({ open }: { open: Opening }) {
  const at = OPENING_STEP_ORDER.indexOf(open.step);
  const name = open.title ?? open.file?.name ?? null;
  const { file } = open;
  const from = file ? [FROM[file.from], file.size > 0 ? fileSize(file.size) : null].filter(Boolean).join(' · ') : null;
  return (
    <>
      {name && <p class="hl-opening-title">{name}</p>}
      {from && <p class="hl-opening-from">{from}</p>}
      <div class="hl-opening-bar" aria-hidden="true">
        <b style={{ width: `${OPENING_PROGRESS[open.step] * 100}%` }} />
      </div>
      <ol class="hl-opening-steps">
        {OPENING_STEP_ORDER.map((step, i) => (
          <li key={step} class={i < at ? 'done' : i === at ? 'now' : undefined} aria-current={i === at ? 'step' : undefined}>
            {step === 'unpack' && i === at ? 'Opening the book' : OPENING_STEPS[step]}
          </li>
        ))}
      </ol>
    </>
  );
}
