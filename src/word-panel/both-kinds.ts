/**
 * One panel is for words and for phrases. A reader who changes it while a word is open does not see the parts that are
 * only for phrases, so those keep their place beside the neighbours they had.
 */
import { isFor, type Kind } from './parts';
import { isLooseRow, panelFor, rowPlace, type Area, type Panel, type Placed } from './panel';

/** Change the panel as it is for one of the two. `change` gets the panel without what is only for the other. */
export function changeFor(panel: Panel, kind: Kind, change: (panel: Panel) => Panel): Panel {
  const changed = change(panelFor(panel, kind));
  return { ...changed, ...withUnseen(changed, panel, kind), more: withUnseen(changed.more, panel.more, kind) };
}

function withUnseen(changed: Area, before: Area, kind: Kind): Area {
  const unseen = ({ id }: Placed) => !isFor(id, kind);
  let rows = changed.rows.map((row) => [...row]);
  before.rows.forEach((row, index) => row.forEach((placed, column) => {
    if (unseen(placed)) rows = besideNeighbour(rows, before.rows, placed, index, column);
  }));
  return {
    line: afterNeighbours(changed.line, before.line, ({ id }) => id, unseen),
    shown: afterNeighbours(changed.shown, before.shown, (id) => id, (id) => !isFor(id, kind)),
    rows: rows.map((row) => givingWay(row, unseen)),
  };
}

/** Each unseen thing after the nearest one that stood before it, else first. */
function afterNeighbours<T>(changed: readonly T[], before: readonly T[], nameOf: (item: T) => string, unseen: (item: T) => boolean): T[] {
  const all = [...changed];
  before.forEach((item, index) => {
    if (!unseen(item)) return;
    const neighbour = before.slice(0, index).reverse().map((one) => all.findIndex((other) => nameOf(other) === nameOf(one))).find((at) => at >= 0) ?? -1;
    all.splice(neighbour + 1, 0, item);
  });
  return all;
}

/** After what stood before it in its row, else before what stood after it, else in a row above the next one, else last. */
function besideNeighbour(rows: Placed[][], before: Area['rows'], placed: Placed, index: number, column: number): Placed[][] {
  const place = ({ id }: Placed) => rowPlace({ line: [], shown: [], rows }, id);
  const row = before[index]!;
  for (const [mates, step] of [[row.slice(0, column).reverse(), 1], [row.slice(column + 1), 0]] as const) {
    const at = mates.map(place).find((one) => one !== null);
    if (at) return rows.map((one, n) => (n === at.row ? [...one.slice(0, at.column + step), placed, ...one.slice(at.column + step)] : one));
  }
  const below = before.slice(index + 1).flat().map(place).find((one) => one !== null)?.row ?? rows.length;
  return [...rows.slice(0, below), [placed], ...rows.slice(below)];
}

const SIDES = ['start', undefined, 'end'];

/** In a row of icons, an unseen one gives way to one that was just moved past it. */
function givingWay(row: readonly Placed[], unseen: (placed: Placed) => boolean): Placed[] {
  if (!isLooseRow(row)) return [...row];
  return row.reduceRight<Placed[]>((after, placed) => {
    const next = after[0];
    if (!next || !unseen(placed) || SIDES.indexOf(placed.side) <= SIDES.indexOf(next.side)) return [placed, ...after];
    const { side: _crossed, ...rest } = placed;
    return [{ ...rest, ...(next.side && { side: next.side }) }, ...after];
  }, []);
}
