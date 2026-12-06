// Levels an earlier version moved to the wrong dictionary form ("los" → "el") are given back once the table of
// forms is in use (Ane, 4 Dec 2026).
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { movedLevels } from '../src/vocab/restore-moved';
import type { Level } from '../src/types';

const rank = (level: Level) => level;

describe('the levels to give back', () => {
  const input = (saved: Record<string, Level>, recorded: Record<string, Level> = {}) => ({
    saved: new Map(Object.entries(saved)) as Map<string, Level>,
    recorded: new Map(Object.entries(recorded)) as Map<string, Level>,
    isOwnForm: (word: string) => word !== 'hablaba',
    otherForms: (word: string) => ({ los: ['el'], una: ['un', 'uno'], lo: ['él'], hablaba: ['hablar'], casa: ['casar'] })[word] ?? [],
    words: ['los', 'una', 'lo', 'hablaba', 'casa'],
    rank,
  });

  it('gives a word its own form the level of the form it went to', () => {
    expect(movedLevels(input({ el: 2, un: 1 }))).toEqual([{ word: 'los', level: 2 }, { word: 'una', level: 1 }]);
  });

  it('prefers the level the records give the word', () => {
    expect(movedLevels(input({ el: 2, 'él': 2 }, { los: 1 }))).toEqual([{ word: 'los', level: 1 }, { word: 'lo', level: 2 }]);
  });

  it('leaves words that have a level, words that follow another form, and words whose forms have none', () => {
    expect(movedLevels(input({ los: 1, el: 2, hablar: 1 }))).toEqual([]);
  });

  it('leaves a word the records say the reader forgot', () => {
    expect(movedLevels(input({ el: 2 }, { los: 0 }))).toEqual([]);
  });
});

describe('giving the levels back in the app', () => {
  beforeEach(async () => {
    const { closeDatabases } = await import('../src/vocab/db');
    await closeDatabases();
    indexedDB = new IDBFactory();
    localStorage.clear();
  });

  it('happens once, when the table is in use, with an undo', async () => {
    const { putLemmas, putWords } = await import('../src/vocab/db');
    const { parseFormTable } = await import('../src/forms/table');
    const { setFormTable } = await import('../src/forms/registry');
    const { forms } = await import('../src/phrases/forms');
    const { vocabulary } = await import('../src/vocab/vocabulary');
    const { placedMessage, toasts } = await import('../src/app/state');
    const { giveBackMovedLevels } = await import('../src/app/give-back-levels');
    // What the earlier version left: the level of "los" on "el", and the lookup's answer in the lemma cache.
    await putWords([{ language: 'es', word: 'el', level: 2 }]);
    await putLemmas('es', new Map([['los', 'el']]));
    await forms.load('es');
    expect(await giveBackMovedLevels('es')).toBe(0);
    setFormTable('es', parseFormTable(['#hilight-forms 1 lemma-edits', 'el 0los|1', 'los 3|0'].join('\n') + '\n'));
    expect(await giveBackMovedLevels('es')).toBe(1);
    expect(vocabulary.level('es', 'los')).toBe(2);
    expect(vocabulary.level('es', 'el')).toBe(2);
    // Said in the What changed card, with its Undo (MA4), not as a toast.
    expect(toasts.value.find((t) => t.kind === 'undo')).toBeUndefined();
    expect(placedMessage.value?.place).toBe('what-changed');
    expect(placedMessage.value?.message).toContain('“los”');
    // Once only: a level the reader takes away later stays away.
    await vocabulary.set('es', [{ word: 'los', level: 0 }]);
    expect(await giveBackMovedLevels('es')).toBe(0);
    expect(vocabulary.level('es', 'los')).toBe(0);
  });
});
