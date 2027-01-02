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
  const readings: Readings = { read: () => new Map(kept), add: (_language, map) => writes.push(new Map(map)) };
  const store = createFormStore({ read: async () => new Map(), write: async () => {}, tables, readings });
  return { store, writes };
}

describe('a spelling read as another word', () => {
  it('follows that word, a headword of its own too, and says so to listeners', async () => {
    const { store, writes } = setUp();
    expect(store.formOf('es', 'aguanta')).toBe('aguanta');
    const heard: string[][] = [];
    store.subscribe((_language, words) => heard.push(words));
    store.readAs('es', 'aguanta', 'aguantar');
    expect(store.formOf('es', 'aguanta')).toBe('aguantar');
    expect(store.formsOf('es', 'aguantar')).toEqual(['aguanta']);
    expect(heard).toEqual([['aguanta']]);
    await Promise.resolve();
    expect(writes.at(-1)).toEqual(new Map([['aguanta', 'aguantar']]));
  });

  it('is read back from where it is kept', () => {
    const { store } = setUp(new Map([['aguanta', 'aguantar']]));
    expect(store.formOf('es', 'aguanta')).toBe('aguantar');
    expect(store.relatedForms('es', 'aguantar')).toContain('aguanta');
  });
});

describe('a spelling read as its own word', () => {
  /** A table that makes "mata" a form of matar only. */
  const matar = {
    answer: (_language: string, word: string): TableAnswer | null => (word === 'mata' ? ({ self: 'mata', candidates: ['matar'] } as TableAnswer) : null),
    formsOf: (_language: string, form: string) => (form === 'matar' ? ['mata'] : []),
    subscribe: () => () => {},
    settled: () => true,
  } as unknown as FormTables;

  it('is itself, not the word the table makes it a form of ("una mata", a shrub, not matar)', async () => {
    const writes: Map<string, string>[] = [];
    const store = createFormStore({ read: async () => new Map(), write: async () => {}, tables: matar, readings: { read: () => new Map(), add: (_l, map) => writes.push(new Map(map)) } });
    expect(store.formOf('es', 'mata')).toBe('matar');
    store.readAs('es', 'mata', 'mata');
    expect(store.formOf('es', 'mata')).toBe('mata');
    expect(store.relatedForms('es', 'mata')).toEqual([]);
    await Promise.resolve();
    expect(writes.at(-1)).toEqual(new Map([['mata', 'mata']]));
  });

  it('can change its mind: read as matar before, as its own word now', () => {
    const store = createFormStore({ read: async () => new Map(), write: async () => {}, tables: matar, readings: { read: () => new Map([['mata', 'matar']]), add: () => {} } });
    store.readAs('es', 'mata', 'mata');
    expect(store.formOf('es', 'mata')).toBe('mata');
  });

  it('is kept where readings are kept', async () => {
    const { cleanReadings } = await import('../src/phrases/forms');
    expect(cleanReadings({ es: { mata: 'mata', aguanta: 'aguantar', x: '' } })).toEqual({ es: { mata: 'mata', aguanta: 'aguantar' } });
  });
});

describe('readings kept in another tab', () => {
  it('are taken in, and are not written over by a reading given here', async () => {
    const { forms, READ_AS_KEY } = await import('../src/phrases/forms');
    localStorage.clear();
    forms.readAs('nl', 'liep', 'lopen');
    await Promise.resolve();
    // Another tab adds one, and says so as browsers do.
    localStorage.setItem(READ_AS_KEY, JSON.stringify({ nl: { liep: 'lopen', was: 'zijn' } }));
    const heard: unknown[] = [];
    const stop = forms.subscribe((_language, words, _all, reread) => heard.push(...words, reread));
    window.dispatchEvent(new StorageEvent('storage', { key: READ_AS_KEY }));
    stop();
    expect(forms.formOf('nl', 'was')).toBe('zijn');
    // Told as read in another way, so that the page here shows the word's level again (vocab/join-forms.ts).
    expect(heard).toEqual(['was', true]);
    // One it has not said yet stays too.
    localStorage.setItem(READ_AS_KEY, JSON.stringify({ nl: { liep: 'lopen', was: 'zijn', at: 'eten' } }));
    forms.readAs('nl', 'gaf', 'geven');
    await Promise.resolve();
    expect(JSON.parse(localStorage.getItem(READ_AS_KEY) ?? '{}').nl).toEqual({ liep: 'lopen', was: 'zijn', at: 'eten', gaf: 'geven' });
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

describe('a spelling read as a dictionary form that is usually another word', () => {
  /** "pedidos": the noun pedido's plural and the verb's participle; "pedido" alone is usually pedir's participle. */
  const pedir = {
    answer: (_language: string, word: string): TableAnswer | null =>
      word === 'pedidos' ? ({ candidates: ['pedir', 'pedido'] } as TableAnswer) : word === 'pedido' ? ({ self: 'pedido', candidates: ['pedir', 'pedido'] } as TableAnswer) : null,
    formsOf: (_language: string, form: string) => (form === 'pedir' ? ['pedido', 'pedidos'] : []),
    subscribe: () => () => {},
    settled: () => true,
  } as unknown as FormTables;

  it('stays on that form ("los pedidos" read as the noun pedido, not walked on to pedir)', () => {
    const store = createFormStore({ read: async () => new Map(), write: async () => {}, tables: pedir, readings: { read: () => new Map(), add: () => {} } });
    expect(store.formOf('es', 'pedidos')).toBe('pedir');
    store.readAs('es', 'pedidos', 'pedido');
    expect(store.formOf('es', 'pedidos')).toBe('pedido');
    expect(store.formOf('es', 'pedido')).toBe('pedir');
  });
});
