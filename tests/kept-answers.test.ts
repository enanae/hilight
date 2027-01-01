// What a table of forms said, kept for the next time a book is opened (src/forms/kept-answers.ts).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { answersFor, keepAnswers, MOST_KEPT_ANSWERS, readKeptAnswers, removeKeptAnswers, type KeptAnswers } from '../src/forms/kept-answers';
import { bringKeptAnswers, keepTableAnswers, removeFormTableData, setFormTablesEnabled, useFormsStorage } from '../src/app/form-tables';
import { readManifest, type FormsStorage } from '../src/forms/download';
import { lookUpForms, setFormTable, tableAnswer } from '../src/forms/registry';
import { parseFormTable } from '../src/forms/table';
import { forms } from '../src/phrases/forms';
import { SPANISH } from './fixtures/form-tables';

/** A device's cache, in memory; `writes` counts what was put in it. */
function device() {
  const entries = new Map<string, string>();
  const state = { writes: 0, open: () => Promise.resolve() };
  const cache = {
    match: async (url: string) => (entries.has(url) ? new Response(entries.get(url)) : undefined),
    put: async (url: string, response: Response) => {
      state.writes++;
      entries.set(url, await response.text());
    },
    delete: async (url: string) => entries.delete(url),
    keys: async () => [],
  };
  const storage: FormsStorage = {
    base: 'http://test/forms/',
    open: async () => {
      await state.open();
      return cache as unknown as Cache;
    },
    fetch: async () => new Response('', { status: 404 }),
    gunzip: async () => '',
  };
  return { storage, state, entries };
}

const table = parseFormTable(SPANISH);
const ask = (word: string) => lookUpForms(table, 'es', word);

afterEach(() => {
  useFormsStorage(null);
  vi.useRealTimers();
});

describe('the answers kept from a table of forms', () => {
  it('are the table\'s own, for the words and the dictionary forms they lead to', async () => {
    const { storage } = device();
    const answers = answersFor('es', ['podía', 'no-such-word'], ask);
    expect([...answers.keys()]).toEqual(['podía', 'poder']);
    await keepAnswers(storage, 'es', answers);
    expect(await readKeptAnswers(storage, 'es')).toEqual(answers);
  });

  it('keep how a word was found: a genitive, a verb with pronouns, a word that shares its level with another', async () => {
    const { storage } = device();
    const answers: KeptAnswers = new Map([
      ['verdens', { self: 'verden', candidates: ['verden'], genitive: true }],
      ['dámelo', { self: 'dámelo', candidates: ['dar'], pronouns: true }],
      ['mich', { self: 'mich', candidates: ['ich'], paired: true }],
      ['casa', { self: 'casa', candidates: [] }],
    ]);
    await keepAnswers(storage, 'xx', answers);
    expect(await readKeptAnswers(storage, 'xx')).toEqual(answers);
  });

  it('are written only when something is new, and the oldest make room', async () => {
    const { storage, state } = device();
    const words = (from: number, count: number): KeptAnswers => new Map(Array.from({ length: count }, (_, i) => [`w${from + i}`, { self: `w${from + i}`, candidates: [] }]));
    await keepAnswers(storage, 'es', words(0, MOST_KEPT_ANSWERS));
    await keepAnswers(storage, 'es', words(5, 10));
    expect(state.writes).toBe(1);
    await keepAnswers(storage, 'es', words(MOST_KEPT_ANSWERS, 3));
    const kept = await readKeptAnswers(storage, 'es');
    expect(kept.size).toBe(MOST_KEPT_ANSWERS);
    expect([kept.has('w2'), kept.has('w3'), kept.has(`w${MOST_KEPT_ANSWERS}`)]).toEqual([false, true, true]);
  });

  it('are forgotten with the table', async () => {
    const { storage } = device();
    await keepAnswers(storage, 'es', new Map([['casa', { self: 'casa', candidates: [] }]]));
    await removeKeptAnswers(storage, 'es');
    expect((await readKeptAnswers(storage, 'es')).size).toBe(0);
  });
});

// One language's table is settled once for the whole session, so each step below follows the one before.
it('answer for a word until the table is in use, without the dictionary forms being settled', async () => {
  const { storage, state } = device();
  const word = 'podía';
  const dictionaryForm = 'poder';
  await keepAnswers(storage, 'es', answersFor('es', [word], ask));
  useFormsStorage(storage);

  // A device whose storage does not answer: the book is not held, and the late answers change nothing.
  vi.useFakeTimers();
  state.open = () => new Promise((resolve) => setTimeout(resolve, 15_000));
  const brought = bringKeptAnswers('es');
  await vi.advanceTimersByTimeAsync(1000);
  await brought;
  await vi.advanceTimersByTimeAsync(20_000);
  vi.useRealTimers();
  expect(tableAnswer('es', word)).toBeNull();
  state.open = () => Promise.resolve();

  expect(forms.formOf('es', word)).toBe(word);
  await bringKeptAnswers('es');
  expect(forms.formOf('es', word)).toBe(dictionaryForm);
  expect(forms.settled('es')).toBe(false);

  setFormTable('es', table);
  expect(forms.formOf('es', word)).toBe(dictionaryForm);
  await keepTableAnswers('es', [word]);
  expect((await readKeptAnswers(storage, 'es')).size).toBeGreaterThan(0);

  // Turned off: neither the table nor what it said is used. Removed: nothing is left on the device.
  setFormTablesEnabled('es', false);
  await bringKeptAnswers('es');
  expect(forms.formOf('es', word)).toBe(word);
  await removeFormTableData('es');
  setFormTablesEnabled('es', true);
});

it('the kept list of tables is used when the server takes long to send its own', async () => {
  const { storage, entries } = device();
  const list = { format: 1, built: '', notice: '', languages: {} };
  entries.set('http://test/forms/tables.json', JSON.stringify(list));
  vi.useFakeTimers();
  const read = readManifest({ ...storage, fetch: () => new Promise(() => {}) });
  await vi.advanceTimersByTimeAsync(2000);
  expect(await read).toEqual(list);
});
