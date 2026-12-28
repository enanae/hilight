/**
 * How every sheet closes, in one place: a sheet is what rises over part of a page, with a handle on a phone. Each used
 * to write its own part of this, and four of them forgot the phone's Back, which then left HiLight or ended the
 * practice under the sheet (25 Dec 2026). A new sheet calls one of these two; tests/sheets-close-alike.test.ts fails
 * when it does not.
 */
import type { RefObject } from 'preact';
import { useEffect, useLayoutEffect } from 'preact/hooks';
import { useBackCloses } from '../back-closes';
import { useEscapeCloses } from '../escape';
import { keepInView } from '../fit-in-view';
import { focusReturn } from '../focus';
import { lastInput } from '../input-modality';
import { useSwipeDownToClose } from '../use-swipe-down';

interface SheetOptions {
  /** Whether the sheet is open, for one that stays mounted while closed. */
  open?: boolean;
  /** One step back inside the sheet (a note being written), taken by Escape and Back before they close it. */
  stepBack?: (() => void) | null;
  /** The control that takes the focus when the sheet was opened from the keyboard: its first, unless named here. */
  firstFocus?: RefObject<HTMLElement | null>;
}

/** Escape, the phone's Back and a swipe down from the handle each close the sheet, and nothing under it. */
export function useSheetCloses(sheet: RefObject<HTMLElement | null>, close: () => void, { open = true, stepBack = null, firstFocus }: SheetOptions = {}): void {
  useSwipeDownToClose(sheet, close, open);
  useBackCloses(open, close);
  useBackCloses(open && stepBack !== null, () => stepBack?.());
  useEscapeCloses(open, () => (stepBack ?? close)());
  useEffect(() => {
    if (!open || lastInput() !== 'keyboard') return;
    const first = firstFocus ? firstFocus.current : sheet.current?.querySelector<HTMLElement>('input, button');
    first?.focus({ preventScroll: true });
  }, [open]);
}

/**
 * A sheet over the page above the footline (BookAsRead.tsx, HomeScreenHow.tsx): closed as every sheet, and by a click
 * outside it; kept in view while open, the keys then going back to what opened it or the page (focus.ts).
 */
export function useSheet(open: boolean, sheet: RefObject<HTMLElement | null>, close: () => void): void {
  useLayoutEffect(() => (open ? keepInView(sheet.current) : undefined), [open]);
  useLayoutEffect(() => (open && sheet.current ? focusReturn(sheet.current) : undefined), [open]);
  useSheetCloses(sheet, close, { open });
  useEffect(() => {
    if (!open) return;
    const onClick = (event: MouseEvent) => {
      if (!(sheet.current && event.composedPath().includes(sheet.current))) close();
    };
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, [open]);
}
