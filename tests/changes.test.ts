import { beforeEach, describe, expect, it } from 'vitest';
import { dropWords, forgetChange, KEEP_CHANGES_MS, listChanges, planUndo, recordChange, undoChange, type LevelsHere } from '../src/vocab/changes';
import type { Level } from '../src/types';

/** Levels in memory, as the vocabulary keeps them; `set` returns what it changed. */
function levelsHere(start: Record<string, Level>): LevelsHere & { now: Record<string, Level> } {
  const now = { ...start };
  return {
    now,
    load: async () => {},
    level: (_language, word) => now[word] ?? 0,
    set: async (_language, entries) => {
      const before = entries.filter(({ word, level }) => (now[word] ?? 0) !== level).map(({ word }) => ({ word, level: now[word] ?? 0 }));
      for (const { word, level } of entries) now[word] = level;
      return before;
    },
  };
}

const DAY = 86_400_000;
const T = new Date(2026, 11, 7, 12).getTime();

beforeEach(async () => {
  for (const change of await listChanges(T + 100 * DAY)) await forgetChange(change.id);
  for (const change of await listChanges(T)) await forgetChange(change.id);
});

describe('changes to many words at once (story KW4)', () => {
  it('keeps only words whose level changed, and nothing when none did', async () => {
    expect(await recordChange('es', { kind: 'forget' }, [{ word: 'casa', level: 2 }], () => 2, T)).toBeNull();
    const id = await recordChange(
      'es',
      { kind: 'forget' },
      [
        { word: 'casa', level: 2 },
        { word: 'gato', level: 1 },
      ],
      (w) => (w === 'casa' ? 0 : 1),
      T,
    );
    expect(id).not.toBeNull();
    const [record] = await listChanges(T);
    expect(record!.words).toEqual([{ word: 'casa', before: 2, after: 0 }]);
  });

  it('joins pages turned in one book on one day into one line, keeping the first level before', async () => {
    const a = await recordChange('es', { kind: 'read-past', book: 'Marianela' }, [{ word: 'casa', level: 0 }], () => 2, T);
    const b = await recordChange('es', { kind: 'read-past', book: 'Marianela' }, [{ word: 'gato', level: 0 }], () => 2, T + 60_000);
    await recordChange('es', { kind: 'read-past', book: 'Otra' }, [{ word: 'luna', level: 0 }], () => 2, T + 120_000);
    expect(b).toBe(a);
    const list = await listChanges(T + 120_000);
    expect(list.map((r) => r.cause)).toEqual([
      { kind: 'read-past', book: 'Otra' },
      { kind: 'read-past', book: 'Marianela' },
    ]);
    expect(list[1]!.words.map((w) => w.word)).toEqual(['casa', 'gato']);
    // Their one-shot Undo takes only those words out.
    await dropWords(a, ['gato']);
    expect((await listChanges(T + 120_000))[1]!.words.map((w) => w.word)).toEqual(['casa']);
  });

  it('keeps a change for 30 days', async () => {
    await recordChange('es', { kind: 'forget' }, [{ word: 'casa', level: 2 }], () => 0, T);
    expect(await listChanges(T + KEEP_CHANGES_MS)).toHaveLength(1);
    expect(await listChanges(T + KEEP_CHANGES_MS + 1)).toHaveLength(0);
  });

  it('undoes only the words not changed since, and leaves the list', async () => {
    const levels = levelsHere({ casa: 2, gato: 2, luna: 1 });
    await recordChange(
      'es',
      { kind: 'rest-of-chapter' },
      [
        { word: 'casa', level: 0 },
        { word: 'gato', level: 1 },
        { word: 'luna', level: 0 },
      ],
      () => 2,
      T,
    );
    const [record] = await listChanges(T);
    expect(await planUndo(record!, levels)).toEqual({
      back: [
        { word: 'casa', level: 0 },
        { word: 'gato', level: 1 },
      ],
      stay: 1,
    });
    expect(await undoChange(record!, levels)).toBe(2);
    expect(levels.now).toEqual({ casa: 0, gato: 1, luna: 1 });
    expect(await listChanges(T)).toEqual([]);
  });
});
