// A sort saves each word under the key the page reads it by: a form with a dictionary form gives its level to that form.
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { closeDatabases } from '../src/vocab/db';
import { UNKNOWN } from '../src/types';

vi.mock('../src/vocab/vocabulary', async (actual) => {
  const real = await actual<typeof import('../src/vocab/vocabulary')>();
  const { createFormStore } = await import('../src/phrases/forms');
  const forms = createFormStore({ read: async () => new Map([['niños', 'niño']]), write: async () => {} });
  return { ...real, vocabulary: real.createVocabulary({ forms }) };
});

const { restoreWords, saveOutcomes } = await import('../src/app/sort');
const { vocabulary } = await import('../src/vocab/vocabulary');

beforeEach(async () => {
  await closeDatabases();
  indexedDB = new IDBFactory();
  localStorage.clear();
});

describe('saving a sort', () => {
  it('gives a form’s level to its dictionary form, so the word shows it, and takes it back on undo', async () => {
    await vocabulary.load('es');
    await saveOutcomes('es', { niños: { level: 1 } });
    expect(vocabulary.level('es', 'niños')).toBe(1);
    expect(vocabulary.level('es', 'niño')).toBe(1);
    await restoreWords('es', { niños: { level: UNKNOWN, name: false, skip: false } }, ['niños']);
    expect(vocabulary.level('es', 'niños')).toBe(UNKNOWN);
  });
});
