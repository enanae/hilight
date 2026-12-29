/**
 * A word panel the reader has put together (Ane, 27 Dec 2026: "i prefer something like arrange the panel yourself"): what
 * is on it, where each thing stands and how it looks. What "More about this word" opens is arranged like the panel itself.
 * How things get to their places is in moves.ts.
 */
import { isFor, part, type Kind, type Look, type PartId } from './parts';

export interface Placed {
  id: PartId;
  look: Look;
  /** On the word's line: at its right edge (`end`). In a row of icons alone, which does not fill the width: at its start or its end, else in its centre. */
  side?: 'start' | 'end';
}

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

/** The rows on the panel's lighter foot begin with the first one that has the levels, the arrows or Close. */
export function footStart(area: Area): number {
  const first = area.rows.findIndex((row) => row.some(({ id }) => part(id).foot));
  return first < 0 ? area.rows.length : first;
}

/** What there is of the panel for a word, or for a phrase. */
export function panelFor(panel: Panel, kind: Kind): Panel {
  const of = ({ line, shown, rows }: Area): Area => ({
    line: line.filter(({ id }) => isFor(id, kind)),
    shown: shown.filter((id) => isFor(id, kind)),
    rows: rows.map((row) => row.filter(({ id }) => isFor(id, kind))).filter((row) => row.length > 0),
  });
  return { ...panel, ...of(panel), more: of(panel.more) };
}
