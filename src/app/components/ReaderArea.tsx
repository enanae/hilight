import { useLayoutEffect, useRef } from 'preact/hooks';
import { reader, toggleFocusMode } from '../actions';
import { opening, type OpeningStep } from '../opening';
import { LINE_SPACINGS, focusMode, fontSize, justify, language, lineSpacing, referenceOpen, referenceSplit } from '../state';
import { AnalyserProgress, BottomBar } from './BottomBar';
import { Icon } from './Icon';
import { TipLine } from './TipLine';
import { ReferencePane } from './ReferencePane';
import { Toolbar } from './Toolbar';
import { TextSheet } from './TextSheet';

/** Placeholder text, for the writer's review: what the reader waits for while a book opens. */
export const OPENING_STEPS: Record<OpeningStep, string> = {
  unpack: 'Opening the book…',
  read: 'Loading chapter…',
};
/** Placeholder text, for the writer's review: beside the line that fills while a long chapter's words are marked. */
export const MARKING_WORDS = 'Marking words…';

/**
 * Keep the toolbar's height in --hl-toolbar-height on the main area, where the side panels read it to open
 * below the toolbar (style.css); 0 while it is hidden (focus mode). Returns the cleanup.
 */
function keepToolbarHeight(area: HTMLElement): () => void {
  const toolbar = area.querySelector<HTMLElement>('.reader-toolbar');
  const main = area.parentElement;
  if (!toolbar || !main || typeof ResizeObserver === 'undefined') return () => {};
  const update = () => main.style.setProperty('--hl-toolbar-height', `${toolbar.getBoundingClientRect().height}px`);
  const observer = new ResizeObserver(update);
  observer.observe(toolbar);
  update();
  return () => {
    observer.disconnect();
    main.style.removeProperty('--hl-toolbar-height');
  };
}

/**
 * The reading screen. It stays mounted while no book is open (hidden), so
 * the reader has its elements before a book is restored.
 */
export function ReaderArea({ open, onOpenBook }: { open: boolean; onOpenBook(): void }) {
  const scroller = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);

  // A layout effect runs during render(), before main.tsx restores the last book.
  useLayoutEffect(() => reader.mount({ scroller: scroller.current!, host: host.current! }), []);
  const area = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => keepToolbarHeight(area.current!), []);

  const split = referenceOpen.value && !focusMode.value ? referenceSplit.value : null;
  // The page's heading for a screen reader: the book's title (the start screen's "HiLight" is hidden while reading).
  const title = reader.book.value?.title ?? opening.value?.title ?? null;

  return (
    <div ref={area} id="reader-area" class={open ? 'reader-area open' : 'reader-area'}>
      {open && title && (
        <h1 class="visually-hidden" lang={language.value} dir="auto">
          {title}
        </h1>
      )}
      <div id="focus-bar" class="focus-bar">
        <button type="button" id="btn-exit-focus" class="toolbar-btn" title="Show the full toolbar and bottom bar again (F)" aria-label="Exit focus mode" onClick={toggleFocusMode}>
          <Icon name="exit-focus" />
        </button>
        <AnalyserProgress />
      </div>
      <Toolbar onOpenBook={onOpenBook} />
      <TextSheet besideToolbar />
      <div
        id="reader-content-area"
        class={referenceOpen.value ? 'reader-content-area ref-open' : 'reader-content-area'}
        style={{ '--hl-font-size': `${fontSize.value}px`, '--hl-line-factor': String(LINE_SPACINGS[lineSpacing.value]) }}
      >
        <div class="main-reader-pane" style={split === null ? undefined : { flex: `0 0 ${split * 100}%` }}>
          <div class="epub-viewer">
            {/* Focused by a click in the text, so that Shift+Tab goes from there to the toolbar; not a Tab stop of its own. */}
            <div ref={scroller} class="epub-scroller" tabIndex={-1}>
              {/* The book's stylesheet reads the reader's settings from these (book-theme.css, book-words.css). */}
              <div ref={host} data-justify={justify.value === 'auto' ? undefined : justify.value} />
            </div>
            <Waiting />
          </div>
          <TipLine host={host} scroller={scroller} />
          <BottomBar />
        </div>
        {referenceOpen.value && <ReferencePane />}
      </div>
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
