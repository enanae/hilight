/**
 * A list whose rows change places while a finger drags one of them. Moving the dragged row in the document makes Safari
 * on an iPhone forget the finger: the lift never comes, and the row stays where it was, half over the next one (Ane,
 * 27 Dec 2026). So while a row is dragged, every row keeps its place in the document, and its place in the list is
 * drawn with CSS `order`. The list must be a flex or grid container.
 */
import { cloneElement, type JSX } from 'preact';
import { useState } from 'preact/hooks';

/** The keys of the rows in the order they had in the document when the drag began; null while nothing is dragged. */
export function useHeldOrder(): { keys: readonly string[] | null; hold(keys: readonly string[]): void; release(): void } {
  const [keys, setKeys] = useState<readonly string[] | null>(null);
  return { keys, hold: setKeys, release: () => setKeys(null) };
}

/** `rows`, given in the order to show: as they are, or during a drag in their held places with the shown order as a style. */
export function heldInPlace(rows: JSX.Element[], held: readonly string[] | null): JSX.Element[] {
  if (held === null) return rows;
  const placeOf = (row: JSX.Element) => held.indexOf(String(row.key));
  return rows.map((row, order) => cloneElement(row, { style: { order } })).sort((a, b) => placeOf(a) - placeOf(b));
}
