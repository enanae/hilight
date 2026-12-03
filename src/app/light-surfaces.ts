/**
 * The small surfaces of the reading screen that close on a click outside: the desk (Footline.tsx), the shelf
 * (RunningHead.tsx) and the Text sheet. Their open state is shared so that the shortcuts and a tap on a word can
 * close them (shortcuts.ts, actions.ts).
 */
import { signal } from '@preact/signals';

export const deskOpen = signal(false);
export const shelfOpen = signal(false);
export const textSheetOpen = signal(false);

/** Close the desk, the shelf and the Text sheet; returns whether any was open. */
export function closeLightSurfaces(): boolean {
  const was = deskOpen.value || shelfOpen.value || textSheetOpen.value;
  // Focus inside what closes would be lost with it.
  const active = document.activeElement;
  if (was && active instanceof HTMLElement && active.closest('#desk, #shelf, #text-sheet')) active.blur();
  deskOpen.value = false;
  shelfOpen.value = false;
  textSheetOpen.value = false;
  return was;
}
