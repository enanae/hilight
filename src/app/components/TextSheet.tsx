import { signal } from '@preact/signals';
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import { keepInView } from '../fit-in-view';
import { textSheetOpen } from '../light-surfaces';
import { LineSpacingChoice, TextSize } from './AppearanceControls';
import { ThemeChoice } from './ThemeChoice';

/**
 * The toolbar's "Aa" button and its sheet: text size, colour scheme and line
 * spacing, the same controls and settings as in Settings. The page stays
 * visible behind it, with no backdrop, so a change is seen as it is made.
 * On a phone it is a sheet at the bottom of the screen, elsewhere a small
 * card under the button (style.css). Escape, a click outside or the button
 * closes it; focus inside it goes back to the button.
 *
 * On a phone the sheet is drawn beside the toolbar, not in it (ReaderArea.tsx):
 * iOS 18 Safari places a fixed element inside a container (the toolbar has
 * container-type, style.css) against the container rather than the screen,
 * which put the sheet above the top of the screen with the toolbar at the top.
 */
export function TextButton() {
  const open = textSheetOpen.value;
  const setOpen = (value: boolean) => (textSheetOpen.value = value);
  const wrap = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => () => void (textSheetOpen.value = false), []);

  useEffect(() => {
    if (!open) return;
    const close = () => {
      if (wrap.current?.contains(document.activeElement) || sheetElement()?.contains(document.activeElement)) button.current?.focus();
      setOpen(false);
    };
    const onClick = (event: MouseEvent) => {
      const path = event.composedPath();
      const sheet = sheetElement();
      if (!((wrap.current && path.includes(wrap.current)) || (sheet && path.includes(sheet)))) close();
    };
    // Captured before the shortcut handler, so that this Escape only closes the sheet.
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      close();
    };
    document.addEventListener('click', onClick);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('click', onClick);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [open]);

  return (
    <div class="text-sheet-wrap" ref={wrap}>
      {/* Placeholder text (the name "Text" and the tooltip), for the writer's review. */}
      <button
        ref={button}
        type="button"
        id="btn-text"
        class="toolbar-btn"
        title="Text size, colour scheme and line spacing"
        aria-label="Text"
        aria-expanded={open}
        aria-controls="text-sheet"
        onClick={() => setOpen(!open)}
      >
        <span class="text-glyph" aria-hidden="true">
          Aa
        </span>
        <span class="btn-label">Text</span>
      </button>
      <TextSheet besideToolbar={false} />
    </div>
  );
}

/** Phone widths, where the sheet is fixed to the bottom of the screen (style.css). */
const PHONE_QUERY = typeof window.matchMedia === 'function' ? window.matchMedia('(max-width: 599.98px)') : null;
const onPhone = signal(PHONE_QUERY?.matches ?? false);
PHONE_QUERY?.addEventListener('change', () => (onPhone.value = PHONE_QUERY.matches));

function sheetElement(): HTMLElement | null {
  return document.getElementById('text-sheet');
}

/**
 * The sheet itself: under the button (`besideToolbar` false) on a wider screen,
 * after the toolbar (`besideToolbar` true) on a phone; the other one draws nothing.
 */
export function TextSheet({ besideToolbar }: { besideToolbar: boolean }) {
  const open = textSheetOpen.value;
  const sheet = useRef<HTMLDivElement>(null);
  const shown = besideToolbar === onPhone.value;
  // On screen whole, or scrolling inside it: never starting left of the window or ending below it.
  useLayoutEffect(() => (open && shown ? keepInView(sheet.current) : undefined), [open, shown]);
  if (!shown) return null;
  return (
    <div ref={sheet} id="text-sheet" class={open ? 'text-sheet open' : 'text-sheet'} role="group" aria-label="Text">
      {/* Rendered while open only: its live size readout is a status that would be found on the page otherwise. */}
      {open && (
        <>
          <TextSize preview={false} />
          <ThemeChoice />
          <LineSpacingChoice />
        </>
      )}
    </div>
  );
}
