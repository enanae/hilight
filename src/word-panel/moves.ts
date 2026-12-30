/**
 * How things get to their places on a word panel. Nothing else changes place when something is put down: a row that is
 * full takes nothing more, and what is put there as a button becomes an icon if only the icon fits.
 */
import { canStandUnderMore, isButton, part, type Look, type PartId } from './parts';
import { areaOf, areaOfOnly, areaWith, hasItsOwnPlace, isFullRow, isIn, isLooseRow, lookIn, panelOfOnly, rowPlace, SIDES, withArea, withCorner, type Area, type AreaName, type LetterSize, type Panel, type Placed } from './panel';
import { asItFits, fitsInRow, fitsOnLine, lineButtons } from './room';

/** A place on the panel, counted without the part that is moved. */
export type Spot =
  | { on: 'line'; index: number; side?: Placed['side'] }
  | { on: 'shown'; index: number; side?: Placed['side'] }
  | { on: 'row'; row: number; column: number; side?: Placed['side'] }
  | { on: 'newRow'; row: number; side?: Placed['side'] };

/** What decides what fits: the size of the letters, and the panel's width in px. */
export interface Room {
  letters: LetterSize;
  width: number;
}

const LAST = Infinity;

function insert<T>(list: readonly T[], index: number, item: T): T[] {
  return [...list.slice(0, index), item, ...list.slice(index)];
}

const placedAs = (id: PartId, look: Look, side: Placed['side']): Placed => ({ id, look, ...(side && { side }) });

export const areaWithout = (area: Area, id: PartId): Area => areaOfOnly(area, (one) => one !== id);

/** The panel without this part, wherever it stood. */
export const without = (panel: Panel, id: PartId): Panel => panelOfOnly(panel, (one) => one !== id);

/** Sides only count in rows of icons, and there they never cross: what stands first is never further to the right. */
function tidyRow(row: readonly Placed[]): Placed[] {
  let from = 0;
  return row.map(({ id, look, side }) => {
    if (!isLooseRow(row)) return { id, look };
    from = Math.max(from, SIDES.indexOf(side));
    return placedAs(id, look, SIDES[from]);
  });
}

/** First what stands beside the word, then what is under it, and last what is at the right edge, each in the order the reader gave it. */
function tidyLine(line: readonly Placed[]): Placed[] {
  const sided = withCorner(line);
  const those = (...sides: readonly Placed['side'][]) => sided.filter(({ side }) => sides.includes(side));
  return [...those(undefined, 'start'), ...those('under'), ...those('end')];
}

/** Put a part somewhere in an area it is not in. */
export function putIn(area: Area, id: PartId, look: Look, spot: Spot, room: Room): Area {
  if (spot.on === 'shown') return look === 'full' ? { ...area, shown: insert(area.shown, spot.index, id) } : putAmongShown(area, placedAs(id, look, spot.side), spot.index);
  if (spot.on === 'line') return { ...area, line: tidyLine(insert(area.line, spot.index, placedAs(id, look, spot.side))) };
  const placed = placedAs(id, look, spot.side);
  if (spot.on === 'row') {
    const row = area.rows[spot.row]!;
    const fitting = asItFits(placed, (one) => fitsInRow([...row, one], room.letters, room.width));
    if (fitting) return { ...area, rows: area.rows.map((one, index) => (index === spot.row ? tidyRow(insert(one, spot.column, fitting)) : one)) };
  }
  return { ...area, rows: insert(area.rows, spot.row, [placed]) };
}

/** A button between two things that are shown in full: those under it become rows too. */
function putAmongShown(area: Area, placed: Placed, index: number): Area {
  const below = area.shown.slice(index).map((one): Placed[] => [{ id: one, look: 'full' }]);
  return { ...area, shown: area.shown.slice(0, index), rows: [[placed], ...below, ...area.rows] };
}

/** Move a part, or put it on the panel. It keeps the look it is given. */
export function move(panel: Panel, id: PartId, look: Look, to: AreaName, spot: Spot, width: number): Panel {
  const rest = without(panel, id);
  return withArea(rest, to, putIn(areaOf(rest, to), id, look, spot, { letters: panel.letters, width }));
}

/** Beside other buttons where there is room, though never among the levels, the arrows and Close; else in a row of its own, first. */
function roomySpot(area: Area, placed: Placed, { letters, width }: Room): Spot {
  const row = area.rows.findIndex((one) => !one.some(({ id }) => part(id).foot) && fitsInRow([...one, placed], letters, width));
  return row < 0 ? { on: 'newRow', row: 0 } : { on: 'row', row, column: LAST };
}

/** Where something new goes when the reader has not said where. */
function firstSpot(area: Area, id: PartId, look: Look, room: Room): Spot {
  if (look === 'line') return { on: 'line', index: LAST, ...(id !== 'definition' && !hasItsOwnPlace(id) && { side: 'under' }) };
  // The definition is what most readers want first.
  if (look === 'full') return { on: 'shown', index: id === 'definition' ? 0 : area.shown.length };
  if (id !== 'close') return roomySpot(area, { id, look }, room);
  const row = area.rows.length - 1;
  return row >= 0 && fitsInRow([...area.rows[row]!, { id, look }], room.letters, room.width) ? { on: 'row', row, column: LAST } : { on: 'newRow', row: row + 1 };
}

/** What is there to be read arrives in full, since that is how it looks in the list it is chosen from. */
export function firstLook(id: PartId): Look {
  const { reads, onLine } = part(id);
  return onLine ? 'line' : reads ? 'full' : id === 'listen' ? 'icon' : 'name';
}

/** Put a part on the panel where there is room for it. */
export function add(panel: Panel, id: PartId, width: number): Panel {
  const rest = without(panel, id);
  const look = firstLook(id);
  const spot: Spot = id === 'listen' ? { on: 'line', index: 1 } : firstSpot(rest, id, look, { letters: panel.letters, width });
  return move(rest, id, look, 'panel', spot, width);
}

/** Take a part away. It is then under More, where there is one; what is taken away there is nowhere on the panel. */
export function takeAway(panel: Panel, id: PartId, width: number): Panel {
  const rest = without(panel, id);
  if (!isIn(panel, id) || !canStandUnderMore(id) || !isIn(panel, 'more')) return rest;
  const look: Look = part(id).reads ? 'full' : (lookIn(panel, id) ?? 'name');
  return move(rest, id, look, 'more', firstSpot(rest.more, id, look, { letters: panel.letters, width }), width);
}

/** Give a part another look, where it stands (Ane, 29 Dec 2026: "more glitchy and unexpected behaviour"). One that gets too wide for its row gets a row of its own, just above. */
export function withLook(panel: Panel, id: PartId, look: Look, width: number): Panel {
  const name = areaWith(panel, id);
  if (!name || lookIn(areaOf(panel, name), id) === look) return panel;
  return withArea(panel, name, areaWithLook(areaOf(panel, name), id, look, { letters: panel.letters, width }));
}

function areaWithLook(area: Area, id: PartId, look: Look, room: Room): Area {
  const rest = areaWithout(area, id);
  const changed = (row: readonly Placed[]) => row.map((one) => (one.id === id ? { ...one, look } : one));
  if (area.line.some((one) => one.id === id)) {
    const line = changed(area.line);
    if (look === 'line' || (isButton(look) && fitsOnLine(lineButtons({ ...area, line }), room.letters, room.width))) return { ...area, line: tidyLine(line) };
    return putIn(rest, id, look, { on: 'shown', index: 0, side: 'start' }, room);
  }
  const place = rowPlace(area, id);
  if (!place) return putIn(rest, id, look, spotOfShown(area, { id, look }, room), room);
  const row = changed(area.rows[place.row]!);
  if (fitsInRow(row, room.letters, room.width)) return { ...area, rows: area.rows.map((one, index) => (index === place.row ? tidyRow(row) : one)) };
  // Right over the first row is also right under all that is shown in full, which scrolls when there is much of it.
  if (look === 'full' && place.row === 0) return putIn(rest, id, look, { on: 'shown', index: LAST }, room);
  const mates = tidyRow(row.filter((one) => one.id !== id));
  return { ...area, rows: area.rows.flatMap((one, index) => (index !== place.row ? [one] : mates.length > 0 ? [[{ id, look }], mates] : [[{ id, look }]])) };
}

/** Where a button stands that was shown in full: the last one comes first in the row under it, where there is room, and others stay between their neighbours. */
function spotOfShown({ shown, rows }: Area, placed: Placed, { letters, width }: Room): Spot {
  const index = shown.indexOf(placed.id);
  const next = rows[0];
  const joins = index === shown.length - 1 && next && !next.some(({ id }) => part(id).foot) && fitsInRow([placed, ...next], letters, width);
  return joins ? { on: 'row', row: 0, column: 0, side: 'start' } : { on: 'shown', index, side: 'start' };
}

/** The same panel with letters of another size. What no longer fits goes to a row under its own, or down from the word's line. */
export function withLetters(panel: Panel, letters: LetterSize, width: number): Panel {
  const room = { letters, width };
  return { ...panel, letters, ...settled(panel, room), more: settled(panel.more, room) };
}

function settled(area: Area, room: Room): Area {
  let line = area.line;
  let { rows } = area;
  for (let last = lineButtons({ ...area, line }).at(-1); last && !fitsOnLine(lineButtons({ ...area, line }), room.letters, room.width); last = lineButtons({ ...area, line }).at(-1)) {
    const { id, look } = last;
    line = line.filter((one) => one.id !== id);
    rows = putIn({ ...area, rows }, id, look, roomySpot({ ...area, rows }, { id, look }, room), room).rows;
  }
  return { line, shown: area.shown, rows: rows.flatMap((row) => split(row, room)) };
}

function split(row: readonly Placed[], room: Room): Placed[][] {
  if (row.length < 2 || isFullRow(row) || fitsInRow(row, room.letters, room.width)) return [tidyRow(row)];
  let fits = row.length - 1;
  while (fits > 1 && !fitsInRow(row.slice(0, fits), room.letters, room.width)) fits--;
  return [tidyRow(row.slice(0, fits)), ...split(row.slice(fits), room)];
}

/**
 * Put a part back where it stood in an earlier panel. If other things have been moved since, it goes beside a neighbour it
 * had there, and only without one of those to where a new part goes.
 */
export function putBack(panel: Panel, id: PartId, earlier: Panel, width: number): Panel {
  if (JSON.stringify(without(earlier, id)) === JSON.stringify(panel)) return earlier;
  const from = areaWith(earlier, id);
  if (!from) return add(panel, id, width);
  const was = areaOf(earlier, from);
  const now = areaOf(panel, from);
  const look = lookIn(was, id)!;
  const room = { letters: panel.letters, width };
  const spot = spotOnLine(now, was, id, room) ?? spotByNeighbour(now, was, id, room) ?? (was.shown.includes(id) ? { on: 'shown' as const, index: Math.min(was.shown.indexOf(id), now.shown.length) } : null);
  return move(panel, id, look, from, spot ?? firstSpot(now, id, look, room), width);
}

function spotOnLine(now: Area, was: Area, id: PartId, { letters, width }: Room): Spot | null {
  const index = was.line.findIndex((one) => one.id === id);
  const placed = was.line[index];
  if (!placed || (isButton(placed.look) && !fitsOnLine([...lineButtons(now), placed], letters, width))) return null;
  return { on: 'line', index, ...(placed.side && { side: placed.side }) };
}

function spotByNeighbour(now: Area, was: Area, id: PartId, { letters, width }: Room): Spot | null {
  const place = rowPlace(was, id);
  if (!place) return null;
  const mates = was.rows[place.row]!;
  const placed = mates[place.column]!;
  for (const [mate, step] of [[mates[place.column - 1], 1], [mates[place.column + 1], 0]] as const) {
    const at = mate && rowPlace(now, mate.id);
    if (at && fitsInRow([...now.rows[at.row]!, placed], letters, width)) return { on: 'row', row: at.row, column: at.column + step, ...(placed.side && { side: placed.side }) };
  }
  return null;
}
