/** What the reader changes while a word saved under two spellings is joined, and between the joining and its Undo, stays. */
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PracticeRecord } from '../src/practice/schedule';

const LOWER = 'schwester';
const NOUN = 'Schwester';
const oldRecord: PracticeRecord = { box: 1, due: 10 };

/** The app on a device that keeps the German noun under both spellings, with a note and a practice record. */
async function savedTwice() {
  globalThis.indexedDB = new IDBFactory();
  localStorage.clear();
  vi.resetModules();
  const { putWords, getWords } = await import('../src/vocab/db');
  const { vocabulary } = await import('../src/vocab/vocabulary');
  const { notes } = await import('../src/notes/notes');
  const { joinSameWords } = await import('../src/app/join-words');
  const { loadPractice, records, saveRecord } = await import('../src/practice/store');
  const { settleFormTable } = await import('../src/forms/registry');
  const { undoTarget } = await import('../src/app/offer-undo');
  settleFormTable('de');
  await loadPractice();
  await putWords([
    { language: 'de', word: LOWER, level: 1, changed: 1000 },
    { language: 'de', word: NOUN, level: 2, changed: 2000 },
  ]);
  await notes.restore('de', [[NOUN, { language: 'de', word: NOUN, text: 'old', updated: '2026-12-10T00:00:00.000Z' }]]);
  saveRecord('de', NOUN, oldRecord);
  await vocabulary.load('de');
  return { getWords, vocabulary, notes, joinSameWords, records, saveRecord, undoTarget };
}

/** Let `turns` steps of the joining's own work pass. */
async function steps(turns: number): Promise<void> {
  for (let i = 0; i < turns; i++) await new Promise((resolve) => setImmediate(resolve));
}

beforeEach(() => vi.restoreAllMocks());

describe('a word saved under two spellings', () => {
  it.each([0, 2, 5, 8, 12])('keeps a level given %i steps into the joining', async (turns) => {
    const app = await savedTwice();
    const joining = app.joinSameWords('de');
    await steps(turns);
    await app.vocabulary.set('de', [{ word: LOWER, level: 4 }]);
    await joining;
    await vi.waitFor(async () => expect((await app.getWords('de')).map(({ level }) => level)).toEqual([4]));
  });

  it('keeps a note and a practice answer from after the joining when it is undone', async () => {
    const app = await savedTwice();
    let undo: (() => Promise<unknown>) | null = null;
    app.undoTarget.current = (_message, run) => {
      undo = run as () => Promise<unknown>;
    };
    await app.joinSameWords('de');
    app.undoTarget.current = null;
    const answered: PracticeRecord = { box: 4, due: 99 };
    app.saveRecord('de', LOWER, answered);
    await app.notes.set('de', LOWER, 'written since');

    await undo!();
    expect(app.records('de')[LOWER]).toMatchObject(answered);
    expect(app.notes.get('de', LOWER)).toBe('written since');
  });

  it('gets its old spellings, note and practice record back when nothing changed since', async () => {
    const app = await savedTwice();
    let undo: (() => Promise<unknown>) | null = null;
    app.undoTarget.current = (_message, run) => {
      undo = run as () => Promise<unknown>;
    };
    await app.joinSameWords('de');
    app.undoTarget.current = null;
    await undo!();
    expect(app.records('de')).toMatchObject({ [NOUN]: oldRecord });
    expect(app.records('de')[LOWER]).toBeUndefined();
    expect(app.notes.list('de').map(({ word, text }) => [word, text])).toEqual([[NOUN, 'old']]);
  });
});
