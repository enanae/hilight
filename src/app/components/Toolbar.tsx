import { useEffect, useRef, useState } from 'preact/hooks';
import { sectionNoun } from '../../reader/reader';
import { closeBook, markChapterKnown, reader, toggleFocusMode } from '../actions';
import { focusMode, levels, markUnknown, modal, panel, referenceOpen, togglePanel } from '../state';
import { levelWord, listOf } from './LevelMark';
import { LanguageSelect } from './Header';
import { Icon } from './Icon';

/**
 * The reader's toolbar: contents, title, section actions and the overflow
 * menu. Each button shows its name under or beside its icon; the aria-labels
 * are those names. On a narrow screen the title is left out.
 */
export function Toolbar({ onOpenBook }: { onOpenBook(): void }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuWrap = useRef<HTMLDivElement>(null);
  const noun = sectionNoun(reader.book.value);
  const chapter = reader.partLabel.value;
  const chapterName = chapter ? `“${chapter}”` : `this ${noun}`;

  useEffect(() => {
    if (!menuOpen) return;
    const onClick = (event: MouseEvent) => {
      if (!(event.target instanceof Node && menuWrap.current?.contains(event.target))) setMenuOpen(false);
    };
    // Captured before the shortcut handler, so that this Escape only closes the menu.
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      // Focus inside the menu would be lost when it hides: it goes back to the menu's button.
      if (menuWrap.current?.contains(document.activeElement)) document.getElementById('btn-overflow')?.focus();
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
        <button type="button" id="btn-toc" class="toolbar-btn" title="Contents (T)" aria-label="Contents" aria-expanded={panel.value === 'toc'} aria-controls="toc-panel" onClick={() => togglePanel('toc')}>
          <Icon name="contents" /><span class="btn-label">Contents</span>
        </button>
      </div>
      {/* In the middle column of the toolbar's grid (style.css), centred over the text, not between the button groups. */}
      <span id="book-title" class="book-title" title={reader.book.value?.title}>
        {reader.book.value?.title}
      </span>
      <div class="toolbar-end">
      <div class="toolbar-group toolbar-actions">
        <button
          type="button"
          id="btn-mark-known"
          class="toolbar-btn"
          title={`Mark all unknown words in ${chapterName} as known (K)`}
          aria-label="Mark known"
          onClick={() => markChapterKnown()}
        >
          <Icon name="mark-known" /><span class="btn-label">Mark known</span>
        </button>
        <button type="button" id="btn-review" class="toolbar-btn" title={`Step through ${listOf(levels.value.slice(0, -1).map((level) => levelWord(levels.value, level.id)))} words one by one (Tab)`} aria-label="Review"
          onClick={(event) => {
            // Review moves a ring over the words with Tab. Pressed from the keyboard, the button would keep Tab for itself.
            event.currentTarget.blur();
            reader.startReview();
          }}
        >
          <Icon name="review" /><span class="btn-label">Review</span>
        </button>
        <button
          type="button"
          id="btn-vocab"
          class="toolbar-btn"
          title="Browse and manage your vocabulary (V)"
          aria-label="Vocab"
          aria-expanded={panel.value === 'vocab'}
          aria-controls="vocab-panel"
          onClick={() => togglePanel('vocab')}
        >
          <Icon name="vocabulary" /><span class="btn-label">Vocab</span>
        </button>
      </div>
      <div class="toolbar-group toolbar-overflow-wrap" ref={menuWrap}>
        <button
          type="button"
          id="btn-overflow"
          class="toolbar-btn"
          title="More options"
          aria-label="More"
          aria-expanded={menuOpen}
          aria-controls="overflow-menu"
          onClick={() => setMenuOpen(!menuOpen)}
        >
          <Icon name="more" /><span class="btn-label">More</span>
        </button>
        <div id="overflow-menu" class={menuOpen ? 'overflow-menu open' : 'overflow-menu'}>
          <label class="overflow-item overflow-language" title="Change the language used for this book">
            <Icon name="language" />
            <LanguageSelect id="overflow-lang" />
          </label>
          <button type="button" id="btn-help" class="overflow-item" title="How to read, review, and use shortcuts (?)" onClick={item(() => (modal.value = 'help'))}>
            <Icon name="help" /> Help
          </button>
          <button
            type="button"
            id="btn-ref"
            class="overflow-item"
            title="Open a second book or translation side by side (R)"
            aria-pressed={referenceOpen.value}
            onClick={item(() => (referenceOpen.value = !referenceOpen.value))}
          >
            <Icon name="reference" /> Reference
          </button>
          <button type="button" id="btn-focus" class="overflow-item" title="Hide the top and bottom bars while reading (F)" aria-pressed={focusMode.value} onClick={item(toggleFocusMode)}>
            <Icon name="focus" /> Focus
          </button>
          {/* The setting from Settings, where the reader is: a check when on; the menu stays open, so the page can be seen changing. */}
          <button
            type="button"
            id="btn-mark-unknown"
            class="overflow-item overflow-check"
            role="menuitemcheckbox"
            aria-checked={markUnknown.value}
            onClick={() => (markUnknown.value = !markUnknown.value)}
          >
            <span class="overflow-check-box" aria-hidden="true">
              {markUnknown.value && <Icon name="check" />}
            </span>{' '}
            Underline unknown words
          </button>
          <button
            type="button"
            id="btn-overflow-settings"
            class="overflow-item"
            title="Appearance, language, word data & dictionary settings"
            onClick={item(() => (modal.value = 'settings'))}
          >
            <Icon name="settings" /> Settings
          </button>
          <button type="button" id="btn-open-book" class="overflow-item" title="Open another epub book (your place here is saved)" onClick={item(onOpenBook)}>
            <Icon name="open-book" /> Open book
          </button>
          <button type="button" id="btn-close-book" class="overflow-item overflow-danger" title="Close this book and return to the start screen (W)" onClick={item(closeBook)}>
            <Icon name="close-book" /> Close book
          </button>
        </div>
      </div>
      </div>
    </div>
  );
}
