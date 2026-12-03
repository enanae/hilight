/**
 * The word list's keys on a computer (story W2, frame 2A): ↑ and ↓ move through the list (a blue edge on the row),
 * Enter opens the row's sentence and then its entry, Escape goes back one step and then closes, / goes to the
 * search, and 1, 2, 3 set the level of the word in focus.
 */

/** What the list shows, as far as its keys need to know. */
export interface ListView {
  /** The rows' keys, in order. */
  rows: readonly string[];
  /** The row the keys are on, by its key. */
  focused: string | null;
  /** The row whose sentence is open. */
  peeked: string | null;
  /** Whether a word's entry is shown in place of the list. */
  entry: boolean;
  /** Whether the reader opened the sentence; one the list opened on (story W3) is no step of theirs to go back. */
  peekedByReader?: boolean;
}

export type ListAction =
  | { kind: 'focus'; key: string }
  | { kind: 'peek'; key: string }
  | { kind: 'entry'; key: string }
  | { kind: 'back' }
  | { kind: 'close-peek' }
  | { kind: 'close' }
  | { kind: 'search' }
  | { kind: 'level'; key: string | null; index: number };

/**
 * What a key does to the list, or null when the list leaves it alone. `digit` is the key's level digit (1 to 9),
 * if it is one; a level digit acts on the entry's word when an entry is shown (key null), else on the row in
 * focus or the one whose sentence is open.
 */
export function listKeyAction(key: string, digit: number | null, view: ListView): ListAction | null {
  if (key === 'Escape') {
    if (view.entry) return { kind: 'back' };
    if (view.peeked !== null && view.peekedByReader !== false) return { kind: 'close-peek' };
    return { kind: 'close' };
  }
  if (digit !== null) {
    if (view.entry) return { kind: 'level', key: null, index: digit - 1 };
    const target = view.focused ?? view.peeked;
    return target === null ? null : { kind: 'level', key: target, index: digit - 1 };
  }
  if (view.entry) return null;
  if (key === '/') return { kind: 'search' };
  if (key === 'ArrowDown' || key === 'ArrowUp') {
    if (view.rows.length === 0) return null;
    const from = view.rows.indexOf(view.focused ?? view.peeked ?? '');
    const step = key === 'ArrowDown' ? 1 : -1;
    const to = from < 0 ? (step > 0 ? 0 : view.rows.length - 1) : Math.min(view.rows.length - 1, Math.max(0, from + step));
    return { kind: 'focus', key: view.rows[to]! };
  }
  if (key === 'Enter' && view.focused !== null) {
    return view.peeked === view.focused ? { kind: 'entry', key: view.focused } : { kind: 'peek', key: view.focused };
  }
  return null;
}
