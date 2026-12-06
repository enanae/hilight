import type { JSX } from 'preact';
import { useEffect, useId, useLayoutEffect, useRef } from 'preact/hooks';
import { reader } from '../actions';
import { chooseDirection, directionOf, type Direction } from '../book-direction';
import { keepInView } from '../fit-in-view';
import { textSheetOpen } from '../light-surfaces';
import { lastInput } from '../input-modality';
import { openSettingsAt } from '../state';
import { ColourChoice, SpacingChoice, TextSizeChoice } from './settings/PageTab';
import { FrameHandle, FrameLastRow } from './frame/FrameParts';
import { useSwipeDownToClose } from '../swipe-close';
import { useBackCloses } from '../back-closes';

/**
 * The desk's Text (stories D1 and DD3): text size, colours and line spacing, the very controls of Settings › Try on ›
 * Page, so the two never disagree. It lies over the page just above the footline, with no backdrop, so a change is
 * seen as it is made: on a phone a sheet of the one frame (round E), covering the footline and ending in its own Close
 * row where ⋯ was; a small card at the footline's end elsewhere, closed by the footline's Close (panel-frame.css).
 * "More for the page" opens Settings at Try on › Page for the rest. Escape, a tap on the page (which opens no word,
 * CF10) or Close closes it; focus inside it goes back to the footline.
 */
export function TextSheet() {
  const open = textSheetOpen.value;
  const sheet = useRef<HTMLDivElement>(null);
  // On screen whole, or scrolling inside it: never starting left of the window or above it.
  useLayoutEffect(() => (open ? keepInView(sheet.current) : undefined), [open]);
  useEffect(() => () => void (textSheetOpen.value = false), []);
  // Swipe down and the phone's back close it too (CF7, CF8).
  useSwipeDownToClose(sheet, closeTextSheet, open);
  useBackCloses(open, closeTextSheet);
  useEffect(() => {
    if (!open) return;
    // Opened from the keyboard, the sheet's first control takes focus; opened by a pointer, the page keeps it.
    if (lastInput() === 'keyboard') sheet.current?.querySelector<HTMLElement>('button, input')?.focus({ preventScroll: true });
    const close = closeTextSheet;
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
    <div ref={sheet} id="text-sheet" class={open ? 'text-sheet frame-sheet frame-footline-closes open' : 'text-sheet frame-sheet frame-footline-closes'} role="group" aria-labelledby="text-sheet-title">
      {/* Rendered while open only: its live size readout is a status that would be found on the page otherwise. */}
      {open && (
        <>
          <FrameHandle />
          <div class="frame-head">
            <h2 id="text-sheet-title" class="frame-title sheet-title">
              Text
            </h2>
          </div>
          <div class="frame-body text-sheet-body">
            <DirectionChoice />
            <TextSizeChoice />
            <ColourChoice />
            <SpacingChoice />
            <p class="text-sheet-more">
              <span>More for the page</span>
              <button type="button" class="btn btn-secondary" onClick={openPageSettings}>
                Settings ›
              </button>
            </p>
          </div>
          {/* On a phone it covers the footline and closes from where ⋯ was (CF6); on a computer the footline's Close does. */}
          <FrameLastRow onClose={closeTextSheet} closeName="Close Text" />
        </>
      )}
    </div>
  );
}

/** Close the sheet; focus inside it goes back to the footline, where it came from. */
function closeTextSheet(): void {
  if (document.getElementById('text-sheet')?.contains(document.activeElement)) document.querySelector<HTMLElement>('#footline .footline-row')?.focus();
  textSheetOpen.value = false;
}

const DIRECTIONS: { value: Direction; label: string; word: string }[] = [
  { value: 'down', label: 'Down, right to left', word: '縦書き' },
  { value: 'across', label: 'Across', word: '横書き' },
];

/**
 * Story V4: for a book made in vertical text, which way it is read: down the columns, right to left, or across. Kept
 * for this book; a new one follows how it was made. A pick-one choice, so a joined row.
 */
function DirectionChoice(): JSX.Element | null {
  const id = useId();
  const book = reader.book.value;
  if (!book?.vertical) return null;
  const current = directionOf(book);
  return (
    <div class="try-field direction-field" role="radiogroup" aria-labelledby={id}>
      <p id={id} class="try-label">
        Direction
      </p>
      <div class="joined-row icon-cells direction-choice">
        {DIRECTIONS.map((choice) => (
          <label key={choice.value} class="direction-option">
            <input type="radio" name={id} value={choice.value} checked={current === choice.value} onChange={() => chooseDirection(book, choice.value)} />
            <span class={choice.value === 'down' ? 'direction-word direction-word-down' : 'direction-word'} lang="ja" aria-hidden="true">
              {choice.word}
            </span>
            <span>{choice.label}</span>
          </label>
        ))}
      </div>
      <p class="direction-note">For this book. New Japanese and Chinese books follow how they were made.</p>
    </div>
  );
}

/** Settings at Try on › Page, where the sheet's controls sit beside the rest of the page's settings; closing it opens
 * the sheet again. */
function openPageSettings(): void {
  textSheetOpen.value = false;
  openSettingsAt({ page: 'try', tab: 'page' }, 'text-sheet');
}
