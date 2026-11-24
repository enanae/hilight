import { useEffect, useRef, useState } from 'preact/hooks';
import { closeBook, markChapterKnown, reader, toggleFocusMode } from '../actions';
import { modal, referenceOpen, togglePanel } from '../state';

/** The reader's toolbar: contents, title, chapter actions and the overflow menu. */
export function Toolbar({ onOpenBook }: { onOpenBook(): void }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuWrap = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onClick = (event: MouseEvent) => {
      if (!(event.target instanceof Node && menuWrap.current?.contains(event.target))) setMenuOpen(false);
    };
    // Captured before the shortcut handler, so that this Escape only closes the menu.
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      setMenuOpen(false);
    };
    document.addEventListener('click', onClick);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('click', onClick);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [menuOpen]);

  /** A menu item's handler that also closes the menu. */
  const item = (run: () => void) => () => {
    setMenuOpen(false);
    run();
  };

  return (
    <div class="reader-toolbar">
      <div class="toolbar-group toolbar-nav">
        <button type="button" id="btn-toc" class="toolbar-btn" title="Table of contents (T)" onClick={() => togglePanel('toc')}>
          ☰<span class="btn-label">Contents</span>
        </button>
        <span id="book-title" class="book-title">
          {reader.book.value?.title}
        </span>
      </div>
      <div class="toolbar-group toolbar-actions">
        <button
          type="button"
          id="btn-mark-known"
          class="toolbar-btn"
          title="Mark all words in this chapter as known (K)"
          onClick={() => markChapterKnown()}
        >
          ✓<span class="btn-label">Mark known</span>
        </button>
        <button type="button" id="btn-review" class="toolbar-btn" title="Enter review mode (Tab)" onClick={() => reader.startReview()}>
          ▶<span class="btn-label">Review</span>
        </button>
        <button
          type="button"
          id="btn-vocab"
          class="toolbar-btn"
          title="Browse and manage your vocabulary list (V)"
          onClick={() => togglePanel('vocab')}
        >
          📚<span class="btn-label">Vocab</span>
        </button>
      </div>
      <div class="toolbar-group toolbar-overflow-wrap" ref={menuWrap}>
        <button
          type="button"
          id="btn-overflow"
          class="toolbar-btn"
          title="More options"
          aria-label="More options"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen(!menuOpen)}
        >
          ⋯
        </button>
        <div id="overflow-menu" class={menuOpen ? 'overflow-menu open' : 'overflow-menu'}>
          <button type="button" id="btn-help" class="overflow-item" title="Keyboard shortcuts (?)" onClick={item(() => (modal.value = 'help'))}>
            ? Help
          </button>
          <button
            type="button"
            id="btn-ref"
            class="overflow-item"
            title="Side-by-side reference pane (R)"
            onClick={item(() => (referenceOpen.value = !referenceOpen.value))}
          >
            📄 Reference
          </button>
          <button type="button" id="btn-focus" class="overflow-item" title="Focus mode (F)" onClick={item(toggleFocusMode)}>
            ◉ Focus
          </button>
          <button
            type="button"
            id="btn-overflow-settings"
            class="overflow-item"
            title="Language & dictionary settings"
            onClick={item(() => (modal.value = 'settings'))}
          >
            ⚙ Settings
          </button>
          <button type="button" id="btn-open-book" class="overflow-item" title="Open a different book" onClick={item(onOpenBook)}>
            📖 Open book
          </button>
          <button type="button" id="btn-close-book" class="overflow-item overflow-danger" title="Close book (W)" onClick={item(closeBook)}>
            ↩ Close book
          </button>
        </div>
      </div>
    </div>
  );
}
