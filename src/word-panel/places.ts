/**
 * Where a thing can be put down on a word panel, and which of those places a finger means.
 *
 * It is asked of a drawing of the panel made when the thing was picked up, and nothing on the panel moves while it is held,
 * so a point on the screen has the same answer whichever way the finger came. A place is a line: an upright one beside a
 * button, or a level one between two rows. Each knows the panel it gives, so what is shown is what will happen (Ane,
 * 29 Dec 2026: "all this breaks user trust and makes the app feel unpredictable").
 */
import { canStandOnLine, canStandUnderMore, isButton, looksOf, type Look, type PartId } from './parts';
import { areaOf, hasItsOwnPlace, isLooseRow, lookIn, rowPlace, SIDES, type Area, type AreaName, type LetterSize, type Panel, type Placed } from './panel';
import { areaWithout, move, type Spot } from './moves';
import { asItFits, besideWord, fitsBesideWord, fitsOnLine, lineButtons } from './room';

export interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
  /** It is in the part of the panel that scrolls. */
  scrolls?: boolean;
}

export interface DrawnPart {
  id: PartId;
  box: Box;
}

/** One line of things, from left to right: the word's line, or a row. */
export interface DrawnRow {
  box: Box;
  parts: readonly DrawnPart[];
}

/** What there is to see of the panel itself, or of what More has opened. A part that has nothing to say here is not in it. */
export interface DrawnArea {
  box: Box;
  /** The word's own line, without what is written under it. */
  line: DrawnRow | null;
  shown: readonly DrawnPart[];
  rows: readonly DrawnRow[];
}

export type DrawnPanel = Record<AreaName, DrawnArea | null>;

export interface Held {
  id: PartId;
  look: Look;
  /** The panel as it was when the thing was picked up, whether the thing was on it or not. */
  panel: Panel;
  /** px. The panel's width, without the space along its edges. */
  width: number;
}

export interface Place {
  /** `beside`: between buttons, with an upright line. `row`: a row of its own, with a level line. */
  kind: 'beside' | 'row';
  box: Box;
  /** px from the left: where the upright line is. */
  x: number;
  /** From where to where the finger means this place, when it is beside something. */
  span: readonly [number, number];
  /** What it will stand between. */
  mates: readonly [PartId | undefined, PartId | undefined];
  /** The panel that letting go gives, and how the thing looks on it. */
  panel: Panel;
  look: Look;
  /** Letting go here changes nothing. */
  isHome: boolean;
}

/** A line of buttons, or the gap between two rows. One without places has no room for the thing. */
export interface Strip {
  box: Box;
  isGap: boolean;
  /** px. Half as high as the rows beside a gap. */
  half: number;
  places: readonly Place[];
}

interface Wanted {
  kind: Place['kind'];
  box: Box;
  half: number;
  x: number;
  span: readonly [number, number];
  mates: Place['mates'];
  spot: Spot;
  look: Look;
}

const middle = ({ left, right }: Box): number => (left + right) / 2;
const height = ({ top, bottom }: Box): number => bottom - top;
const level = ({ top, bottom }: Box): number => (top + bottom) / 2;

/** px. A line is drawn this far from what it stands beside. */
const LINE = 4;
/** px along each side of the panel, inside its edges. */
const INSET = 12;
/** px. Half of a row, where there is none to measure. */
const HALF_ROW = 22;
/** px. The same for a line written under the word. */
const WRITTEN = 13;
/** px. Right of what stands on the word's line, before the place at the line's far end. */
const TO_THE_END = 24;

/** Written out with the word, or shown in full, it is no button and shares no row. The definition does. */
const sharesRow = (id: PartId, look: Look): boolean => isButton(look) || id === 'definition';

/** Every place for the thing, by the line of buttons or the gap it is in, and the lines that have no room for it. */
export function stripsFor(held: Held, drawn: DrawnPanel): Strip[] {
  const strips: { box: Box; isGap: boolean; half: number; places: Place[] }[] = [];
  const stripAt = (box: Box, isGap: boolean, half: number) => {
    const found = strips.find((one) => one.isGap === isGap && one.box.top === box.top && one.box.bottom === box.bottom);
    if (found) return found;
    const made = { box, isGap, half, places: [] };
    strips.push(made);
    return made;
  };
  for (const { half, ...place } of placesFor(held, drawn)) stripAt(place.box, place.kind === 'row', half).places.push(place);
  if (!sharesRow(held.id, held.look)) return strips;
  for (const box of linesOfButtons(held, drawn)) {
    if (!strips.some((one) => !one.isGap && Math.abs(level(one.box) - level(box)) < 2 * LINE)) strips.push({ box, isGap: false, half: 0, places: [] });
  }
  return strips;
}

/** The lines that a reader could expect to take such a thing. The levels fill a row of their own. */
function linesOfButtons({ id, panel }: Held, { panel: itself, more }: DrawnPanel): Box[] {
  const line = itself?.line && canStandOnLine(id) ? [wordsLine(itself.line)] : [];
  if (id === 'levels') return line;
  const rows = [...(itself?.rows ?? []).map((row) => ({ row, area: panel })), ...(more?.rows ?? []).map((row) => ({ row, area: panel.more }))];
  const takesMore = ({ row, area }: { row: DrawnRow; area: Area }) => row.parts.some((one) => one.id !== id) && lookIn(area, row.parts[0]!.id) !== 'full';
  return [...line, ...rows.filter(takesMore).map(({ row }) => row.box)];
}

function placesFor(held: Held, drawn: DrawnPanel): (Place & { half: number })[] {
  const before = JSON.stringify(held.panel);
  return (['panel', 'more'] as const).flatMap((name) => {
    const area = drawn[name];
    if (!area || (name === 'more' && !canStandUnderMore(held.id))) return [];
    return wantedIn(area, areaOf(held.panel, name), held).flatMap((wanted) => {
      const given = whatItGives(wanted, name, held, area);
      return given ? [{ ...wanted, ...given, isHome: JSON.stringify(given.panel) === before }] : [];
    });
  });
}

/** The panel after the thing is let go there; null when it would not stand where the line is. */
function whatItGives({ kind, spot, look, mates }: Wanted, name: AreaName, { id, panel, width }: Held, drawn: DrawnArea): { panel: Panel; look: Look } | null {
  const given = (wanted: Look) => {
    const moved = move(panel, id, wanted, name, spot, width);
    return { panel: moved, look: lookIn(areaOf(moved, name), id)! };
  };
  if (spot.on === 'shown') return given(look);
  if (spot.on === 'line') {
    if (spot.side === 'under' || !isButton(look)) return given(look);
    // A long word leaves less room beside it than the panel counts with, and then only the icon may fit.
    return [look, 'icon' as const].map(given).find((one) => fitsBesideWord(besideWord(one.panel), one.panel.letters, width, wordWidth(drawn))) ?? null;
  }
  const one = given(look);
  return standsThere(areaOf(one.panel, name), id, kind, mates) ? one : null;
}

const wordWidth = ({ line }: DrawnArea): number => {
  const word = line?.parts.find(({ id }) => id === 'word');
  return word ? word.box.right - word.box.left : 0;
};

/** Beside the ones it was meant for, or alone in its row. In a row of icons, one on another side of the row is no neighbour. */
function standsThere(area: Area, id: PartId, kind: Place['kind'], [before, after]: Place['mates']): boolean {
  const place = rowPlace(area, id);
  if (!place) return false;
  const row = area.rows[place.row]!;
  if (kind === 'row') return row.length === 1;
  const isBeside = (mate: PartId | undefined, there: Placed | undefined) => !mate || there?.id === mate || there?.side !== row[place.column]!.side;
  return row.length > 1 && isBeside(before, row[place.column - 1]) && isBeside(after, row[place.column + 1]);
}

interface Setting {
  id: PartId;
  /** How it looks among the rows: the definition is written out there too, and shares a row with buttons. */
  look: Look;
  drawn: DrawnArea;
  /** What is arranged there, and the same without the thing. */
  area: Area;
  rest: Area;
  letters: LetterSize;
  width: number;
}

/** Every line that could take the thing, before it is asked what putting it there would give. */
function wantedIn(drawn: DrawnArea, area: Area, { id, look, panel, width }: Held): Wanted[] {
  const as: Look = isButton(look) ? look : id === 'definition' ? 'line' : 'full';
  const here: Setting = { id, look: as, drawn, area, rest: areaWithout(area, id), letters: panel.letters, width };
  // What is to be read can also be written out with the word.
  const withWord: Setting = as === 'full' && looksOf(id).includes('line') ? { ...here, look: 'line' } : here;
  return [...beforeWord(withWord), ...onWordsLine(withWord), ...inOneGap(underWord(withWord), amongShown(here)), ...amongRows(here)];
}

/** Where the first row begins right under the word, the left half of that gap is for what stands under the word, and its line is as short. */
function inOneGap(under: readonly Wanted[], rows: readonly Wanted[]): Wanted[] {
  const [below, first] = [under.find(({ kind }) => kind === 'row'), rows[0]];
  if (!below || !first || Math.abs(level(below.box) - level(first.box)) > WRITTEN) return [...under, ...rows];
  const { box, half, x } = first;
  return [{ ...below, half, box: { ...box, right: x }, x: (box.left + x) / 2, span: [-Infinity, x] }, { ...first, span: [x, Infinity] }, ...rows.slice(1)];
}

const NOBODY: Place['mates'] = [undefined, undefined];

/** An upright line, and the span in which a finger means it. */
const beside = (box: Box, x: number, spot: Spot, look: Look, mates: Place['mates'], span: Wanted['span']): Wanted => ({ kind: 'beside', box, half: 0, x, spot, look, mates, span });

/** A level line, over all of the panel or a part of it. */
function across({ box }: DrawnArea, y: number, half: number, spot: Spot, look: Look, scrolls = false, [from, to]: readonly [number, number] = [0, 1]): Wanted {
  const start = box.left + INSET;
  const width = box.right - INSET - start;
  const line = { left: start + width * from, right: start + width * to, top: y - LINE / 2, bottom: y + LINE / 2, scrolls };
  return { kind: 'row', box: line, half, x: middle(line), spot, look, mates: NOBODY, span: [line.left, line.right] };
}

/** A row of its own. An icon does not fill it, so there it also gets a side. */
function rowOfItsOwn({ id, look, drawn }: Setting, y: number, half: number, spot: Spot & { on: 'shown' | 'newRow' }, scrolls = false): Wanted[] {
  if (!isLooseRow([{ id, look }])) return [across(drawn, y, half, spot, look, scrolls)];
  return SIDES.map((side, third) => across(drawn, y, half, { ...spot, ...(side && { side }) }, look, scrolls, [third / 3, (third + 1) / 3]));
}

/** As high as the word, whatever is written under it. */
function wordsLine({ box, parts }: DrawnRow): Box {
  const word = parts.find(({ id }) => id === 'word')!.box;
  return { ...box, top: Math.min(box.top, word.top), bottom: Math.min(box.bottom, word.bottom + LINE) };
}

/** Between what stands on the word's own line. What comes after the definition is at the line's right edge. */
function onWordsLine({ id, look: asked, drawn, area, rest, letters, width }: Setting): Wanted[] {
  if (!drawn.line || asked === 'full' || !canStandOnLine(id) || hasItsOwnPlace(id)) return [];
  const look = asked === 'line' ? asked : asItFits({ id, look: asked }, (one) => fitsOnLine([...lineButtons(rest), one], letters, width))?.look;
  if (!look) return [];
  const box = wordsLine(drawn.line);
  const boxOf = new Map(drawn.line.parts.map((one) => [one.id, one.box]));
  const there = area.line.filter((one) => one.id !== id && one.side !== 'under' && boxOf.has(one.id) && boxOf.get(one.id)!.top < box.bottom).map((one) => ({ ...one, box: boxOf.get(one.id)!, index: rest.line.findIndex((other) => other.id === one.id) }));
  const near = there.filter(({ side }) => side !== 'end');
  const atEnd = there.filter(({ side }) => side === 'end');
  const far = rest.line.filter(({ side }) => side !== 'end').length;
  const last = near.at(-1)!;
  const lines: { x: number; spot: Spot; mates: Place['mates'] }[] = [
    ...(id === 'definition' ? [] : [{ x: Math.max(drawn.box.left, near[0]!.box.left) - LINE, spot: { on: 'line' as const, index: near[0]!.index }, mates: [undefined, near[0]!.id] as const }]),
    ...near.flatMap((one, n) => {
      const next = near[n + 1];
      // The definition comes after everything beside the word, so there is only one place for it.
      if (one.id === 'definition' || (id === 'definition' && next)) return [];
      return [{ x: next ? (one.box.right + next.box.left) / 2 : one.box.right + LINE, spot: { on: 'line' as const, index: one.index + 1 }, mates: [one.id, next?.id] as const }];
    }),
  ];
  if (id !== 'definition' || isButton(look)) {
    atEnd.forEach((one, n) => lines.push({ x: one.box.left - LINE, spot: { on: 'line', index: far + n, side: 'end' }, mates: [atEnd[n - 1]?.id, one.id] }));
    lines.push({ x: Math.max(box.right - LINE, last.box.right + TO_THE_END), spot: { on: 'line', index: far + atEnd.length, side: 'end' }, mates: [atEnd.at(-1)?.id, undefined] });
  }
  /** From the middle of what stands before the line, or halfway to the line before it. */
  const border = (mate: PartId | undefined, x: number, other: number | undefined, none: number) => (mate ? middle(boxOf.get(mate)!) : other === undefined ? none : (other + x) / 2);
  return lines.map(({ x, spot, mates }, n) => beside(box, x, spot, look, mates, [border(mates[0], x, lines[n - 1]?.x, -Infinity), border(mates[1], x, lines[n + 1]?.x, Infinity)]));
}

function beforeWord({ id, look, drawn }: Setting): Wanted[] {
  if (!drawn.line || look !== 'line' || id !== 'article') return [];
  const word = drawn.line.parts.find((one) => one.id === 'word')!.box;
  return [beside(wordsLine(drawn.line), word.left - LINE, { on: 'line', index: Infinity }, 'line', [undefined, 'word'], [-Infinity, middle(word)])];
}

/** Right under the word: a level line where nothing is yet, else between the things that are. The definition has a line of its own there. */
function underWord({ id, look, drawn, area, rest }: Setting): Wanted[] {
  if (!drawn.line || look === 'full' || id === 'article' || !looksOf(id).includes('line')) return [];
  if (id === 'wordParts') {
    const here = drawn.line.parts.find((one) => one.id === id)?.box;
    return [across(drawn, here ? level(here) : drawn.line.box.bottom, WRITTEN, { on: 'line', index: Infinity }, look)];
  }
  const under = new Set(rest.line.filter(({ side }) => side === 'under').map((one) => one.id));
  const things = drawn.line.parts.filter((one) => under.has(one.id));
  const spotAt = (index: number): Spot => ({ on: 'line', index, side: 'under' });
  const indexOf = (one: DrawnPart) => rest.line.findIndex((other) => other.id === one.id);
  const levelAt = (y: number, index: number) => across(drawn, y, WRITTEN, spotAt(index), look);
  if (things.length === 0) {
    const here = area.line.some((one) => one.id === id && one.side === 'under') && drawn.line.parts.find((one) => one.id === id)?.box;
    if (here) return [levelAt(level(here), Infinity)];
    // A button gets a row there.
    return isButton(look) ? [] : [levelAt(wordsLine(drawn.line).bottom, Infinity)];
  }
  return linesOf(things).flatMap((line) => {
    const box = { ...line[0]!.box, top: Math.min(...line.map((one) => one.box.top)), bottom: Math.max(...line.map((one) => one.box.bottom)), left: drawn.line!.box.left, right: drawn.line!.box.right };
    if (id === 'definition' || line.some((one) => one.id === 'definition')) return [levelAt(box.top, indexOf(line[0]!)), levelAt(box.bottom, indexOf(line.at(-1)!) + 1)];
    return Array.from({ length: line.length + 1 }, (_, at) => {
      const [before, after] = [line[at - 1], line[at]];
      const x = before && after ? (before.box.right + after.box.left) / 2 : after ? after.box.left - LINE : before!.box.right + LINE;
      return beside(box, x, spotAt(after ? indexOf(after) : indexOf(before!) + 1), look, [before?.id, after?.id], [before ? middle(before.box) : -Infinity, after ? middle(after.box) : Infinity]);
    });
  });
}

/** The same things, line by line as they are drawn. */
function linesOf(things: readonly DrawnPart[]): DrawnPart[][] {
  const lines: DrawnPart[][] = [];
  for (const one of things) {
    const line = lines.at(-1);
    if (line && level(one.box) < line[0]!.box.bottom) line.push(one);
    else lines.push([one]);
  }
  return lines;
}

/** Over and between the things that are shown in full, and after the last one. */
function amongShown(here: Setting): Wanted[] {
  const { id, look, drawn, rest } = here;
  const shown = drawn.shown.filter((one) => one.id !== id);
  const over = shown.flatMap(({ id: next, box }, n) => {
    const above = shown[n - 1];
    return rowOfItsOwn(here, above ? (above.box.bottom + box.top) / 2 : box.top, height(box) / 2, { on: 'shown', index: rest.shown.indexOf(next) }, box.scrolls);
  });
  if (look !== 'full') return over;
  const last = shown.at(-1)?.box;
  return [...over, across(drawn, last?.bottom ?? (drawn.line ?? drawn).box.bottom + LINE, HALF_ROW, { on: 'shown', index: rest.shown.length }, look, last?.scrolls)];
}

/** Between the rows, and beside the buttons in each. What is shown in full right over the first row is `amongShown`. */
function amongRows(here: Setting): Wanted[] {
  const { id, look, drawn, area, rest } = here;
  const rows = drawn.rows.map((row) => ({ ...row, parts: row.parts.filter((one) => one.id !== id) }));
  if (rows.length === 0) return look === 'full' ? [] : rowOfItsOwn(here, drawn.box.bottom - LINE, HALF_ROW, { on: 'newRow', row: 0 });
  const wanted: Wanted[] = [];
  let above: Box | null = null;
  let below = 0;
  rows.forEach(({ box, parts }, n) => {
    const isFirst = n === 0;
    const half = height(box) / 2;
    const isAmongRows = !(look === 'full' && isFirst);
    if (parts.length === 0) {
      // The thing stood here alone, so this is where it is put back.
      if (isAmongRows) wanted.push(...rowOfItsOwn(here, level(box), half, { on: 'newRow', row: below }, box.scrolls));
      above = null;
      return;
    }
    below = rowPlace(rest, parts[0]!.id)!.row;
    // A row that scrolls can go on behind one that does not.
    const isJoined = above && above.scrolls === box.scrolls;
    if (isAmongRows && (above || isFirst)) wanted.push(...rowOfItsOwn(here, isJoined ? (above!.bottom + box.top) / 2 : box.top - LINE, half, { on: 'newRow', row: below }, box.scrolls));
    if (look !== 'full' && lookIn(area, parts[0]!.id) !== 'full') wanted.push(...besideButtons(here, { box, parts }, below));
    below += 1;
    above = box;
  });
  const last = above as Box | null;
  return last ? [...wanted, ...rowOfItsOwn(here, last.bottom + LINE, height(last) / 2, { on: 'newRow', row: below }, last.scrolls)] : wanted;
}

/** The left half of a button is the place before it, and the right half the place after it. */
function besideButtons({ look, area, rest }: Setting, { box, parts }: DrawnRow, row: number): Wanted[] {
  const inRow = rest.rows[row]!.map(({ id }) => id);
  const line = (at: number, x: number, side: Placed['side'], [from, to]: readonly [number, number]): Wanted => {
    const before = parts[at - 1];
    const after = parts[at];
    const column = after ? inRow.indexOf(after.id) : inRow.indexOf(before!.id) + 1;
    const inside = (one: DrawnPart | undefined, end: number) => (one && middle(one.box) > from && middle(one.box) < to ? middle(one.box) : end);
    return beside(box, x, { on: 'row', row, column, ...(side && { side }) }, look, [before?.id, after?.id], [inside(before, from), inside(after, to)]);
  };
  const whole = [box.left, box.right] as const;
  if (!isLooseRow(area.rows[rowPlace(area, parts[0]!.id)!.row]!)) {
    const xOf = (at: number) => (at === 0 ? parts[0]!.box.left : at === parts.length ? parts[at - 1]!.box.right : (parts[at - 1]!.box.right + parts[at]!.box.left) / 2);
    return Array.from({ length: parts.length + 1 }, (_, at) => line(at, xOf(at), undefined, whole));
  }
  // A row of icons alone has three sides, each a third of it.
  const third = (box.right - box.left) / 3;
  const thirdOf = (one: DrawnPart) => Math.min(2, Math.floor((middle(one.box) - box.left) / third));
  return SIDES.flatMap((side, n) => {
    const from = box.left + third * n;
    const span = [from, from + third] as const;
    const first = parts.filter((one) => thirdOf(one) < n).length;
    const here = parts.filter((one) => thirdOf(one) === n);
    if (here.length === 0) return [line(first, [from + 2 * LINE, from + third / 2, from + third - 2 * LINE][n]!, side, span)];
    return Array.from({ length: here.length + 1 }, (_, at) => line(first + at, at === 0 ? here[0]!.box.left - LINE : here[at - 1]!.box.right + LINE, side, span));
  });
}

export interface Finger {
  x: number;
  y: number;
}

/** What letting go gives: a place, or no room in the line that the thing is held over. */
export interface Meant {
  strip: Strip | null;
  place: Place | null;
}

/** px. How high a row is to the finger, whatever its height on the screen. */
const ROW = 26;
/** How much further away the middle of a line of buttons is to the finger than the gap between two rows. */
const IN_A_LINE = 0.8;
/** px. What is lit up already is this much nearer, so that a hand that is not quite steady changes nothing. */
const STAYS = { level: 4, sideways: 6 };
/** A finger outside a place's span means another one, if there is one. */
const OUTSIDE = 99;

/** First the height says which line or gap the finger means, and then the side says where in it. `now`: where a thing in the drawing is now, if it has been scrolled. */
export function meantBy(strips: readonly Strip[], finger: Finger, before: Meant | null, now: (box: Box) => Box): Meant {
  const strip = nearest(strips, (one) => levelsAway(one, finger, now) - (one === before?.strip ? STAYS.level : 0));
  return { strip, place: strip && nearest(strip.places, (one) => sidewaysAway(one, finger, one === before?.place ? STAYS.sideways : 0)) };
}

function nearest<T>(all: readonly T[], away: (one: T) => number): T | null {
  return all.reduce<{ one: T; far: number } | null>((best, one) => {
    const far = away(one);
    return best && best.far <= far ? best : { one, far };
  }, null)?.one ?? null;
}

function levelsAway({ box, isGap, half }: Strip, { y }: Finger, now: (box: Box) => Box): number {
  const there = now(box);
  return ((isGap ? 1 : IN_A_LINE) * ROW * Math.abs(y - level(there))) / ((isGap ? half : height(there) / 2) + LINE);
}

function sidewaysAway({ x, span: [from, to] }: Place, finger: Finger, steady: number): number {
  const outside = Math.max(0, from - finger.x, finger.x - to);
  return Math.max(0, outside - steady) * OUTSIDE + Math.abs(finger.x - x) - steady;
}
