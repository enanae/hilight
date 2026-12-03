/**
 * The small surfaces of the reading screen that close on a click outside: the desk (Footline.tsx), the shelf
 * (RunningHead.tsx), the Text sheet and the sheet "This book, as HiLight read it" (BookAsRead.tsx). Their open state is shared so that the shortcuts and a tap on a word can
 * close them (shortcuts.ts, actions.ts).
 */
import { signal } from '@preact/signals';

export const deskOpen = signal(false);
export const shelfOpen = signal(false);
export const textSheetOpen = signal(false);
/** The sheet "This book, as HiLight read it" (story O2), opened from the slip's Change. */
export const bookAsReadOpen = signal(false);

/** Close the desk, the shelf and the sheets; returns whether any was open. */
export function closeLightSurfaces(): boolean {
  const was = deskOpen.value || shelfOpen.value || textSheetOpen.value || bookAsReadOpen.value;
  // Focus inside what closes would be lost with it.
  const active = document.activeElement;
  if (was && active instanceof HTMLElement && active.closest('#desk, #shelf, #text-sheet, #book-as-read')) active.blur();
  deskOpen.value = false;
  shelfOpen.value = false;
  textSheetOpen.value = false;
  bookAsReadOpen.value = false;
  return was;
}
