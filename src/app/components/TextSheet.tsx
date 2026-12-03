import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import { keepInView } from '../fit-in-view';
import { textSheetOpen } from '../light-surfaces';
import { lastInput } from '../input-modality';
import { requestSettingsPlace } from '../settings-book';
import { modal } from '../state';
import { ColourChoice, SpacingChoice, TextSizeChoice } from './settings/PageTab';

/**
 * The desk's Text (stories D1 and DD3): text size, colours and line spacing, the very controls of Settings › Try on ›
 * Page, so the two never disagree. It lies over the page just above the footline, with no backdrop, so a change is
 * seen as it is made: the screen's width on a phone, a small card at the footline's end elsewhere
 * (reading-screen.css). Its last row opens Settings at Try on › Page for the rest. Escape, a click outside it or the
 * footline's Close closes it; focus inside it goes back to the footline.
 */
export function TextSheet() {
  const open = textSheetOpen.value;
  const sheet = useRef<HTMLDivElement>(null);
  // On screen whole, or scrolling inside it: never starting left of the window or above it.
  useLayoutEffect(() => (open ? keepInView(sheet.current) : undefined), [open]);
  useEffect(() => () => void (textSheetOpen.value = false), []);
  useEffect(() => {
    if (!open) return;
    // Opened from the keyboard, the sheet's first control takes focus; opened by a pointer, the page keeps it.
    if (lastInput() === 'keyboard') sheet.current?.querySelector<HTMLElement>('button, input')?.focus({ preventScroll: true });
    const close = () => {
      if (sheet.current?.contains(document.activeElement)) document.querySelector<HTMLElement>('#footline .footline-row')?.focus();
      textSheetOpen.value = false;
    };
    const onClick = (event: MouseEvent) => {
      const path = event.composedPath();
      const footline = document.getElementById('footline');
      if (!((sheet.current && path.includes(sheet.current)) || (footline && path.includes(footline)))) close();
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
    <div ref={sheet} id="text-sheet" class={open ? 'text-sheet open' : 'text-sheet'} role="group" aria-labelledby="text-sheet-title">
      {/* Rendered while open only: its live size readout is a status that would be found on the page otherwise. */}
      {open && (
        <>
          <h2 id="text-sheet-title" class="sheet-title">
            Text
          </h2>
          <TextSizeChoice />
          <ColourChoice />
          <SpacingChoice />
          <p class="text-sheet-more">
            <span>Fonts, margins and more</span>
            <button type="button" class="btn btn-secondary" onClick={openPageSettings}>
              Settings ›
            </button>
          </p>
        </>
      )}
    </div>
  );
}

/** Settings at Try on › Page, where the sheet's controls sit beside the rest of the page's settings. */
function openPageSettings(): void {
  textSheetOpen.value = false;
  requestSettingsPlace({ page: 'try', tab: 'page' });
  modal.value = 'settings';
}
