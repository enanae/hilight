// @vitest-environment node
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
    levelWord: (_language, word) => word,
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
    expect(await undoChange(record!, levels)).toHaveLength(2);
    expect(levels.now).toEqual({ casa: 0, gato: 1, luna: 1 });
    expect(await listChanges(T)).toEqual([]);
  });

  it('undo puts back each word\'s earlier date with its level, so it is not a change made today (R22)', async () => {
    const { createVocabulary } = await import('../src/vocab/vocabulary');
    const vocab = createVocabulary();
    const OLD = new Date(2026, 9, 1).getTime();
    await vocab.set('es', [{ word: 'casa', level: 1, changed: OLD }, { word: 'sol', level: 2 }], { exact: true, dated: true });
    const previous = await vocab.set('es', [{ word: 'casa', level: 3 }, { word: 'sol', level: 3 }, { word: 'luna', level: 3 }]);
    const id = await recordChange('es', { kind: 'forget' }, previous, (w) => vocab.level('es', w), T);
    const [record] = await listChanges(T);
    expect(record!.id).toBe(id);
    expect(record!.words).toEqual([
      { word: 'casa', before: 1, changed: OLD, after: 3 },
      { word: 'sol', before: 2, after: 3 },
      { word: 'luna', before: 0, after: 3 },
    ]);
    expect(await undoChange(record!, vocab)).toHaveLength(3);
    expect(vocab.saved('es')).toEqual([{ word: 'casa', level: 1 }, { word: 'sol', level: 2 }]);
    expect(vocab.changedAt('es', 'casa')).toBe(OLD);
    // It had no date before: it has none again, not today's.
    expect(vocab.changedAt('es', 'sol')).toBeUndefined();
  });

  it('pages turned twice keep the date from before the first time', async () => {
    const a = await recordChange('es', { kind: 'read-past', book: 'M' }, [{ word: 'casa', level: 1, changed: 5 }], () => 2, T);
    await recordChange('es', { kind: 'read-past', book: 'M' }, [{ word: 'casa', level: 2, changed: T }], () => 3, T + 1000);
    const [record] = await listChanges(T + 1000);
    expect(record!.id).toBe(a);
    expect(record!.words).toEqual([{ word: 'casa', before: 1, changed: 5, after: 3 }]);
  });
});

describe('a change kept after Safari dropped the database (Ane, 18 Dec)', () => {
  it('opens the database afresh and keeps the change there, with no error', async () => {
    const proto = (globalThis as unknown as { IDBDatabase: { prototype: { transaction: (...args: unknown[]) => unknown } } }).IDBDatabase.prototype;
    const real = proto.transaction;
    let refused = 0;
    proto.transaction = function (this: unknown, ...args: unknown[]) {
      if (refused === 0) {
        refused++;
        throw new DOMException('Attempt to delete range from database without an in-progress transaction', 'UnknownError');
      }
      return real.apply(this, args);
    };
    try {
      const id = await recordChange('es', { kind: 'forget' }, [{ word: 'casa', level: 2 }], () => 0, T);
      expect(refused).toBe(1);
      expect(id).not.toBeNull();
      expect((await listChanges(T)).map((c) => c.id)).toEqual([id]);
    } finally {
      proto.transaction = real;
    }
  });
});
