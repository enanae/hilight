// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { listView, type ListInput } from '../src/vocab/list-view';
import type { Level } from '../src/types';

const at = (day: number) => new Date(2026, 11, day, 12).getTime();
const LEVELS: Record<string, Level> = { tener: 4, gritar: 1, casa: 2, pelo: 4, miedo: 0, sol: 1 };
const DATES: Record<string, number> = { gritar: at(6), pelo: at(5), sol: at(6) };
const COUNTS: Record<string, number> = { tener: 46, gritar: 18, casa: 90, pelo: 3, miedo: 7, sol: 1 };
const rows = Object.keys(LEVELS).map((key) => ({ key, words: [{ word: key, level: LEVELS[key]! }] }));

function input(over: Partial<ListInput> = {}): ListInput {
  return {
    rows,
    levelOf: (row) => LEVELS[row.key]!,
    matchesText: () => true,
    sentenceWords: null,
    filter: 'all',
    order: 'az',
    dateOf: (row) => DATES[row.key],
    countFrom: (row) => COUNTS[row.key] ?? 0,
    compareNames: new Intl.Collator('es').compare,
    ...over,
  };
}

describe('the list of the Vocabulary tab', () => {
  it('orders A to Z, and counts each level', () => {
    const view = listView(input());
    expect(view.rows.map((r) => r.key)).toEqual(['casa', 'gritar', 'miedo', 'pelo', 'sol', 'tener']);
    expect(view.counts.get(4)).toBe(2);
    expect(view.days).toBeNull();
  });

  it('groups Recent by day, newest first, the undated saved words next and the ones never marked last, A to Z', () => {
    const view = listView(input({ order: 'recent' }));
    expect(view.days!.map((d) => [d.day, d.items.map((r) => r.key), d.unmarked ?? false])).toEqual([
      ['2026-12-06', ['gritar', 'sol'], false],
      ['2026-12-05', ['pelo'], false],
      [null, ['casa', 'tener'], false],
      [null, ['miedo'], true],
    ]);
    expect(view.rows.map((r) => r.key)).toEqual(['gritar', 'sol', 'pelo', 'casa', 'tener', 'miedo']);
  });

  it('leaves the words never marked out with no level picked, but not from Unknown or Most frequent (R19 Q2)', () => {
    const all = listView(input({ order: 'recent', hideUnmarked: true }));
    expect(all.rows.map((r) => r.key)).not.toContain('miedo');
    expect(all.unmarked).toBe(1);
    expect(all.counts.get(0)).toBe(1);
    expect(listView(input({ order: 'recent', hideUnmarked: true, filter: 0 })).rows.map((r) => r.key)).toEqual(['miedo']);
    expect(listView(input({ order: 'frequent', hideUnmarked: true })).rows.map((r) => r.key)).toContain('miedo');
    expect(listView(input({ order: 'az', hideUnmarked: true, pinned: (row) => row.key === 'miedo' })).rows.map((r) => r.key)).toContain('miedo');
  });

  it('leaves Known words out of Most frequent and its counts, most often met first', () => {
    const view = listView(input({ order: 'frequent' }));
    expect(view.rows.map((r) => r.key)).toEqual(['tener', 'gritar', 'miedo', 'pelo', 'sol']);
    expect(view.counts.has(2)).toBe(false);
  });

  it('lists only the level picked, and its count follows a word kept listed after a change', () => {
    const view = listView(input({ filter: 4, pinned: (row) => row.key === 'sol' }));
    expect(view.rows.map((r) => r.key)).toEqual(['pelo', 'sol', 'tener']);
    expect(view.counts.get(4)).toBe(3);
    expect(view.counts.get(1)).toBe(2);
  });

  it('finds saved words by the sentences they are met in, and says how many', () => {
    const view = listView(input({ matchesText: (row) => row.key === 'pelo', sentenceWords: new Set(['gritar', 'miedo', 'casa']) }));
    // miedo has no level: a sentence match lists only the reader's own words.
    expect(view.rows.map((r) => r.key)).toEqual(['casa', 'gritar', 'pelo']);
    expect(view.bySentence).toBe(2);
    expect(view.counts.get(0)).toBeUndefined();
  });

  it('lists the rows found by their own spelling first, the same word, then those starting with it, in any order (R21)', () => {
    const more = [...rows, { key: 'soles', words: [{ word: 'soles', level: 1 as Level }] }, { key: 'girasol', words: [{ word: 'girasol', level: 2 as Level }] }];
    const rank = (row: { key: string }) => (row.key === 'sol' ? 0 : row.key.startsWith('sol') ? 1 : row.key.includes('sol') ? 2 : undefined);
    for (const order of ['recent', 'az', 'frequent'] as const) {
      const view = listView(
        input({
          rows: more,
          order,
          levelOf: (row) => (row.key === 'soles' ? 1 : row.key === 'girasol' ? 1 : LEVELS[row.key]!),
          matchesText: (row) => rank(row) !== undefined,
          spellingRank: rank,
          sentenceWords: new Set(['gritar', 'casa', 'tener']),
        }),
      );
      expect(view.lead.map((r) => r.key)).toEqual(['sol', 'soles', 'girasol']);
      expect(view.rows.slice(0, 3).map((r) => r.key)).toEqual(['sol', 'soles', 'girasol']);
      expect(view.rows).toHaveLength(order === 'frequent' ? 5 : 6);
      if (order === 'recent') expect(view.days!.flatMap((d) => d.items).map((r) => r.key)).not.toContain('sol');
    }
  });
});
