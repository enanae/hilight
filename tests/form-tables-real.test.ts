// @vitest-environment node
// The real tables in public/forms/, read as the app reads them (in tables.json's order), and the dictionary form each test word follows.
import { readFileSync } from 'node:fs';
import { gunzipSync, strFromU8 } from 'fflate';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { closeDatabases, getWords, putWords } from '../src/vocab/db';
import { createVocabulary } from '../src/vocab/vocabulary';
import { joinTables, parseFormTable } from '../src/forms/table';
import { lookUpForms, setOlderSpelling } from '../src/forms/registry';
import { parseUsualForms, tableInUse } from '../src/forms/usual';
import { createFormStore, type FormTables } from '../src/phrases/forms';
import type { FormTable } from '../src/forms/table';
import type { FormsManifest } from '../src/forms/download';

const DIR = new URL('../public/forms/', import.meta.url);
const read = (name: string): Uint8Array => new Uint8Array(readFileSync(new URL(name, DIR)) as ArrayLike<number>);
const manifest = JSON.parse(strFromU8(read('tables.json'))) as FormsManifest;

/** The language's usual words, as the app reads them (src/forms/usual.ts), where it has a file. */
function usualOf(language: string): ReadonlyMap<string, string> {
  try {
    return parseUsualForms(readFileSync(new URL(`../src/forms/usual/${language}.txt`, import.meta.url), 'utf8') as string);
  } catch {
    return new Map();
  }
}

function load(language: string): FormTable {
  return tableInUse(joinTables(manifest.languages[language]!.files.map((file) => parseFormTable(strFromU8(gunzipSync(read(file.path)))))), language, usualOf(language));
}

function storeFor(tables: Record<string, FormTable>) {
  const source: FormTables = {
    answer: (language, word) => (tables[language] ? lookUpForms(tables[language], language, word) : null),
    formsOf: (language, lemma) => tables[language]?.formsOf(lemma) ?? [],
    subscribe: () => () => {},
  };
  return createFormStore({ read: async () => new Map(), write: async () => {}, tables: source });
}

beforeEach(async () => {
  await closeDatabases();
  indexedDB = new IDBFactory();
});

// Each test parses a whole language's real form table (about a second alone): a busy machine needs more than 5 s.
describe('the real tables', { timeout: 20_000 }, () => {
  const store = storeFor({ es: load('es'), nb: load('nb') });
  const answers = (language: string, words: string[]) =>
    Object.fromEntries(words.map((word) => [word, `${store.formOf(language, word)}  [${store.candidates(language, word).join(', ')}]`]));

  it('give Spanish words the table\'s own first candidate', () => {
    const es = answers('es', ['casa', 'como', 'para', 'entre', 'vino', 'fue', 'podía', 'cuenta', 'casas', 'dio']);
    console.log('es', es);
    expect(Object.fromEntries(Object.entries(es).map(([w, a]) => [w, a.split('  ')[0]]))).toEqual({
      casa: 'casa',
      como: 'como',
      para: 'para',
      entre: 'entre',
      vino: 'vino',
      // Text uses "fue" as ser ("was") twenty times as often as ir ("went"): the usual-words list puts ser first.
      fue: 'ser',
      podía: 'poder',
      cuenta: 'cuenta',
      casas: 'casa',
      dio: 'dar',
    });
  });

  it('keep common Swedish words out of another word\'s row (skydd "protection" was filed under sky, son under so "sow")', () => {
    const swedish = storeFor({ sv: load('sv') });
    const words = ['skydd', 'son', 'katt', 'andas', 'uttalande', 'stöds', 'månen'];
    expect(Object.fromEntries(words.map((word) => [word, swedish.formOf('sv', word)]))).toEqual({
      skydd: 'skydd',
      son: 'son',
      katt: 'katt',
      andas: 'andas',
      uttalande: 'uttalande',
      stöds: 'stödja',
      månen: 'måne',
    });
  });

  it('file the feminine and plural of a participle under its verb, unless the participle is a word of its own (24 Dec 2026)', () => {
    const words = {
      it: ['considerato', 'considerata', 'fatte', 'permesse', 'prodotti', 'sole', 'gatto', 'canti'],
      fr: ['connue', 'utilisés', 'étudiants', 'réfugiés', 'produite', 'produits', 'soupe', 'planche', 'parent'],
      pt: ['compostas', 'organizados', 'ruídos'],
    };
    const store = storeFor({ it: load('it'), fr: load('fr'), pt: load('pt') });
    expect(Object.fromEntries(Object.entries(words).map(([language, list]) => [language, list.map((word) => store.formOf(language, word))]))).toEqual({
      it: ['considerare', 'considerare', 'fare', 'permettere', 'prodotto', 'sole', 'gatto', 'canto'],
      fr: ['connaître', 'utiliser', 'étudiant', 'réfugié', 'produire', 'produit', 'soupe', 'planche', 'parent'],
      pt: ['compor', 'organizar', 'ruído'],
    });
  });

  it('file common Dutch words under themselves, and words made from names under their first form (24 Dec 2026)', () => {
    const store = storeFor({ nl: load('nl') });
    const followed = ['kat', 'boer', 'acteur', 'daarna', 'nederlandse', 'Amerikanen', 'mislukte', 'ouders', 'katten'].map((word) => store.formOf('nl', word));
    expect(followed).toEqual(['kat', 'boer', 'acteur', 'daarna', 'nederlands', 'amerikaan', 'mislukken', 'ouder', 'kat']);
  });

  it('file Norwegian verbs under the verb, not a noun with the same ending (24 Dec 2026)', () => {
    const store = storeFor({ nb: load('nb') });
    const followed = ['jobber', 'ender', 'passer', 'kunder', 'kopper'].map((word) => store.formOf('nb', word));
    expect(followed).toEqual(['jobbe', 'ende', 'passe', 'kunde', 'kopp']);
  });

  it('file common Danish words under themselves (24 Dec 2026)', () => {
    const store = storeFor({ da: load('da') });
    const followed = ['mange', 'læge', 'død', 'angreb', 'selvom', 'båden', 'lærerne', 'handler'].map((word) => store.formOf('da', word));
    expect(followed).toEqual(['mange', 'læge', 'død', 'angreb', 'selvom', 'båd', 'lærer', 'handle']);
  });

  it('give a spelling that is also a rarer word of its own the word it usually is in text (Ane, 10 Dec: van and iba)', () => {
    const es = answers('es', ['van', 'iba', 'va', 'vas', 'era', 'son', 've', 'flores', 'veces', 'gracias', 'la', 'una', 'los']);
    console.log('es usual', es);
    expect(Object.fromEntries(Object.entries(es).map(([w, a]) => [w, a.split('  ')[0]]))).toEqual({
      van: 'ir',
      iba: 'ir',
      va: 'ir',
      vas: 'ir',
      era: 'ser',
      son: 'ser',
      ve: 'ver',
      flores: 'flor',
      veces: 'vez',
      gracias: 'gracias',
      la: 'la',
      una: 'una',
      los: 'los',
    });
  });

  it('give a past participle its verb, unless text uses it mostly as a noun (Ane, 10 Dec: pegado and pegar)', () => {
    const es = answers('es', ['pegado', 'pegadas', 'cansada', 'cubierta', 'dormido', 'estado', 'partido', 'helado', 'resultado']);
    console.log('es participles', es);
    expect(Object.fromEntries(Object.entries(es).map(([w, a]) => [w, a.split('  ')[0]]))).toEqual({
      pegado: 'pegar',
      pegadas: 'pegar',
      cansada: 'cansar',
      cubierta: 'cubrir',
      dormido: 'dormir',
      estado: 'estado',
      partido: 'partido',
      helado: 'helado',
      resultado: 'resultado',
    });
  });

  it('give a gerund or a plural the table also lists as a rare word of its own its verb or noun (Ane, 12 Dec: examinando, alfileres)', () => {
    const es = answers('es', ['examinando', 'alfileres', 'sumando', 'casa', 'gracias']);
    console.log('es rare own words', es);
    expect(Object.fromEntries(Object.entries(es).map(([w, a]) => [w, a.split('  ')[0]]))).toEqual({
      examinando: 'examinar',
      alfileres: 'alfiler',
      sumando: 'sumar',
      casa: 'casa',
      gracias: 'gracias',
    });
  });

  it('give a verb with pronouns joined to it the verb (Ane, 12 Dec: devolviéndosela)', () => {
    const es = answers('es', ['devolviéndosela', 'dígaselo', 'entregárselo', 'dándoselas', 'pásamelo', 'mirándola', 'pamela']);
    console.log('es pronouns joined', es);
    expect(Object.fromEntries(Object.entries(es).map(([w, a]) => [w, a.split('  ')[0]]))).toEqual({
      devolviéndosela: 'devolver',
      dígaselo: 'decir',
      entregárselo: 'entregar',
      dándoselas: 'dar',
      pásamelo: 'pasar',
      mirándola: 'mirar',
      pamela: 'pamela',
    });
  });

  it('give "van" and "iba" one level: the one set on either', async () => {
    const vocab = createVocabulary({ forms: storeFor({ es: load('es') }) });
    await vocab.load('es');
    await vocab.set('es', [{ word: 'iba', level: 3 }]);
    expect(vocab.level('es', 'van')).toBe(3);
    await vocab.set('es', [{ word: 'van', level: 1 }]);
    expect(vocab.level('es', 'iba')).toBe(1);
    expect(Object.fromEntries((await getWords('es')).map((r) => [r.word, r.level]))).toEqual({ ir: 1 });
  });

  it('give Norwegian words Wiktionary\'s first candidate where it knows them, else the word bank\'s', () => {
    const nb = answers('nb', ['hus', 'verden', 'verdens', 'gikk', 'dragen', 'dragene', 'drager', 'bøkene', 'større', 'intelligente']);
    console.log('nb', nb);
    expect(Object.fromEntries(Object.entries(nb).map(([w, a]) => [w, a.split('  ')[0]]))).toEqual({
      hus: 'hus',
      verden: 'verden',
      verdens: 'verden',
      gikk: 'gå',
      dragen: 'drage',
      dragene: 'drage',
      drager: 'drage',
      bøkene: 'bok',
      større: 'stor',
      intelligente: 'intelligent',
    });
  });

  it('read older Norwegian spellings as their modern words (gaa, efter, Gaden, kjøbte, mig) in a book in older spelling, and leave modern words alone', () => {
    setOlderSpelling('nb', true);
    const nb = answers('nb', ['gaar', 'efter', 'hvad', 'mig', 'gaden', 'kjøbte', 'gik', 'havde', 'kjærlighed', 'øieblik', 'paa', 'kvinde', 'hund', 'kald', 'bade', 'thomas']);
    expect(Object.fromEntries(Object.entries(nb).map(([w, a]) => [w, a.split('  ')[0]]))).toEqual({
      gaar: 'gå',
      efter: 'etter',
      hvad: 'hva',
      mig: 'meg',
      gaden: 'gate',
      kjøbte: 'kjøpe',
      gik: 'gå',
      havde: 'ha',
      kjærlighed: 'kjærlighet',
      øieblik: 'øyeblikk',
      paa: 'på',
      kvinde: 'kvinne',
      hund: 'hund',
      kald: 'kald',
      bade: 'bade',
      thomas: 'thomas',
    });
    setOlderSpelling('nb', false);
  });

  it('in a book in today\'s spelling, read only the listed older words (efter, mig), not names or English words by the reforms\' changes', () => {
    const nb = answers('nb', ['efter', 'mig', 'rakel', 'the', 'groth']);
    expect(Object.fromEntries(Object.entries(nb).map(([w, a]) => [w, a.split('  ')[0]]))).toEqual({
      efter: 'etter',
      mig: 'meg',
      rakel: 'rakel',
      the: 'the',
      groth: 'groth',
    });
  });

  it('read the words of a Norwegian novel in today\'s spelling as their usual words, not as rare Nynorsk words of their own (12 Dec 2026)', () => {
    const nb = answers('nb', ['sto', 'var', 'gjorde', 'fant', 'hans', 'rakel']);
    expect(Object.fromEntries(Object.entries(nb).map(([w, a]) => [w, a.split('  ')[0]]))).toEqual({
      sto: 'stå',
      var: 'være',
      gjorde: 'gjøre',
      fant: 'finne',
      hans: 'hans',
      rakel: 'rakel',
    });
  });

  it('give Norwegian words the word real text usually means, keep one-letter words as themselves, and stop at a dictionary form reached from another spelling', () => {
    const nb = answers('nb', ['å', 'i', 'ble', 'går', 'kan', 'håret', 'tankene', 'døra', 'spilleren', 'arbeiderne', 'helt', 'videre', 'sukker']);
    console.log('nb usual', nb);
    expect(Object.fromEntries(Object.entries(nb).map(([w, a]) => [w, a.split('  ')[0]]))).toEqual({
      // "for å drikke": the infinitive marker, not a form of the rare verb åe (Ane, 11 Dec 2026).
      å: 'å',
      i: 'i',
      ble: 'bli',
      // "Én elefant går": gå, not "i går", yesterday (Ane, 11 Dec 2026).
      går: 'gå',
      kan: 'kunne',
      håret: 'hår',
      tankene: 'tanke',
      // døra is a form of dør (door); "dør" printed alone usually means "dies", which døra never does.
      døra: 'dør',
      spilleren: 'spiller',
      arbeiderne: 'arbeider',
      helt: 'helt',
      videre: 'videre',
      sukker: 'sukker',
    });
    // The same in Spanish: "cuentos" (stories) is cuento, though the spelling cuento alone is usually contar.
    expect(store.formOf('es', 'cuentos')).toBe('cuento');
  });

  it('leave saved words that are dictionary forms in their own right where they are at the first move', async () => {
    await putWords(
      [
        ['casa', 2],
        ['casas', 1],
        ['como', 1],
        ['vino', 1],
        ['para', 2],
        ['fue', 1],
        ['podía', 1],
      ].map(([word, level]) => ({ language: 'es', word: word as string, level: level as 1 | 2 })),
    );
    const vocab = createVocabulary({ forms: storeFor({ es: load('es') }) });
    await vocab.load('es');
    const rows = Object.fromEntries((await getWords('es')).map((r) => [r.word, r.level]));
    console.log('es rows after the first move', rows);
    // casa and casas disagree: they join at once, at the one further along (Ane, 10 Dec).
    expect(rows).toEqual({ casa: 2, como: 1, vino: 1, para: 2, ser: 1, poder: 1 });
  });

  it('give a word the same dictionary form whichever of its other words are saved', () => {
    const withSaved = storeFor({ es: load('es'), nb: load('nb') });
    const saved = new Set(['es:ella', 'es:uno', 'es:ir', 'nb:dra']);
    withSaved.useSaved({ isSaved: (language, word) => saved.has(`${language}:${word}`), showsLevelOf: () => undefined });
    for (const [language, word, form] of [['es', 'la', 'la'], ['es', 'una', 'una'], ['es', 'fue', 'ser'], ['es', 'casas', 'casa'], ['nb', 'dragen', 'drage']] as const) {
      expect(withSaved.formOf(language, word)).toBe(form);
    }
  });

  it('do not move a saved "la" into a saved "ella" at the first move', async () => {
    await putWords([
      { language: 'es', word: 'ella', level: 1 },
      { language: 'es', word: 'la', level: 2 },
      { language: 'es', word: 'una', level: 2 },
      { language: 'es', word: 'uno', level: 1 },
    ]);
    const vocab = createVocabulary({ forms: storeFor({ es: load('es') }) });
    await vocab.load('es');
    const rows = Object.fromEntries((await getWords('es')).map((r) => [r.word, r.level]));
    expect(rows).toEqual({ ella: 1, la: 2, una: 2, uno: 1 });
  });
});

// Round 2 of the language readiness report (14 Dec 2026): tables for seven more languages, each with a rule of its own.
describe('the tables built for Russian, Turkish, Finnish, Swedish, Danish, Dutch and Polish', { timeout: 60_000 }, () => {
  const store = storeFor({ ru: load('ru'), tr: load('tr'), fi: load('fi'), sv: load('sv'), da: load('da'), nl: load('nl'), pl: load('pl') });
  const formOf = (language: string, word: string) => store.formOf(language, word);

  it('give a Russian or Polish participle with any ending its verb (24 Dec 2026)', () => {
    const lemma = (language: string, words: string[]) => Object.fromEntries(words.map((word) => [word, formOf(language, word)]));
    expect(lemma('ru', ['построенные', 'смотрящих', 'представлена', 'нанесенными', 'отличающимся', 'строгая'])).toEqual({
      построенные: 'построить',
      смотрящих: 'смотреть',
      представлена: 'представить',
      нанесенными: 'нанести',
      отличающимся: 'отличаться',
      строгая: 'строгий',
    });
    expect(lemma('pl', ['siedzącego', 'zbudowanych'])).toEqual({ siedzącego: 'siedzieć', zbudowanych: 'zbudować' });
  });

  it('read Russian without stress marks, and a form printed with е for ё', () => {
    expect(formOf('ru', 'столы')).toBe('стол');
    expect(formOf('ru', 'режиссера')).toBe('режиссёр');
  });

  it('keep a pronoun its own word, and do not read a pronoun table on a possessive\'s page as its forms', () => {
    expect(formOf('ru', 'мне')).toBe('мне');
    expect(formOf('sv', 'sina')).not.toBe('din');
    expect(formOf('sv', 'mig')).toBe('mig');
  });

  it('give common forms their dictionary word in every new language', () => {
    expect(formOf('tr', 'evler')).toBe('ev');
    expect(formOf('fi', 'taloissa')).toBe('talo');
    expect(formOf('sv', 'husen')).toBe('hus');
    expect(formOf('da', 'husene')).toBe('hus');
    expect(formOf('nl', 'huizen')).toBe('huis');
    expect(formOf('pl', 'domach')).toBe('dom');
  });
});
