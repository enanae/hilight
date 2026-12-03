import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import { reader } from '../actions';
import { opening, type OpeningStep } from '../opening';
import { makeRoomForColumn } from '../page-room';
import { fontSize, justify, language, LINE_SPACINGS, lineSpacing, modal, panel, referenceOpen, referenceSplit } from '../state';
import { Footline } from './Footline';
import { RunningHead } from './RunningHead';
import { TipLine } from './TipLine';
import { ReferencePane } from './ReferencePane';
import { WhatChanged } from './WhatChanged';
import { TextSheet } from './TextSheet';

/** Placeholder text, for the writer's review: what the reader waits for while a book opens. */
export const OPENING_STEPS: Record<OpeningStep, string> = {
  unpack: 'Opening the book…',
  read: 'Loading chapter…',
};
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

  // Contents, Vocabulary or Practice open wider than a phone: the page steps left if the column would cover line ends (W1).
  const columnOpen = open && (panel.value !== null || modal.value === 'practice');
  useEffect(() => (columnOpen ? makeRoomForColumn(scroller.current!, host.current!) : undefined), [columnOpen]);

  const split = referenceOpen.value ? referenceSplit.value : null;
  // The page's heading for a screen reader: the book's title (the start screen's "HiLight" is hidden while reading).
  const title = reader.book.value?.title ?? opening.value?.title ?? null;

  return (
    <div id="reader-area" class={open ? 'reader-area open' : 'reader-area'}>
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
          <div class="epub-viewer">
            {/* Focused by a click in the text, so that Shift+Tab goes from there to the footline; not a Tab stop of its own. */}
            <div ref={scroller} class="epub-scroller" tabIndex={-1}>
              {/* The book's stylesheet reads the reader's settings from these (book-theme.css, book-words.css). */}
              <div ref={host} class="book-host" data-justify={justify.value === 'auto' ? undefined : justify.value} />
            </div>
            <Waiting />
          </div>
        </div>
        {referenceOpen.value && <ReferencePane />}
      </div>
      <TipLine host={host} scroller={scroller} />
      <TextSheet />
      <WhatChanged />
    </div>
  );
}

/**
 * What the page shows while it waits. While a section or a book loads, the page on screen dims at
 * once (style.css) and a spinner with the step joins it after 200 ms, so that a short wait shows none.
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
        {first && open.title && <p class="hl-opening-title">{open.title}</p>}
        <div class="hl-loading-spinner" aria-hidden="true" />
        {open && <p class="hl-loading-step">{OPENING_STEPS[open.step]}</p>}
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
