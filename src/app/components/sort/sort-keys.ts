/**
 * Sort's keys (story SP12), only while the sort has the focus and whatever the case: ← or A Unknown, → or D Known, I Ignore
 * (the word panel's key for it: one key for one action everywhere, Ane 17 Dec), N Next word, Z Undo, Enter and Space to go on, 1 2 3… for the levels. Each key presses the button that carries it
 * (data-key, or a level's aria-keyshortcuts), so that every key has a button that does the same, and the button
 * shows it was pressed.
 */
import { arrowKeyOf } from '../../action-keys';

/** The name a key goes by on its button: a letter in lower case, " " as Space, A and D as the arrows they stand for. */
export function keyName(event: Pick<KeyboardEvent, 'key'> & { code?: string }): string {
  if (event.key === ' ') return 'Space';
  const key = arrowKeyOf(event);
  return key.length === 1 ? key.toLowerCase() : key;
}

/** The button a key presses, under root; null when none carries it or it is turned off. */
export function buttonFor(root: ParentNode, key: string): HTMLButtonElement | null {
  const quoted = JSON.stringify(key);
  const button = root.querySelector<HTMLButtonElement>(`button[data-key=${quoted}], button[aria-keyshortcuts=${quoted}]`);
  return button && !button.disabled ? button : null;
}

/**
 * Press the button a key stands for; true when it has one. A focused button keeps its own Enter and Space. A key held
 * down presses once: each answer is saved at once, and the words after it were not read.
 */
export function pressFor(root: HTMLElement, event: KeyboardEvent): boolean {
  if (event.ctrlKey || event.metaKey || event.altKey) return false;
  const target = event.target as Element | null;
  if (target?.closest('input, select, textarea')) return false;
  const key = keyName(event);
  if ((key === 'Enter' || key === 'Space') && target?.closest('button')) return false;
  // The frame around the sort holds its Undo and Ignore on a phone (FrameSlot); the sort itself, anywhere else.
  const button = buttonFor(root, key) ?? buttonFor(root.closest('.frame') ?? root, key);
  if (!button) return false;
  event.preventDefault();
  event.stopPropagation();
  if (!event.repeat) button.click();
  return true;
}
