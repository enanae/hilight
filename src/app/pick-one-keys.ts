/**
 * The arrow keys in a pick-one row (a joined row, style guide part 7), as in any group of radio buttons (R23
 * daniel-4): ← → in a row, ↑ ↓ in a column, move to the next or previous cell and pick it, Home and End the first and
 * last; the row wraps round. The other two arrows stay the place's own (↓ from Vocabulary's level filter into its list). A row of cells looks like one control, so the keyboard should treat it as one: Tab, then a press of
 * → and Space, chose the cell Tab landed on. Every joined row of buttons takes them, whoever built it (PickOne.tsx or
 * its own markup); a row of radio inputs has them from the browser already. Not in the word panel, where ← and →
 * step through the words.
 */

const KEYS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End']);

/** The cell to move to from `at` among `count` cells, for a key; null for a key that does not move along this row. */
export function pickOneStep(key: string, at: number, count: number, rtl: boolean, column = false): number | null {
  if (count === 0 || !KEYS.has(key)) return null;
  if (key === 'Home') return 0;
  if (key === 'End') return count - 1;
  const vertical = key === 'ArrowUp' || key === 'ArrowDown';
  if (vertical !== column) return null;
  const forward = key === 'ArrowDown' || key === (rtl ? 'ArrowLeft' : 'ArrowRight');
  return (at + (forward ? 1 : -1) + count) % count;
}

/** Moves along the pick-one row the key was pressed in; true when it was one. */
export function pickOneKey(event: KeyboardEvent): boolean {
  if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || !KEYS.has(event.key)) return false;
  // Inside the book's shadow root (a chapter end's row) the event's target is the host.
  const target = event.composedPath()[0];
  if (!(target instanceof HTMLButtonElement) || target.closest('.hl-popup')) return false;
  const row = target.parentElement;
  if (!row?.classList.contains('joined-row')) return false;
  const cells = [...row.children].filter((cell): cell is HTMLButtonElement => cell instanceof HTMLButtonElement && !cell.disabled);
  const to = pickOneStep(event.key, cells.indexOf(target), cells.length, getComputedStyle(row).direction === 'rtl', row.classList.contains('joined-column'));
  const next = to === null ? undefined : cells[to];
  if (!next) return false;
  event.preventDefault();
  event.stopPropagation();
  if (next === target) return true;
  next.focus();
  // A cell already chosen is not pressed again: in a row where pressing the chosen cell lets it go (Vocabulary's level
  // filter), the arrow would undo the choice.
  if (next.getAttribute('aria-pressed') !== 'true') next.click();
  return true;
}

// Captured on the window, before the page's own keys (the arrows turn the page while reading).
if (typeof window !== 'undefined') window.addEventListener('keydown', pickOneKey, true);
