/** Names on the level buttons are for new readers (first-impression interviews, 24 Dec 2026), and nobody's buttons change under them. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { LevelConfig } from '../src/levels/config';

const hasAtLeastWords = vi.hoisted(() => vi.fn<(count: number) => Promise<boolean>>());
vi.mock('../src/vocab/db', async (actual) => ({ ...(await actual<typeof import('../src/vocab/db')>()), hasAtLeastWords }));

const DAY = 24 * 60 * 60 * 1000;

async function visit(stored: string | null, { manyWords = false, daysAway = 0 } = {}) {
  localStorage.clear();
  const now = Date.now();
  if (stored) localStorage.setItem('hilight-level-names', stored);
  localStorage.setItem('hilight-last-visit', String(now - daysAway * DAY));
  hasAtLeastWords.mockResolvedValue(manyWords);
  vi.resetModules();
  const names = await import('../src/app/level-names');
  await names.settleLevelNames(now);
  return names;
}

const row = (...names: string[]) => names.map((name) => ({ name })) as unknown as LevelConfig;

describe('level names', () => {
  beforeEach(() => hasAtLeastWords.mockReset());

  it('are shown to a new reader, and not to one with many words', async () => {
    expect((await visit(null)).levelNamesShown()).toBe(true);
    expect((await visit(null, { manyWords: true })).levelNamesShown()).toBe(false);
  });

  it('stay for a reader who started with them, however many words they save later', async () => {
    expect((await visit('names', { manyWords: true })).levelNamesShown()).toBe(true);
  });

  it('come back after two months away, unless the reader chose to have none', async () => {
    expect((await visit('samples', { manyWords: true, daysAway: 61 })).levelNamesShown()).toBe(true);
    expect((await visit('samples', { manyWords: true, daysAway: 30 })).levelNamesShown()).toBe(false);
    expect((await visit('samples-chosen', { manyWords: true, daysAway: 61 })).levelNamesShown()).toBe(false);
  });

  it('leave a choice made while the saved words are counted, here or in another tab', async () => {
    const choices: [string, (names: typeof import('../src/app/level-names')) => void][] = [
      ['here', (names) => names.chooseLevelNames(false)],
      [
        'in another tab',
        () => {
          // As the browser does it: stored, and told to this tab.
          localStorage.setItem('hilight-level-names', 'samples-chosen');
          window.dispatchEvent(new StorageEvent('storage', { key: 'hilight-level-names', newValue: 'samples-chosen' }));
        },
      ],
    ];
    for (const [where, choose] of choices) {
      localStorage.clear();
      vi.resetModules();
      let counted = (_many: boolean) => {};
      hasAtLeastWords.mockReturnValue(new Promise((resolve) => (counted = resolve)));
      const names = await import('../src/app/level-names');
      const settled = names.settleLevelNames();
      choose(names);
      counted(false);
      await settled;
      expect(names.levelNamesShown(), where).toBe(false);
      expect(localStorage.getItem('hilight-level-names'), where).toBe('samples-chosen');
    }
  });

  it('go when an older backup brings many words to a new device', async () => {
    const names = await visit(null);
    hasAtLeastWords.mockResolvedValue(true);
    await names.settleLevelNamesAfterRestore(true);
    expect(names.levelNamesShown()).toBe(true);
    await names.settleLevelNamesAfterRestore(false);
    expect(names.levelNamesShown()).toBe(false);
  });

  it('leave a choice made while the words of a restored backup are counted', async () => {
    const names = await visit(null);
    let counted = (_many: boolean) => {};
    hasAtLeastWords.mockReturnValue(new Promise((resolve) => (counted = resolve)));
    const settled = names.settleLevelNamesAfterRestore(false);
    names.chooseLevelNames(true);
    counted(true);
    await settled;
    expect(names.levelNamesShown()).toBe(true);
  });

  it('are in large letters in a row of three short names only', async () => {
    const { levelNamesLarge } = await visit(null);
    expect(levelNamesLarge(row('Unknown', 'Learning', 'Known'))).toBe(true);
    expect(levelNamesLarge(row('Unknown', 'Learning', 'Nearly known'))).toBe(false);
    expect(levelNamesLarge(row('A', 'B', 'C', 'D'))).toBe(false);
  });
});
