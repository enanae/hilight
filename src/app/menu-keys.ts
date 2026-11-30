/**
 * The keys of a menu opened from a button (the toolbar's More, the vocabulary
 * panel's ⋯ and the definition popup's ⋯): opened from the keyboard, focus
 * goes to its first item (or its last, with the up arrow on the button); the
 * arrows, Home and End move between the items, going round at the ends; Enter
 * and Space press the item (they are buttons); Tab closes the menu and gives
 * focus back to its button. Escape is each menu's own (it closes the menu
 * before anything under it).
 */

/** Which item takes focus when a menu opens from the keyboard. */
export type MenuFocus = 'first' | 'last';

/** The menu's items that can take focus, in order. */
export function menuItems(menu: Element | null): HTMLElement[] {
  if (!menu) return [];
  return [...menu.querySelectorAll<HTMLElement>('[role^="menuitem"]')].filter((item) => !(item as HTMLButtonElement).disabled);
}

/** Focus the menu's first or last item. */
export function focusMenuItem(menu: Element | null, which: MenuFocus): void {
  const items = menuItems(menu);
  items[which === 'first' ? 0 : items.length - 1]?.focus({ preventScroll: true });
}

/**
 * A key pressed inside an open menu. `close(refocus)`: closes the menu, giving
 * focus back to its button when `refocus`. The keys it takes go no further
 * (the arrows also step through words, shortcuts.ts).
 */
export function menuKeyDown(event: KeyboardEvent, menu: Element | null, close: (refocus: boolean) => void): void {
  const items = menuItems(menu);
  if (items.length === 0) return;
  const at = items.indexOf(document.activeElement as HTMLElement);
  let to: number | null = null;
  if (event.key === 'ArrowDown') to = (at + 1) % items.length;
  else if (event.key === 'ArrowUp') to = at <= 0 ? items.length - 1 : at - 1;
  else if (event.key === 'Home') to = 0;
  else if (event.key === 'End') to = items.length - 1;
  else if (event.key === 'Tab') {
    event.preventDefault();
    event.stopPropagation();
    close(true);
    return;
  }
  if (to === null) return;
  event.preventDefault();
  event.stopPropagation();
  items[to]?.focus({ preventScroll: true });
}

/**
 * A key pressed on the menu's button: the down arrow opens the menu on its
 * first item, the up arrow on its last. `open(which)` opens it (or, when it is
 * open, focuses that item). Returns whether the key was taken.
 */
export function menuButtonKeyDown(event: KeyboardEvent, open: (which: MenuFocus) => void): boolean {
  if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return false;
  event.preventDefault();
  event.stopPropagation();
  open(event.key === 'ArrowDown' ? 'first' : 'last');
  return true;
}
