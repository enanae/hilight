import type { RefObject } from 'preact';
import { useEffect, useLayoutEffect } from 'preact/hooks';
import { keepInView } from '../fit-in-view';
import { lastInput } from '../input-modality';

/**
 * A sheet over the page above the footline (BookAsRead.tsx, HomeScreenHow.tsx): kept in view while open, its first
 * control focused when it was opened from the keyboard, and closed by Escape or a click outside it. `escapeWaits`:
 * something inside it takes Escape first (a menu open in it).
 */
export function useSheet(open: boolean, sheet: RefObject<HTMLElement | null>, close: () => void, escapeWaits: () => boolean = () => false): void {
  useLayoutEffect(() => (open ? keepInView(sheet.current) : undefined), [open]);
  useEffect(() => {
    if (!open) return;
    if (lastInput() === 'keyboard') sheet.current?.querySelector<HTMLElement>('input, button')?.focus({ preventScroll: true });
    const onClick = (event: MouseEvent) => {
      if (!(sheet.current && event.composedPath().includes(sheet.current))) close();
    };
    // Captured before the shortcut handler, so that this Escape only closes the sheet.
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || escapeWaits()) return;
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
}

/** Focus inside a sheet that closes would be lost with it: it goes to the footline, where the sheet came from. */
export function focusBackToFootline(sheet: HTMLElement | null): void {
  if (sheet?.contains(document.activeElement)) document.querySelector<HTMLElement>('#footline .footline-row')?.focus();
}
