import { useLayoutEffect, useRef } from 'preact/hooks';
import { reader, toggleFocusMode } from '../actions';
import { LINE_SPACINGS, focusMode, fontSize, justify, lineSpacing, markUnknown, modal, panel, referenceOpen, referenceSplit, togglePanel } from '../state';
import { AnalyserProgress, BottomBar } from './BottomBar';
import { Icon } from './Icon';
import { ReferencePane } from './ReferencePane';
import { Toolbar } from './Toolbar';

/**
 * The reading screen. It stays mounted while no book is open (hidden), so
 * the reader has its elements before a book is restored.
 */
export function ReaderArea({ open, onOpenBook }: { open: boolean; onOpenBook(): void }) {
  const scroller = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);

  // A layout effect runs during render(), before main.tsx restores the last book.
  useLayoutEffect(() => reader.mount({ scroller: scroller.current!, host: host.current! }), []);

  const split = referenceOpen.value && !focusMode.value ? referenceSplit.value : null;

  return (
    <div id="reader-area" class={open ? 'reader-area open' : 'reader-area'}>
      <div id="focus-bar" class="focus-bar">
        <button type="button" id="btn-exit-focus" class="toolbar-btn" title="Show the full toolbar and bottom bar again (F)" aria-label="Exit focus mode" onClick={toggleFocusMode}>
          <Icon name="exit-focus" /><span class="btn-label">Exit focus</span>
        </button>
        <button
          type="button"
          id="btn-focus-toc"
          class="toolbar-btn"
          title="Contents (T)"
          aria-label="Contents"
          aria-expanded={panel.value === 'toc'}
          aria-controls="toc-panel"
          onClick={() => togglePanel('toc')}
        >
          <Icon name="contents" /><span class="btn-label">Contents</span>
        </button>
        <button
          type="button"
          id="btn-focus-vocab"
          class="toolbar-btn"
          title="Browse and manage your vocabulary (V)"
          aria-label="Vocab"
          aria-expanded={panel.value === 'vocab'}
          aria-controls="vocab-panel"
          onClick={() => togglePanel('vocab')}
        >
          <Icon name="vocabulary" /><span class="btn-label">Vocab</span>
        </button>
        <button
          type="button"
          id="btn-focus-help"
          class="toolbar-btn"
          title="How to read, review, and use shortcuts (?)"
          aria-label="Help"
          onClick={() => (modal.value = modal.value === 'help' ? null : 'help')}
        >
          <Icon name="help" /><span class="btn-label">Help</span>
        </button>
        <AnalyserProgress />
      </div>
      <Toolbar onOpenBook={onOpenBook} />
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
              <div ref={host} data-unknown={markUnknown.value ? undefined : 'hide'} data-justify={justify.value === 'auto' ? undefined : justify.value} />
            </div>
            <div class={reader.busy.value ? 'hl-loading-overlay visible' : 'hl-loading-overlay'} aria-hidden="true">
              <div class="hl-loading-spinner" />
            </div>
          </div>
          <BottomBar />
        </div>
        {referenceOpen.value && <ReferencePane />}
      </div>
    </div>
  );
}
