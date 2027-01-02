import { translationKeepsName } from '../src/dictionary/sense-fit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { countWord, emptyCapitals, isBookName, isMostlyName, mostlyNames, namesOfBook, printedOnlyAsName, setBookNames } from '../src/text/book-names';
import { readOf } from './read-of';
import { lookupCasing, opensSentence, opensSentenceAt } from '../src/dictionary/casing';
import { forgetCompounds } from '../src/dictionary/compound-parts';
import { lookupWord } from '../src/dictionary/lookup';
import { forgetMisses } from '../src/dictionary/wiktionary-lookup';
import { forgetRemembered } from '../src/dictionary/definition-memory';
import { withLayers } from '../src/dictionary/definition-layers';
import { useGrammarSenses } from '../src/dictionary/grammar-senses';

vi.mock('../src/vocab/db', () => ({
  getDefinitionFrom: vi.fn(async () => null),
  putDefinition: vi.fn(async () => {}),
  deleteDefinitionsFrom: vi.fn(async () => {}),
}));

/** The book's counts, from its words as [printed, opens a sentence]. */
function countsOf(language: string, words: ([string, boolean] | [string, boolean, boolean])[]) {
  const counts = emptyCapitals();
  for (const [printed, opening, beside] of words) countWord(counts, language, printed, opening, beside);
  return counts;
}

const never = () => false;

describe("a book's names", () => {
  it('is a word printed with a capital inside a sentence, never in lower case, twice or more', () => {
    const book = countsOf('es', [
      ['Baba', true],
      ['Baba', false],
      ['Thuli', false],
      ['Thuli', false],
      ['Hoy', true],
      ['Hoy', false],
      ['hoy', false],
      ['Zama', false],
      ['CASA', false],
      ['CASA', false],
    ]);
    expect([...namesOfBook(book, never)].sort()).toEqual(['baba', 'thuli']);
  });

  it('adds up the sections: a lower-case use in another chapter still says it is a word', () => {
    const { capitals } = readOf([['Il voit Rose et il aime Rose.'], ['Voilà une rose.']], 'fr');
    expect(namesOfBook(capitals, never).has('rose')).toBe(false);
    expect(namesOfBook(readOf([['Il voit Rose et il aime Rose.']], 'fr').capitals, never).has('rose')).toBe(true);
  });

  it('tells a word printed only as part of a name, though not in German, where every noun has a capital', () => {
    const { capitals } = readOf([['El Apagador brilla. Marta vio a Marta.', 'Casi vio a Casi.']], 'es');
    expect(printedOnlyAsName(capitals, 'es', 'apagador')).toBe(true);
    expect(printedOnlyAsName(capitals, 'es', 'casi')).toBe(false);
    expect(printedOnlyAsName(readOf([['Das ist ein Haus.']], 'de').capitals, 'de', 'haus')).toBe(false);
  });

  it('takes a word for a name where a sentence starts, when it has a capital inside sentences as often as not', () => {
    const { capitals } = readOf([['La señora Rosa vio una rosa.', 'Rosa levantó la mirada.', 'El perro vio El Escorial y el mar, y el sol.', 'Marta vio la casa.']], 'es');
    expect([...mostlyNames(capitals, 'es', never)].sort()).toEqual(['escorial', 'rosa']);
    expect(mostlyNames(capitals, 'es', (key) => key === 'rosa').has('rosa')).toBe(false);
  });

  it('tells nothing by capitals in German, where every noun has one, or in a script without them', () => {
    expect(mostlyNames(readOf([['Er sah das Haus und Rosa.']], 'de').capitals, 'de', never).size).toBe(0);
    expect(mostlyNames(readOf([['सीता ने घर देखा।']], 'hi').capitals, 'hi', never).size).toBe(0);
  });

  it('leaves out words the language calls ordinary (I, Monsieur)', () => {
    const book = countsOf('en', [['I', false], ['I', false], ['Monsieur', false], ['Monsieur', true], ['Anna', false], ['Anna', true]]);
    expect([...namesOfBook(book, (key) => key === 'monsieur')]).toEqual(['anna']);
  });

  it('leaves out a word seen only inside a name of several words (Российской Федерации)', () => {
    const book = countsOf('ru', [['Российской', false, true], ['Российской', false, true], ['Анна', false, true], ['Анна', false]]);
    expect([...namesOfBook(book, never)]).toEqual(['анна']);
  });

  it('counts nothing in scripts without capitals', () => {
    const book = countsOf('ko', [['대전', false], ['대전', false]]);
    expect(namesOfBook(book, never).size).toBe(0);
  });

  it('reads a word at a sentence start as opensSentence does', () => {
    const text = 'Er sagte: „Baba kommt. Dann (Thuli) und Zama';
    for (const word of ['Er', 'Baba', 'Dann', 'Thuli', 'und', 'Zama']) {
      const at = text.indexOf(word);
      expect(opensSentenceAt(text, at), word).toBe(opensSentence(text.slice(0, at)));
    }
  });
});

describe('looking up one of the book names', () => {
  const fetchMock = vi.fn<typeof fetch>();
  const PAGES: Record<string, unknown> = {
    baba: { es: [{ partOfSpeech: 'Noun', language: 'Spanish', definitions: [{ definition: 'drool' }] }] },
    zelda: { es: [{ partOfSpeech: 'Verb', language: 'Spanish', definitions: [{ definition: 'to know' }] }] },
    Zelda: {
      en: [
        { partOfSpeech: 'Proper noun', language: 'English', definitions: [{ definition: 'A male given name' }] },
        { partOfSpeech: 'Noun', language: 'English', definitions: [{ definition: 'a doll' }] },
      ],
    },
    франций: { ru: [{ partOfSpeech: 'Noun', language: 'Russian', definitions: [{ definition: 'francium' }] }] },
    Франция: { ru: [{ partOfSpeech: 'Proper noun', language: 'Russian', definitions: [{ definition: 'France' }] }] },
    Dios: { es: [{ partOfSpeech: 'Proper noun', language: 'Spanish', definitions: [{ definition: 'God' }] }] },
  };
  beforeEach(() => {
    useGrammarSenses('es', '');
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockReset().mockImplementation(async (input) => {
      const url = new URL(String(input));
      const page = decodeURIComponent(url.pathname.split('/definition/')[1] ?? '');
      if (PAGES[page]) return new Response(JSON.stringify(PAGES[page]));
      if (url.searchParams.get('prop') === 'sections') return new Response(JSON.stringify({ error: { code: 'missingtitle' } }));
      return new Response(JSON.stringify({ title: 'Not found' }), { status: 404 });
    });
    forgetMisses();
    forgetCompounds();
    forgetRemembered();
    setBookNames('es', { names: new Set(['baba', 'dios', 'zelda']), mostly: new Set(['rosa']), bothWays: new Set(['rosa']) });
  });
  afterEach(() => setBookNames(null, null));

  it('asks for the capitalised page first, also at the start of a sentence', () => {
    expect(isBookName('es', 'Baba')).toBe(true);
    expect(isBookName('es', 'baba')).toBe(false);
    expect(isBookName('fr', 'Baba')).toBe(false);
    expect([isMostlyName('es', 'Rosa'), isMostlyName('es', 'rosa'), isMostlyName('es', 'ROSA'), isBookName('es', 'Rosa')]).toEqual([true, false, false, false]);
    expect(lookupCasing('es', 'baba', 'Baba', true)).toEqual({ casing: 'capital', capital: 'Baba' });
    expect(lookupCasing('es', 'baba', 'baba', false)).toBeNull();
  });

  it('falls back to the lower-case word when the name has no page (the panel then reads the translation)', async () => {
    const result = await lookupWord('es', 'baba', { printed: 'Baba', opening: true });
    expect(result.ok && result.entry.definitions.map((d) => d.text)).toEqual(['drool']);
  });

  it('shows the name\'s own page when it has one', async () => {
    const result = await lookupWord('es', 'dios', { printed: 'Dios', opening: true });
    expect(result.ok && result.entry.definitions.map((d) => d.text)).toEqual(['God']);
  });

  it('gives a name without a page in its language the name\'s lines of the English part', async () => {
    const result = await lookupWord('es', 'zelda', { printed: 'Zelda', opening: true });
    expect(result.ok && result.entry.definitions.map((d) => d.text)).toEqual(['A male given name']);
  });

  it('asks for the dictionary form of a name in another case before the ordinary word: "of France" is no "francium"', async () => {
    const result = await lookupWord('ru', 'франции', { printed: 'Франции', opening: false });
    expect(result.ok && result.entry.word).toBe('Франция');
  });

  it('puts HiLight\'s own definition of the name before the word its letters spell', () => {
    useGrammarSenses('es', 'dios\tNoun\ta god\ndios\tProper noun\tGod (the one)');
    const entry = { word: 'Dios', phonetic: '', definitions: [{ partOfSpeech: 'Proper noun', text: 'God' }] };
    expect(withLayers('es', 'dios', entry, false).definitions.map((d) => d.text)).toEqual(['God (the one)', 'a god', 'God']);
  });

  it('leaves the same word in lower case an ordinary word', async () => {
    const result = await lookupWord('es', 'baba', { printed: 'baba', opening: false });
    expect(result.ok && result.entry.definitions.map((d) => d.text)).toEqual(['drool']);
  });
});

describe('a name the sentence translation keeps', () => {
  const drool = [{ text: 'drool, slobber', partOfSpeech: 'Noun' }];
  const north = [{ text: 'north', partOfSpeech: 'Noun' }];
  const read = (whole: string, own: string[] | null = null) => ({ whole, own, to: 'en' });

  it('is a name when the translation keeps it and no sense fits', () => {
    expect(translationKeepsName('Baba', drool, read('Baba is hungry.'))).toBe(true);
    expect(translationKeepsName('Baba', drool, read('Baba is hungry.', ['Baba']))).toBe(true);
  });

  it('keeps the dictionary where a sense fits the translation', () => {
    expect(translationKeepsName('Nord', north, read('He went to the North.'))).toBe(false);
    expect(translationKeepsName('Nord', north, read('Nord said north.', ['north']))).toBe(false);
  });

  it('needs the word as printed, with its capital, in the translation', () => {
    expect(translationKeepsName('Baba', drool, read('Babar is hungry.'))).toBe(false);
    expect(translationKeepsName('baba', drool, read('baba is hungry.'))).toBe(false);
    expect(translationKeepsName('ONU', drool, read('The ONU met.'))).toBe(false);
    expect(translationKeepsName('Baba', drool, null)).toBe(false);
    expect(translationKeepsName('Baba', [], read('Baba is hungry.'))).toBe(false);
  });
});
