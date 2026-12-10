// A spelling the reader reads as another word (Ane, 10 Dec: "aguanta", a headword of its own in the table, lost the
// mark given to it as aguantar once the word panel moved on): forms.readAs makes it follow that word from then on.
import { describe, expect, it } from 'vitest';
import { createFormStore, type FormTables, type Readings } from '../src/phrases/forms';
import type { TableAnswer } from '../src/forms/registry';

/** A table that lists "aguanta" as a headword of its own first, and as a form of aguantar. */
const tables = {
  answer: (_language: string, word: string): TableAnswer | null =>
    word === 'aguanta' ? ({ self: 'aguanta', candidates: ['aguanta', 'aguantar'] } as TableAnswer) : null,
  formsOf: (_language: string, form: string) => (form === 'aguantar' ? ['aguanta'] : []),
  subscribe: () => () => {},
  settled: () => true,
} as unknown as FormTables;

function setUp(kept = new Map<string, string>()) {
  const writes: Map<string, string>[] = [];
  const readings: Readings = { read: () => new Map(kept), write: (_language, map) => writes.push(new Map(map)) };
  const store = createFormStore({ read: async () => new Map(), write: async () => {}, tables, readings });
  return { store, writes };
}

describe('a spelling read as another word', () => {
  it('follows that word, a headword of its own too, and says so to listeners', () => {
    const { store, writes } = setUp();
    expect(store.formOf('es', 'aguanta')).toBe('aguanta');
    const heard: string[][] = [];
    store.subscribe((_language, words) => heard.push(words));
    store.readAs('es', 'aguanta', 'aguantar');
    expect(store.formOf('es', 'aguanta')).toBe('aguantar');
    expect(store.formsOf('es', 'aguantar')).toEqual(['aguanta']);
    expect(heard).toEqual([['aguanta']]);
    expect(writes.at(-1)).toEqual(new Map([['aguanta', 'aguantar']]));
  });

  it('is read back from where it is kept', () => {
    const { store } = setUp(new Map([['aguanta', 'aguantar']]));
    expect(store.formOf('es', 'aguanta')).toBe('aguantar');
    expect(store.relatedForms('es', 'aguantar')).toContain('aguanta');
  });
});

describe('readings in a backup', () => {
  it('are saved in it, and restored on a device without them, where a spelling read here keeps its own', async () => {
    const { makeBackup, restoreBackup } = await import('../src/app/backup');
    const { forms, READ_AS_KEY } = await import('../src/phrases/forms');
    localStorage.clear();
    forms.readAs('es', 'aguanta', 'aguantar');
    const made = JSON.parse(JSON.stringify(await makeBackup()));
    expect(made.settings.readAs).toEqual({ es: { aguanta: 'aguantar' } });

    // Another device, which reads "cuenta" as contar already.
    forms.readAs('pt', 'cuenta', 'contar');
    await restoreBackup({ ...made, settings: { readAs: { pt: { cuenta: 'cuento', vino: 'venir' }, it: { regge: 'reggere' } } } });
    expect(forms.readingOf('pt', 'cuenta')).toBe('contar');
    expect(forms.readingOf('pt', 'vino')).toBe('venir');
    expect(forms.formOf('it', 'regge')).toBe('reggere');
    expect(JSON.parse(localStorage.getItem(READ_AS_KEY) ?? '{}')).toMatchObject({ pt: { cuenta: 'contar', vino: 'venir' }, it: { regge: 'reggere' } });
  });
});
