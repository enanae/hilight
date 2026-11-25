/**
 * Whether the reader last used the keyboard or a pointer, and whether the
 * focused element got focus from the keyboard: what :focus-visible says,
 * which jsdom cannot tell. The definition popup takes focus only when opened
 * from the keyboard; the shortcuts leave Tab, Enter and Space to a control
 * only when it was focused from the keyboard.
 */
let last: 'keyboard' | 'pointer' = 'pointer';
/** The element that last took focus while the keyboard was in use; null after a pointer focused something. */
let keyboardFocused: EventTarget | null = null;

export function lastInput(): 'keyboard' | 'pointer' {
  return last;
}

/** Whether the target took focus from the keyboard (by Tab, or by a key that moved focus there). */
export function focusedByKeyboard(target: EventTarget | null): boolean {
  return target !== null && target === keyboardFocused;
}

// Captured on the window, before any handler sees the event. Focus inside a
// shadow root is seen at its host, as keydown events are.
window.addEventListener('keydown', () => (last = 'keyboard'), true);
window.addEventListener('pointerdown', () => (last = 'pointer'), true);
window.addEventListener('focusin', (event) => (keyboardFocused = last === 'keyboard' ? event.target : null), true);
