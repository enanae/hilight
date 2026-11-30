/**
 * The two small surfaces of the toolbar that close on a click outside: the
 * More menu and the Text sheet. Their open state is shared so that the
 * shortcuts and a tap on a word can close them (shortcuts.ts, actions.ts).
 */
import { signal } from '@preact/signals';

export const menuOpen = signal(false);
export const textSheetOpen = signal(false);

/** Close the More menu and the Text sheet; returns whether either was open. */
export function closeLightSurfaces(): boolean {
  const was = menuOpen.value || textSheetOpen.value;
  // Focus inside what closes would be lost with it.
  const active = document.activeElement;
  if (was && active instanceof HTMLElement && active.closest('#overflow-menu, #text-sheet')) active.blur();
  menuOpen.value = false;
  textSheetOpen.value = false;
  return was;
}
