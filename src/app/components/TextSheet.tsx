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
 */
export function TextButton() {
  const open = textSheetOpen.value;
  const setOpen = (value: boolean) => (textSheetOpen.value = value);
  const wrap = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  useEffect(() => () => void (textSheetOpen.value = false), []);
  // On screen whole, or scrolling inside it: never starting left of the window or ending below it.
  useLayoutEffect(() => (open ? keepInView(sheet.current) : undefined), [open]);

  useEffect(() => {
    if (!open) return;
    const close = () => {
      if (wrap.current?.contains(document.activeElement)) button.current?.focus();
      setOpen(false);
    };
    const onClick = (event: MouseEvent) => {
      if (!(wrap.current && event.composedPath().includes(wrap.current))) close();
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
      <div ref={sheet} id="text-sheet" class={open ? 'text-sheet open' : 'text-sheet'} role="group" aria-label="Text">
        {/* Rendered while open only: its live size readout is a status that would be found on the page otherwise. */}
        {open && (
          <>
            <TextSize preview={false} />
            <ThemeChoice />
            <LineSpacingChoice stacked />
          </>
        )}
      </div>
    </div>
  );
}
