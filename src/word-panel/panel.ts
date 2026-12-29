/**
 * A word panel the reader has put together (Ane, 27 Dec 2026: "i prefer something like arrange the panel yourself"): what
 * is on it, where each thing stands and how it looks. What "More about this word" opens is arranged like the panel itself.
 * How things get to their places is in moves.ts.
 */
import { isButton, isFor, part, type Kind, type Look, type PartId } from './parts';

export interface Placed {
  id: PartId;
  look: Look;
  /**
   * With the word: at the right edge of its line (`end`) or right under it (`under`), else on the line, in order. In a row
   * of icons alone, which does not fill the width: at its start or its end, else in its centre.
   */
  side?: 'start' | 'end' | 'under';
}

/** The sides of a row of icons, in order; undefined is its centre. */
export const SIDES: readonly Placed['side'][] = ['start', undefined, 'end'];

/** The panel itself, or what More opens. */
export interface Area {
  /** The word's own line, in order. */
  line: readonly Placed[];
  /** What is shown for every word under that line, each in full. */
  shown: readonly PartId[];
  rows: readonly (readonly Placed[])[];
}

/** 0 small, 1 usual, 2 larger, 3 largest. */
export type LetterSize = 0 | 1 | 2 | 3;

export interface Panel extends Area {
  letters: LetterSize;
  /** What "More about this word" opens. */
  more: Area;
}

export type AreaName = 'panel' | 'more';

export interface RowPlace {
  row: number;
  column: number;
}

export const areaOf = (panel: Panel, name: AreaName): Area => (name === 'more' ? panel.more : panel);
export const withArea = (panel: Panel, name: AreaName, area: Area): Panel => (name === 'more' ? { ...panel, more: area } : { ...panel, ...area });

export function rowPlace(area: Area, id: PartId): RowPlace | null {
  const row = area.rows.findIndex((placed) => placed.some((one) => one.id === id));
  return row < 0 ? null : { row, column: area.rows[row]!.findIndex((one) => one.id === id) };
}

/** How the part looks there; null when it is not there. */
export function lookIn(area: Area, id: PartId): Look | null {
  if (area.shown.includes(id)) return 'full';
  return [...area.line, ...area.rows.flat()].find((one) => one.id === id)?.look ?? null;
}

export const isIn = (area: Area, id: PartId): boolean => lookIn(area, id) !== null;

/** The part of the panel where this stands. Nothing can be found under More when More itself is gone. */
export function areaWith(panel: Panel, id: PartId): AreaName | null {
  if (isIn(panel, id)) return 'panel';
  return isIn(panel, 'more') && isIn(panel.more, id) ? 'more' : null;
}

/** What is shown in full stands alone in its row. */
export const isFullRow = (row: readonly Placed[]): boolean => row[0]?.look === 'full';

/** A row of icons alone does not fill the panel's width, so its icons have a side. */
export const isLooseRow = (row: readonly Placed[]): boolean => row.every(({ id, look }) => look === 'icon' && !part(id).wideIcon);

/** The article is printed before its word, and the word's parts are a line of their own under it, so neither has a side. */
export const hasItsOwnPlace = (id: PartId): boolean => id === 'article' || id === 'wordParts';

/**
 * What comes after the definition on the word's line stands at the line's right edge, so that it stays there whether the
 * definition is hidden, short or long. `written`: where text goes there. Before 30 Dec 2026 it was stored with no side.
 */
export function withCorner(line: readonly Placed[], written: 'end' | 'under' = 'end'): Placed[] {
  const definition = line.findIndex(({ id, side }) => id === 'definition' && !side);
  return line.map((one, index) => (definition >= 0 && index > definition && !one.side && !hasItsOwnPlace(one.id) ? { ...one, side: isButton(one.look) ? 'end' : written } : one));
}

/** The rows on the panel's lighter foot begin with the first one that has the levels, the arrows or Close. */
export function footStart(area: Area): number {
  const first = area.rows.findIndex((row) => row.some(({ id }) => part(id).foot));
  return first < 0 ? area.rows.length : first;
}

/**
 * How many rows are read together with what is shown under the word, and scroll with it: all down to the last one with
 * nothing but text, before the foot. A button dropped between two texts makes rows of those under it.
 */
export function rowsToRead(area: Area): number {
  const isText = area.rows.slice(0, footStart(area)).map((row) => row.every(({ look }) => !isButton(look)));
  return isText.lastIndexOf(true) + 1;
}

type Keeps = (id: PartId) => boolean;

/** The same with only some of its parts. A row that has none left is gone. */
export const areaOfOnly = ({ line, shown, rows }: Area, keeps: Keeps): Area => ({
  line: line.filter(({ id }) => keeps(id)),
  shown: shown.filter(keeps),
  rows: rows.map((row) => row.filter(({ id }) => keeps(id))).filter((row) => row.length > 0),
});
export const panelOfOnly = (panel: Panel, keeps: Keeps): Panel => ({ ...panel, ...areaOfOnly(panel, keeps), more: areaOfOnly(panel.more, keeps) });

/** What there is of the panel for a word, or for a phrase. */
export const panelFor = (panel: Panel, kind: Kind): Panel => panelOfOnly(panel, (id) => isFor(id, kind));

/** Whether the definition waits to be asked for: only where the panel has one, or nothing would be there to ask with. */
export const isCovered = (panel: Panel, waits: boolean): boolean => waits && areaWith(panel, 'definition') !== null;
