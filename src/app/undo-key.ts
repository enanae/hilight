/**
 * Z, or Ctrl+Z (⌘Z), presses the named Undo on screen (R23 daniel-5): in the word panel's line, the message line
 * above the footline, or a message in its own place. Sort words had its own Z and the reader expected the same key
 * while reading. The key presses the one Undo button (UndoButton.tsx), so the key does exactly what the button does
 * and nothing when no Undo is offered. A place with its own Z (Sort's Undo, its data-key from action-keys.ts) keeps it; a text field keeps
 * Ctrl+Z for its own text.
 */
import { dataKey, isActionKey, keyOf } from './action-keys';

/** Whether the key is Z or Ctrl+Z / ⌘Z, not Shift (Ctrl+Shift+Z is redo) and not Alt. */
export function isUndoKey(event: Pick<KeyboardEvent, 'key' | 'shiftKey' | 'altKey' | 'repeat'>): boolean {
  return isActionKey(keyOf(event), 'undo') && !event.shiftKey && !event.altKey && !event.repeat;
}

function isTextField(target: EventTarget | undefined): boolean {
  return target instanceof HTMLElement && (target.isContentEditable || target.closest('input, textarea, select, [contenteditable="true"]') !== null);
}

function shown(element: Element): boolean {
  return element instanceof HTMLElement && !element.closest('[inert]') && element.getClientRects().length > 0;
}

/** Every element matching `selector` in the page and in the book's shadow roots (a chapter end's messages). */
function everywhere<T extends Element>(selector: string): T[] {
  const found = [...document.querySelectorAll<T>(selector)];
  for (const host of document.querySelectorAll('[data-chapter-rows]')) found.push(...(host.shadowRoot?.querySelectorAll<T>(selector) ?? []));
  return found;
}

/** The Undo the key presses: the one in the open dialog, if one is open, else the last one drawn; null when none is shown. */
export function undoOnScreen(): HTMLButtonElement | null {
  const buttons = everywhere<HTMLButtonElement>('button.undo-button').filter((button) => !button.disabled && shown(button));
  const dialog = [...document.querySelectorAll('dialog[open]')].at(-1);
  const inDialog = dialog ? buttons.filter((button) => dialog.contains(button)) : [];
  return (inDialog.length > 0 ? inDialog : buttons).at(-1) ?? null;
}

/** Presses the Undo on screen for Z or Ctrl+Z; true when the key was taken. */
export function undoByKey(event: KeyboardEvent): boolean {
  if (!isUndoKey(event) || event.defaultPrevented) return false;
  if (isTextField(event.composedPath()[0])) return false;
  // Sort words answers Z with its own Undo, which names the last answer.
  if (everywhere(`button[data-key="${dataKey('undo')}"]`).some(shown)) return false;
  const button = undoOnScreen();
  if (!button) return false;
  event.preventDefault();
  event.stopPropagation();
  button.click();
  return true;
}
