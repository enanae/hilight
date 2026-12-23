import type { JSX } from 'preact';
import { useEffect, useId, useLayoutEffect, useRef } from 'preact/hooks';
import { reader } from '../book-reader';
import { leaveAfterRemoval, stopLeaving } from '../../motion';
import { chooseDirection, directionOf, type Direction } from '../book-direction';
import { keepInView } from '../fit-in-view';
import { textSheetOpen } from '../light-surfaces';
import { lastInput } from '../input-modality';
import { openSettingsAt } from '../state';
import { ColourChoice, SpacingChoice, TextSizeChoice } from './settings/PageTab';
import { Icon } from './Icon';
import { FrameHandle, FrameLastRow } from './frame/FrameParts';
import { useSwipeDownToClose } from '../swipe-close';
import { useBackCloses } from '../back-closes';
import { COMPUTER_SCREEN } from '../../screen-size';

/**
 * The desk's Text (stories D1 and DD3): text size, colours and line spacing, the very controls of Settings › Try on ›
 * Page, so the two never disagree. It lies over the page just above the footline, with no backdrop, so a change is
 * seen as it is made: on a phone a sheet of the one frame (round E), covering the footline and ending in its own Close
 * row where ⋯ was; a small card at the footline's end elsewhere, closed by the footline's Close (panel-frame.css).
 * "More for the page" opens Settings at Try on › Page for the rest. Escape, a tap on the page (which opens no word,
 * CF10) or Close closes it; focus inside it goes back to the footline.
 */
export function TextSheet() {
  useEffect(() => () => void (textSheetOpen.value = false), []);
  // Drawn while open only: it leaves as a copy when it closes (motion.ts), as a place does, and its live size readout
  // is a status that would be found on the page otherwise.
  return textSheetOpen.value ? <OpenTextSheet /> : null;
}

/** On a computer Text is a small card above the footline's end (panel-frame.css); on a phone a sheet at the bottom. */
const CARD_QUERY = COMPUTER_SCREEN;
/** The sheet's name for its copy on the way out (motion.ts). */
const TEXT = 'Text';

function OpenTextSheet() {
  const sheet = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const box = sheet.current!;
    // Opened again while still leaving: only this one shows.
    stopLeaving(TEXT);
    // On screen whole, or scrolling inside it: never starting left of the window or above it.
    const stopKeeping = keepInView(box);
    return () => {
      stopKeeping();
      // Goes back the way it came (motion.css): down on a phone, sinking into the footline as it fades on a computer.
      leaveAfterRemoval(box, window.matchMedia?.(CARD_QUERY).matches ? 'sink' : 'down', TEXT);
    };
  }, []);
  // Swipe down and the phone's back close it too (CF7, CF8).
  useSwipeDownToClose(sheet, closeTextSheet);
  useBackCloses(true, closeTextSheet);
  useEffect(() => {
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
  }, []);
  return (
    <div ref={sheet} id="text-sheet" class="text-sheet frame-sheet frame-footline-closes open" role="group" aria-labelledby="text-sheet-title">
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
          <span>More page settings</span>
          <button type="button" class="btn btn-secondary" onClick={openPageSettings}>
            Settings
            <Icon name="chevron-right" class="btn-arrow" />
          </button>
        </p>
      </div>
      {/* On a phone it covers the footline and closes from where ⋯ was (CF6); on a computer the footline's Close does. */}
      <FrameLastRow onClose={closeTextSheet} closeName="Close Text" />
    </div>
  );
}

/** Close the sheet; focus inside it goes back to the footline, where it came from. */
function closeTextSheet(): void {
  if (document.getElementById('text-sheet')?.contains(document.activeElement)) document.querySelector<HTMLElement>('#footline .footline-row')?.focus();
  textSheetOpen.value = false;
}

const DIRECTIONS: { value: Direction; label: string; word: string }[] = [
  { value: 'down', label: 'Vertical, right to left', word: '縦書き' },
  { value: 'across', label: 'Horizontal', word: '横書き' },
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
      <p class="direction-note">For this book only</p>
    </div>
  );
}

/** Settings at Try on › Page, where the sheet's controls sit beside the rest of the page's settings; closing it opens
 * the sheet again. */
function openPageSettings(): void {
  textSheetOpen.value = false;
  openSettingsAt({ page: 'text' }, 'text-sheet');
}
