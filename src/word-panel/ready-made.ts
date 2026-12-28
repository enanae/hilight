/**
 * The panels a reader can start from (Ane, 27 Dec 2026, on Less, As now and More as pictures: "this one is good for
 * picking between a couple of defaults too").
 */
import type { LinePart, PanelArrangement, PanelButton } from './arrangement';

export type ReadyMadeName = 'less' | 'usual' | 'more' | 'large';

const LINE: readonly LinePart[] = [{ id: 'word' }, { id: 'listen', look: 'icon' }, { id: 'definition', place: 'beside' }];
const PLAIN = { wordSize: 1, textSize: 1, line: LINE, article: true, form: true, reading: true, always: [] } as const;

const LEVELS: readonly PanelButton[] = [{ id: 'levels', look: 'text' }];
const LAST: readonly PanelButton[] = [
  { id: 'moves', look: 'icon' },
  { id: 'ignore', look: 'text' },
  { id: 'close', look: 'text' },
];
const MORE: PanelButton = { id: 'more', look: 'text' };
const USUAL_ROWS: PanelArrangement['rows'] = [[{ id: 'sentence', look: 'text' }, MORE], LEVELS, LAST];

export const READY_MADE: Readonly<Record<ReadyMadeName, PanelArrangement>> = {
  less: { ...PLAIN, rows: [LEVELS, [{ id: 'moves', look: 'icon' }, MORE, { id: 'close', look: 'icon' }]] },
  usual: { ...PLAIN, rows: USUAL_ROWS },
  more: { ...PLAIN, always: ['sentence', 'definitions', 'times'], rows: [[{ id: 'list', look: 'text' }, MORE], LEVELS, LAST] },
  large: { ...PLAIN, wordSize: 3, textSize: 3, rows: USUAL_ROWS },
};

const NAMES = Object.keys(READY_MADE) as ReadyMadeName[];

/** The ready-made panel this one is. With other letter sizes it is still the one with the same parts. */
export function readyMadeName(panel: PanelArrangement): ReadyMadeName | null {
  const same = (part: (one: PanelArrangement) => unknown) => NAMES.find((name) => JSON.stringify(part(READY_MADE[name])) === JSON.stringify(part(panel))) ?? null;
  return same(({ wordSize, textSize, ...rest }) => [wordSize, textSize, content(rest)]) ?? same(content);
}

const content = ({ line, article, form, reading, always, rows }: Omit<PanelArrangement, 'wordSize' | 'textSize'>): unknown => [line, article, form, reading, always, rows];
