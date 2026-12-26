// Tables of word forms (sprint F2): reading them, choosing between dictionary forms, and their use for levels.
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { closeDatabases } from '../src/vocab/db';
import { joinTables, parseFormTable, tableKey } from '../src/forms/table';
import { lookUpForms, setFormTable, tableForm } from '../src/forms/registry';
import { withUsualFirst } from '../src/forms/usual';
import { tableSplit } from '../src/dictionary/compounds';
import { createFormStore, type FormTables } from '../src/phrases/forms';
import type { FormTable } from '../src/forms/table';
import { ARABIC, NORWEGIAN, NORWEGIAN_SUPPLEMENT, NORWEGIAN_WIKTIONARY, SPANISH } from './fixtures/form-tables';

beforeEach(async () => {
  await closeDatabases();
  indexedDB = new IDBFactory();
  localStorage.clear();
});

describe('a table file', () => {
  const es = parseFormTable(SPANISH);

  it('gives a form its dictionary forms in the table\'s order', () => {
    expect(es.candidates('fue')).toEqual(['ir', 'ser']);
    expect(es.candidates('como')).toEqual(['como', 'comer']);
    expect(es.candidates('podía')).toEqual(['poder']);
    expect(es.candidates('podemos')).toEqual(['poder']);
    expect(es.candidates('casa')).toEqual(['casa', 'casar']);
  });

  it('knows a dictionary form with no other, and nothing else', () => {
    expect(es.candidates('de')).toEqual([]);
    expect(es.candidates('poder')).toEqual([]);
    expect(es.candidates('xyz')).toBeNull();
    expect(es.candidates('')).toBeNull();
    // A prefix of a dictionary form is not one.
    expect(es.candidates('pod')).toBeNull();
  });

  it('counts families and lists a dictionary form\'s forms', () => {
    expect(es.family('poder')).toBe(5);
    expect(es.family('casa')).toBe(2);
    expect(es.family('de')).toBe(0);
    expect(es.family('nada')).toBe(0);
    expect(es.formsOf('ir')).toEqual(['fue', 'va', 'voy', 'iba']);
    expect(es.formsOf('casa')).toEqual(['casas']);
    expect(es.size).toEqual({ pairs: 24, lemmas: 8 });
  });

  it('reads a last line without a newline, and refuses a file that is not a table', () => {
    const t = parseFormTable('#hilight-forms 1 lemma-edits\nhus 3et');
    expect(t.candidates('huset')).toEqual(['hus']);
    expect(t.candidates('hus')).toEqual([]);
    expect(() => parseFormTable('<html>')).toThrow();
  });

  it('joins Norwegian\'s two tables, the word bank\'s candidates first, families counted over both', () => {
    const nb = joinTables([parseFormTable(NORWEGIAN), parseFormTable(NORWEGIAN_SUPPLEMENT)]);
    expect(nb.candidates('dragen')).toEqual(['dragen', 'drage']);
    expect(nb.candidates('noder')).toEqual(['node']);
    expect(nb.candidates('utsagn')).toEqual([]);
    expect(nb.candidates('nope')).toBeNull();
    expect(nb.family('drage')).toBe(3);
    expect(nb.size.lemmas).toBe(8);
  });

  it('puts a table\'s "only its own word" after the readings another table gives (Nynorsk "var" after være)', () => {
    const lone = (rows: Record<string, string[]>): FormTable => ({ candidates: (key) => rows[key] ?? null, family: () => 0, formsOf: () => [], size: { pairs: 0, lemmas: 0 } });
    const nb = joinTables([lone({ var: [], gjorde: [], og: [] }), lone({ var: ['være', 'var'], gjorde: ['gjøre'] })]);
    expect(nb.candidates('var')).toEqual(['være', 'var']);
    expect(nb.candidates('gjorde')).toEqual(['gjøre', 'gjorde']);
    expect(nb.candidates('og')).toEqual([]);
  });
});

describe('the table key', () => {
  it('is NFC and lower case', () => {
    expect(tableKey('es', 'Podía')).toBe('podía');
  });

  it('strips Arabic vowel marks, superscript alef and tatweel, as the table was built', () => {
    expect(tableKey('ar', 'كُتُب')).toBe('كتب');
    expect(tableKey('ar', 'كتـــب')).toBe('كتب');
    expect(tableKey('ar', 'هٰذا')).toBe('هذا');
    const ar = parseFormTable(ARABIC);
    expect(lookUpForms(ar, 'ar', 'كُتُبٌ')).toEqual({ self: 'كتب', candidates: ['كتاب'] });
  });
});

describe('the Norwegian genitive -s', () => {
  const nb = parseFormTable(NORWEGIAN);
  it('is the stem when the stem is in the table', () => {
    expect(lookUpForms(nb, 'nb', 'verdens')).toEqual({ self: 'verden', candidates: [], genitive: true });
    expect(lookUpForms(nb, 'nb', 'husets')).toEqual({ self: 'huset', candidates: ['hus'], genitive: true });
  });
  it('is not guessed for other languages or unknown stems', () => {
    expect(lookUpForms(nb, 'nb', 'xyzs')).toBeNull();
    expect(lookUpForms(parseFormTable(SPANISH), 'es', 'casass')).toBeNull();
  });
});

describe('the name of a letter', () => {
  // As the Spanish table has it: "es" is listed first as the plural of the letter "e", then as a form of ser.
  const table = parseFormTable('#hilight-forms 1 lemma-edits\ne 1s|0\nser 0es|1 0eres\n');

  it('comes after the other dictionary forms of a form', () => {
    expect(lookUpForms(table, 'es', 'es')).toEqual({ self: 'es', candidates: ['ser', 'e'] });
    expect(storeWith({ es: table }).store.formOf('es', 'es')).toBe('ser');
  });

  it('stays when it is the only one', () => {
    const letters = parseFormTable('#hilight-forms 1 lemma-edits\no 1es\n');
    expect(lookUpForms(letters, 'es', 'oes')).toEqual({ self: 'oes', candidates: ['o'] });
  });
});

/** A forms store with these tables and saved words, as the vocabulary gives them. */
function storeWith(tables: Record<string, FormTable>, saved: Record<string, string[]> = {}) {
  let current = tables;
  const listeners = new Set<(language: string) => void>();
  const source: FormTables = {
    answer: (language, word) => (current[language] ? lookUpForms(current[language], language, word) : null),
    formsOf: (language, lemma) => current[language]?.formsOf(lemma) ?? [],
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
  const store = createFormStore({ read: async () => new Map(), write: async () => {}, tables: source });
  const isSaved = (language: string, word: string) => saved[language]?.includes(word) === true;
  store.useSaved({
    isSaved,
    showsLevelOf: (language, word) => {
      const form = store.formOf(language, word);
      return form !== word && isSaved(language, form) ? form : undefined;
    },
  });
  return {
    store,
    saved,
    replace(next: Record<string, FormTable>) {
      current = next;
      for (const listener of listeners) listener(Object.keys({ ...tables, ...next })[0]!);
    },
  };
}

describe('choosing between dictionary forms', () => {
  const es = parseFormTable(SPANISH);
  const nb = parseFormTable(NORWEGIAN);

  it('names a word two steps from its dictionary form among those that show its level (rió: rio, a form of reír)', () => {
    const { store } = storeWith({ es: parseFormTable('#hilight-forms 1 lemma-edits\nreír 1io\n') });
    store.learn('es', 'rió', 'rio');
    expect(store.formOf('es', 'rió')).toBe('reír');
    expect(store.formsOf('es', 'reír').sort()).toEqual(['rio', 'rió']);
    expect(store.relatedForms('es', 'reír')).toContain('rió');
  });

  it('does not depend on which other words are saved', () => {
    const { store, saved } = storeWith({ es });
    expect(store.formOf('es', 'fue')).toBe('ir');
    saved.es = ['ser'];
    expect(store.formOf('es', 'fue')).toBe('ir');
  });

  it('(b) keeps a saved word that is a dictionary form as itself, whatever word its spelling usually is', () => {
    // As in Russian: могу is a form of мочь, which the table lists as a form of its partner смочь first.
    const verbs = joinTables([parseFormTable('#hilight-forms 1 lemma-edits\nсмочь 0мочь\nмочь 0могу\n'), parseFormTable('#hilight-forms 1 lemma-edits\nмочь 0могу|0мочь\n')]);
    const { store, saved } = storeWith({ ru: verbs });
    expect(store.candidates('ru', 'мочь')).toEqual(['смочь', 'мочь']);
    expect(store.formOf('ru', 'мочь')).toBe('смочь');
    saved.ru = ['мочь'];
    expect(store.formOf('ru', 'мочь')).toBe('мочь');
  });

  it('a lookup does not move a word away from a dictionary form whose level it shows', () => {
    const { store, saved } = storeWith({ es });
    saved.es = ['ir'];
    store.learn('es', 'fue', 'ser');
    expect(store.formOf('es', 'fue')).toBe('ir');
    store.learn('es', 'fue', 'fue');
    expect(store.formOf('es', 'fue')).toBe('ir');
  });

  it('(c) follows what a lookup of this very word gave', () => {
    const { store } = storeWith({ es });
    expect(store.formOf('es', 'fue')).toBe('ir');
    store.learn('es', 'fue', 'ser');
    expect(store.formOf('es', 'fue')).toBe('ser');
    // A headword of its own ("casa" is the table's first candidate for itself) is not moved by a lookup.
    expect(store.formOf('es', 'casa')).toBe('casa');
    store.learn('es', 'casa', 'casar');
    expect(store.formOf('es', 'casa')).toBe('casa');
  });

  it('(c) still follows a lookup that found the word as its own dictionary form after a reload (R21 kasia-3)', async () => {
    const source: FormTables = { answer: (language, word) => lookUpForms(es, language, word), formsOf: (_language, lemma) => es.formsOf(lemma), subscribe: () => () => {} };
    const cache = new Map<string, string | null>();
    const device = () =>
      createFormStore({
        read: async () => new Map(cache),
        write: async (_language, lemmas) => {
          for (const [word, lemma] of lemmas) cache.set(word, lemma);
        },
        tables: source,
      });
    const before = device();
    await before.load('es');
    before.learn('es', 'fue', 'fue');
    expect(before.formOf('es', 'fue')).toBe('fue');
    await new Promise((resolve) => setTimeout(resolve, 0));
    const after = device();
    await after.load('es');
    expect(after.formOf('es', 'fue')).toBe('fue');
    // A later lookup that gives a dictionary form replaces the kept answer.
    after.learn('es', 'fue', 'ser');
    await new Promise((resolve) => setTimeout(resolve, 0));
    const later = device();
    await later.load('es');
    expect(later.formOf('es', 'fue')).toBe('ser');
  });

  it('(c) does not follow a lookup that found a page of the spelling\'s own, where real text says it is usually another word (Polish poszła)', () => {
    const { store } = storeWith({ es: withUsualFirst(es, new Map([['fue', 'ser']])) });
    store.learn('es', 'fue', 'fue');
    expect(store.formOf('es', 'fue')).toBe('ser');
  });

  it('(d) takes the table\'s first candidate: the word itself when it is a dictionary form in its own right', () => {
    const { store } = storeWith({ es, nb });
    expect(store.formOf('es', 'fue')).toBe('ir');
    expect(store.formOf('es', 'casa')).toBe('casa');
    expect(store.formOf('es', 'como')).toBe('como');
    expect(store.formOf('es', 'casas')).toBe('casa');
    // The word bank alone lists dragen first as a word of its own.
    expect(store.formOf('nb', 'dragen')).toBe('dragen');
  });

  it('(d) for Norwegian takes Wiktionary\'s first candidate where it knows the form, else the word bank\'s', () => {
    const joined = joinTables([parseFormTable(NORWEGIAN_WIKTIONARY), parseFormTable(NORWEGIAN)]);
    const { store } = storeWith({ nb: joined });
    expect(store.formOf('nb', 'dragen')).toBe('drage');
    expect(store.candidates('nb', 'dragen')).toEqual(['drage', 'dragen']);
    expect(store.formOf('nb', 'dragene')).toBe('drage');
    // Not in Wiktionary's table: the word bank's.
    expect(store.formOf('nb', 'ledelsen')).toBe('ledelse');
  });

  it('leaves a word that is only its own dictionary form, or not in the table, as it is', () => {
    const { store } = storeWith({ es });
    expect(store.formOf('es', 'de')).toBe('de');
    expect(store.formOf('es', 'nada')).toBe('nada');
    expect(store.formOf('fr', 'été')).toBe('été');
  });

  it('follows a chosen form to its own dictionary form, so a level is stored where it is shown', () => {
    // x is a form of y, and y a form of z.
    const { store } = storeWith({ es: parseFormTable('#hilight-forms 1 lemma-edits\ny 0x\nz 0y\n') });
    expect(store.formOf('es', 'x')).toBe('z');
  });

  it('(a) a correction to the word itself keeps it apart, through the app\'s level forms', async () => {
    const { levelForms } = await import('../src/vocab/level-forms');
    const { setCorrections } = await import('../src/text/corrections');
    setFormTable('nb', joinTables([parseFormTable(NORWEGIAN_WIKTIONARY), nb]));
    try {
      expect(levelForms.formOf('nb', 'dragen')).toBe('drage');
      setCorrections('nb', { joins: [], splits: [], forms: [{ printed: 'dragen', form: 'dragen' }], names: [] });
      expect(levelForms.formOf('nb', 'dragen')).toBe('dragen');
      expect(levelForms.formsOf('nb', 'drage')).not.toContain('dragen');
    } finally {
      setCorrections('nb', null);
      setFormTable('nb', null);
    }
  });

  it('lists the table\'s candidates and the lookup\'s answer for the popup', () => {
    const { store } = storeWith({ es, nb });
    expect(store.candidates('nb', 'dragen')).toEqual(['dragen', 'drage']);
    store.learn('es', 'fue', 'irse');
    expect(store.candidates('es', 'fue')).toEqual(['ir', 'ser', 'irse']);
    expect(store.candidates('nb', 'verdens')).toEqual(['verden']);
    expect(store.candidates('es', 'nada')).toEqual([]);
  });

  it('knows a word\'s form from the table, and every form that may show a word\'s level', () => {
    const { store } = storeWith({ es });
    expect(store.known('es', 'podía')).toBe(true);
    expect(store.known('es', 'de')).toBe(true);
    expect(store.known('es', 'nada')).toBe(false);
    expect(store.formsOf('es', 'poder').sort()).toEqual(['podemos', 'podía', 'pudo', 'puede', 'puedo']);
    // fue follows ir (d): it is a form of ir, and may show ser's level, so it is repainted with either.
    expect(store.formsOf('es', 'ser')).not.toContain('fue');
    expect(store.relatedForms('es', 'ser')).toContain('fue');
  });

  it('tells listeners when a table comes or goes, for every word', () => {
    const { store, replace } = storeWith({});
    const heard: [string, string[], boolean | undefined][] = [];
    store.subscribe((language, words, all) => heard.push([language, words, all]));
    expect(store.formOf('es', 'podía')).toBe('podía');
    replace({ es });
    expect(heard).toEqual([['es', [], true]]);
    expect(store.formOf('es', 'podía')).toBe('poder');
  });

  it('answers fast enough for every word of a long section', () => {
    const { store } = storeWith({ es });
    const words = ['fue', 'podía', 'casa', 'de', 'nada', 'como', 'puedo', 'era'];
    const started = performance.now();
    for (let i = 0; i < 30_000; i++) store.formOf('es', words[i % words.length]!);
    expect(performance.now() - started).toBeLessThan(500);
  });
});

describe('compounds from the table', () => {
  afterEach(() => setFormTable('nb', null));

  it('split into two words the table knows, the last part an inflected form', () => {
    setFormTable('nb', parseFormTable(NORWEGIAN));
    expect(tableSplit('nb', 'militærledelsen', (part) => tableForm('nb', part))).toEqual({ first: 'militær', head: 'ledelse' });
    expect(tableForm('nb', 'militærledelsen')).toBeNull();
  });

  it('are not guessed when a part is missing', () => {
    setFormTable('nb', parseFormTable(NORWEGIAN));
    expect(tableSplit('nb', 'maskinlæring', (part) => tableForm('nb', part))).toBeNull();
  });
});
