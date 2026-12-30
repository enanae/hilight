/** Where something can be put down on a word panel, asked of a small panel drawn by hand (src/word-panel/places.ts). */
import { describe, expect, it } from 'vitest';
import type { Panel } from '../src/word-panel/panel';
import type { Look, PartId } from '../src/word-panel/parts';
import { meantBy, stripsFor, type Box, type DrawnPanel } from '../src/word-panel/places';

const box = (left: number, right: number, top: number, bottom: number): Box => ({ left, right, top, bottom });
const as = (look: Look, ...ids: PartId[]) => ids.map((id) => ({ id, look }));

const PANEL: Panel = {
  letters: 1,
  line: as('line', 'word', 'definition'),
  shown: [],
  rows: [as('name', 'sentence', 'more'), as('name', 'levels'), [...as('icon', 'previous', 'next'), ...as('name', 'ignore', 'close')]],
  more: { line: [], shown: [], rows: [] },
};

const DRAWN: DrawnPanel = {
  panel: {
    box: box(0, 375, 0, 230),
    line: { box: box(16, 359, 10, 46), parts: [{ id: 'word', box: box(16, 70, 10, 46) }, { id: 'definition', box: box(80, 160, 10, 46) }] },
    shown: [],
    rows: [
      { box: box(16, 359, 56, 100), parts: [{ id: 'sentence', box: box(16, 184, 56, 100) }, { id: 'more', box: box(192, 359, 56, 100) }] },
      { box: box(16, 359, 116, 160), parts: [{ id: 'levels', box: box(16, 359, 116, 160) }] },
      { box: box(16, 359, 170, 214), parts: [{ id: 'previous', box: box(16, 70, 170, 214) }, { id: 'next', box: box(78, 180, 170, 214) }, { id: 'ignore', box: box(188, 268, 170, 214) }, { id: 'close', box: box(276, 359, 170, 214) }] },
    ],
  },
  more: null,
};

const still = (one: Box): Box => one;

function letGo(id: PartId, look: Look, x: number, y: number) {
  const strips = stripsFor({ id, look, panel: PANEL, width: 343 }, DRAWN);
  return meantBy(strips, { x, y }, null, still);
}

const rowsAfter = (id: PartId, look: Look, x: number, y: number) => letGo(id, look, x, y).place?.panel.rows.map((row) => row.map((one) => one.id));

describe('where something is put down', () => {
  it('is beside the button the finger is over: before its middle, or after it', () => {
    expect(rowsAfter('ignore', 'name', 30, 78)?.[0]).toEqual(['ignore', 'sentence', 'more']);
    expect(rowsAfter('ignore', 'name', 170, 78)?.[0]).toEqual(['sentence', 'ignore', 'more']);
  });

  it('is a row of its own between two rows', () => {
    expect(rowsAfter('ignore', 'name', 180, 108)?.[1]).toEqual(['ignore']);
  });

  it('changes nothing where the thing stood', () => {
    expect(letGo('ignore', 'name', 228, 192).place?.isHome).toBe(true);
  });

  it('is nowhere in a row without room, which is told apart from no row at all', () => {
    const { strip, place } = letGo('sentence', 'name', 100, 192);
    expect(place === null ? 'no room' : place.look).toBe('icon');
    const levels = letGo('levels', 'name', 100, 28);
    expect(levels.place === null || levels.place.kind === 'row').toBe(true);
    expect(strip).not.toBeNull();
  });

  it('is under the word in the left half of the gap there, and a row of its own in the right half', () => {
    const form = (x: number) => letGo('dictionaryForm', 'full', x, 50).place!;
    expect(form(40).panel.line.at(-1)).toEqual({ id: 'dictionaryForm', look: 'line', side: 'under' });
    expect(form(300).panel.shown).toEqual(['dictionaryForm']);
    expect(form(40).box.right).toBeLessThan(form(300).box.right);
  });

  it('gives the look the thing will have there', () => {
    const { place } = letGo('ignore', 'name', 350, 28);
    expect(place && place.panel.line.find(({ id }) => id === 'ignore')?.look).toBe(place?.look);
  });

  /** The word's line of a panel, with each thing 50 px wide, and the word's parts under it. */
  function onLine(line: Panel['line'], id: PartId, look: Look, word = 50) {
    const parts = line.map((one, n) => ({ id: one.id, box: one.id === 'wordParts' || one.side === 'under' ? box(16, 200, 48, 66) : box(16 + (n && word + 60 * n - 50), 16 + word + 60 * n, 10, 46) }));
    const drawn: DrawnPanel = { ...DRAWN, panel: { ...DRAWN.panel!, line: { box: box(16, 359, 10, 66), parts } } };
    return stripsFor({ id, look, panel: { ...PANEL, line }, width: 343 }, drawn).flatMap(({ places }) => places);
  }

  it('moves nothing else on the line when it is the definition', () => {
    const line = [...as('line', 'word', 'dictionaryForm'), ...as('icon', 'listen'), ...as('line', 'definition'), { id: 'edit' as const, look: 'icon' as const, side: 'end' as const }];
    const sides = (panel: Panel) => Object.fromEntries(panel.line.filter(({ id }) => id !== 'definition').map(({ id, side }) => [id, side]));
    for (const look of ['line', 'icon'] as const) for (const { panel } of onLine(line, 'definition', look)) expect(sides(panel)).toEqual(sides({ ...PANEL, line }));
  });

  it("changes nothing when the word's parts are let go where they were", () => {
    const places = onLine(as('line', 'word', 'definition', 'wordParts'), 'wordParts', 'full').filter(({ look }) => look === 'line');
    expect(places.map(({ isHome }) => isHome)).toEqual([true]);
  });

  it('counts a button under the word as taking no room beside it', () => {
    const line = (side?: 'under') => [...as('line', 'word'), { id: 'dictionaryForm' as const, look: 'icon' as const, ...(side && { side }) }, ...as('icon', 'listen')];
    const beside = (side?: 'under') => onLine(line(side), 'fix', 'icon', 225).filter(({ kind, box: { top } }) => kind === 'beside' && top === 10);
    expect(beside('under').length).toBeGreaterThan(0);
    expect(beside()).toEqual([]);
  });

  it('is right above a row that stays when the text over it goes on behind that row', () => {
    const panel: Panel = { ...PANEL, rows: [[{ id: 'forms', look: 'full' }], ...PANEL.rows.slice(1)] };
    const [, levels, arrows] = DRAWN.panel!.rows;
    const forms = { ...box(16, 359, 56, 400), scrolls: true };
    const drawn: DrawnPanel = { ...DRAWN, panel: { ...DRAWN.panel!, rows: [{ box: forms, parts: [{ id: 'forms', box: forms }] }, levels!, arrows!] } };
    const gaps = stripsFor({ id: 'ignore', look: 'name', panel, width: 343 }, drawn).filter(({ isGap, places }) => isGap && places.some(({ panel: { rows } }) => rows[1]?.[0]?.id === 'ignore'));
    expect(gaps.map(({ box: { top, bottom } }) => (top + bottom) / 2)).toEqual([112]);
  });
});
