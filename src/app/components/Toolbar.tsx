import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import { closeBook, reader, toggleFocusMode } from '../actions';
import { menuOpen as menuOpenSignal } from '../light-surfaces';
import { opening } from '../opening';
import { focusMode, language, levels, modal, openPractice, panel, referenceOpen, togglePanel } from '../state';
import { focusMenuItem, menuButtonKeyDown, menuKeyDown, type MenuFocus } from '../menu-keys';
import { levelWord, listOf } from './LevelMark';
import { Icon } from './Icon';
import { TextButton } from './TextSheet';
import { keepInView } from '../fit-in-view';
import { startWordMode } from '../word-mode';

/**
 * The reader's toolbar: contents, title, section actions and the overflow
 * menu. Each button shows its name under or beside its icon; the aria-labels
 * are those names. On a narrow screen the title is left out.
 */
export function Toolbar({ onOpenBook }: { onOpenBook(): void }) {
  const menuOpen = menuOpenSignal.value;
  const setMenuOpen = (open: boolean) => (menuOpenSignal.value = open);
  const menuWrap = useRef<HTMLDivElement>(null);
  const menuList = useRef<HTMLDivElement>(null);
  // The menu stays on screen: it scrolls inside where the window is short (fit-in-view.ts).
  useLayoutEffect(() => (menuOpen ? keepInView(menuList.current) : undefined), [menuOpen]);
  /** Which item takes focus when the menu opens from the keyboard (menu-keys.ts). */
  const focusOnOpen = useRef<MenuFocus | null>(null);
  useLayoutEffect(() => {
    const which = focusOnOpen.current;
    focusOnOpen.current = null;
    if (menuOpen && which) focusMenuItem(menuList.current, which);
  }, [menuOpen]);
  /** Close the menu; `refocus`: focus goes back to its button. */
  const closeMenu = (refocus: boolean) => {
    if (refocus) document.getElementById('btn-overflow')?.focus({ preventScroll: true });
    setMenuOpen(false);
  };
  const onMenuKeyDown = (event: KeyboardEvent) => menuKeyDown(event, menuList.current, closeMenu);
  // The toolbar goes with the book: its menu does not stay open for the next one.
  useEffect(() => () => void (menuOpenSignal.value = false), []);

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
    <nav class="reader-toolbar" aria-label="Book">
      <div class="toolbar-group toolbar-nav">
        <button type="button" id="btn-toc" class="toolbar-btn" title="Contents (T)" aria-label="Contents" aria-expanded={panel.value === 'toc'} aria-controls="toc-panel" onClick={() => togglePanel('toc')}>
          <Icon name="contents" /><span class="btn-label">Contents</span>
        </button>
      </div>
      {/* In the middle column of the toolbar's grid (style.css), centred over the text, not between the button groups. */}
      {/* The book's own text: read in its language, and run right to left where it is written so. */}
      <span id="book-title" class="book-title" lang={language.value} dir="auto" title={reader.book.value?.title ?? opening.value?.title ?? undefined}>
        {/* While the last book is restored, its title is known before the book is read. */}
        {reader.book.value?.title ?? opening.value?.title}
      </span>
      <div class="toolbar-end">
      <div class="toolbar-group toolbar-actions">
        {/* Mark known is in the vocabulary panel and on the K key; its place here is the text sheet's. */}
        <TextButton />
        <button type="button" id="btn-review" class="toolbar-btn" title={`Go through the ${listOf(levels.value.slice(0, -1).map((level) => levelWord(levels.value, level.id)))} words one by one, with their definitions (Tab)`} aria-label="Word by word"
          onClick={(event) => {
            // The word-by-word mode's keys work from the page. Pressed from the keyboard, the button would keep Tab and Space for itself.
            event.currentTarget.blur();
            startWordMode();
          }}
        >
          <Icon name="review" /><span class="btn-label">Word by word</span>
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
          aria-haspopup="menu"
          onClick={(event) => {
            // From the keyboard (Enter or Space: a click without a pointer) the first item takes focus.
            if (!menuOpen && event.detail === 0) focusOnOpen.current = 'first';
            setMenuOpen(!menuOpen);
          }}
          onKeyDown={(event) =>
            menuButtonKeyDown(event, (which) => {
              if (menuOpen) return focusMenuItem(menuList.current, which);
              focusOnOpen.current = which;
              setMenuOpen(true);
            })
          }
        >
          <Icon name="more" /><span class="btn-label">More</span>
        </button>
        <div ref={menuList} id="overflow-menu" class={menuOpen ? 'overflow-menu open' : 'overflow-menu'} role="menu" aria-label="More" onKeyDown={onMenuKeyDown}>
          {/* Placeholder text, for the writer. */}
          <button type="button" id="btn-practice" class="overflow-item" role="menuitem" tabIndex={-1} aria-keyshortcuts="L" title="Practise your saved words with cards (L)" onClick={item(openPractice)}>
            <Icon name="practice" /> Practice
          </button>
          <button type="button" id="btn-help" class="overflow-item" role="menuitem" tabIndex={-1} title="How to read, go word by word, and use shortcuts (?)" onClick={item(() => (modal.value = 'help'))}>
            <Icon name="help" /> Help
          </button>
          <button
            type="button"
            id="btn-ref"
            class="overflow-item"
            role="menuitemcheckbox"
            tabIndex={-1}
            title="Open a second book or translation side by side (R)"
            aria-checked={referenceOpen.value}
            onClick={item(() => (referenceOpen.value = !referenceOpen.value))}
          >
            <Icon name="reference" /> Reference
          </button>
          <button type="button" id="btn-focus" class="overflow-item" role="menuitemcheckbox" tabIndex={-1} title="Hide the top and bottom bars while reading (F)" aria-checked={focusMode.value} onClick={item(toggleFocusMode)}>
            <Icon name="focus" /> Focus
          </button>
          <button
            type="button"
            id="btn-overflow-settings"
            class="overflow-item"
            role="menuitem"
            tabIndex={-1}
            title="Appearance, language, word data & dictionary settings"
            onClick={item(() => (modal.value = 'settings'))}
          >
            <Icon name="settings" /> Settings
          </button>
          <button type="button" id="btn-open-book" class="overflow-item" role="menuitem" tabIndex={-1} title="Open another epub book (your place here is saved)" onClick={item(onOpenBook)}>
            <Icon name="open-book" /> Open book
          </button>
          <button type="button" id="btn-close-book" class="overflow-item" role="menuitem" tabIndex={-1} title="Close this book and return to the start screen (W)" onClick={item(closeBook)}>
            <Icon name="close-book" /> Close book
          </button>
        </div>
      </div>
      </div>
    </nav>
  );
}
