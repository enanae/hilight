import { beforeEach, describe, expect, it, vi } from 'vitest';
import { bothCasings, lookupCasing, opensSentence, opensSentenceAt, ordinaryOrName, printedAsNoun } from '../src/dictionary/casing';
import { forgetCompounds } from '../src/dictionary/compound-parts';
import { lookupWord } from '../src/dictionary/lookup';
import { forgetMisses } from '../src/dictionary/wiktionary-lookup';
import { forgetRemembered, peekDefinition } from '../src/dictionary/definition-memory';
import { useGrammarSenses } from '../src/dictionary/grammar-senses';
import type { DictionaryEntry } from '../src/types';

// These tests read the dictionary's own answers, so HiLight's definitions of common grammar words (grammar-senses.ts) stay out.
for (const language of ['ar', 'da', 'de', 'en', 'es', 'fi', 'fr', 'hi', 'id', 'it', 'ja', 'nb', 'nl', 'pl', 'pt', 'ru', 'sv', 'tr', 'uk', 'vi', 'zh']) {
  useGrammarSenses(language, '');
}

vi.mock('../src/vocab/db', () => ({
  getDefinitionFrom: vi.fn(async () => null),
  putDefinition: vi.fn(async () => {}),
  deleteDefinitionsFrom: vi.fn(async () => {}),
}));

const fetchMock = vi.fn<typeof fetch>();

const german = (partOfSpeech: string, ...definitions: string[]) => ({ de: [{ partOfSpeech, language: 'German', definitions: definitions.map((definition) => ({ definition })) }] });
const formOf = (lemma: string, text: string) =>
  `<span class="form-of-definition">${text} <span class="form-of-definition-link"><i><a href="/wiki/${lemma}" title="${lemma}">${lemma}</a></i></span></span>`;

/** The definition endpoint as it answered on 8 Dec 2026, shortened. */
const PAGES: Record<string, unknown> = {
  Mutter: german('Noun', 'mother'),
  mutter: { en: [{ partOfSpeech: 'Noun', language: 'English', definitions: [{ definition: 'a murmur' }] }] },
  Haar: german('Noun', 'hair'),
  haar: german('Verb', formOf('haaren', 'singular imperative of')),
  haaren: german('Verb', 'to moult'),
  Bis: german('Noun', 'B-sharp'),
  bis: german('Preposition', 'until'),
  Feuer: german('Noun', 'fire'),
  Claire: { fr: [{ partOfSpeech: 'Proper noun', language: 'French', definitions: [{ definition: 'a female given name' }] }] },
  claire: { fr: [{ partOfSpeech: 'Adjective', language: 'French', definitions: [{ definition: 'clear' }] }] },
  Mamma: { it: [{ partOfSpeech: 'Proper noun', language: 'Italian', definitions: [{ definition: 'Mum' }] }] },
  mamma: { nb: [{ partOfSpeech: 'Noun', language: 'Norwegian Bokmål', definitions: [{ definition: 'mum' }] }] },
  feuer: german('Verb', formOf('feuern', 'inflection of')),
  feuern: german('Verb', 'to fire'),
  Court: { en: [{ partOfSpeech: 'Proper noun', language: 'English', definitions: [{ definition: 'A surname.' }] }] },
  court: { en: [{ partOfSpeech: 'Noun', language: 'English', definitions: [{ definition: 'a tribunal' }] }] },
  China: { en: [{ partOfSpeech: 'Proper noun', language: 'English', definitions: [{ definition: 'a country in Asia' }] }] },
  china: { en: [{ partOfSpeech: 'Noun', language: 'English', definitions: [{ definition: 'fine dishes' }] }] },
  'Hà Nội': { vi: [{ partOfSpeech: 'Proper noun', language: 'Vietnamese', definitions: [{ definition: 'Hanoi' }] }] },
  USA: { sv: [{ partOfSpeech: 'Proper noun', language: 'Swedish', definitions: [{ definition: 'United States' }] }] },
  'Valko-Venäjä': { fi: [{ partOfSpeech: 'Proper noun', language: 'Finnish', definitions: [{ definition: 'Belarus' }] }] },
  SE: { es: [{ partOfSpeech: 'Noun', language: 'Spanish', definitions: [{ definition: 'south-east' }] }] },
  se: { es: [{ partOfSpeech: 'Pronoun', language: 'Spanish', definitions: [{ definition: 'himself' }] }] },
  May: { en: [{ partOfSpeech: 'Proper noun', language: 'English', definitions: [{ definition: 'the fifth month' }] }] },
  may: { en: [{ partOfSpeech: 'Verb', language: 'English', definitions: [{ definition: 'to be able to' }] }] },
};

function routeFetch(): void {
  fetchMock.mockReset().mockImplementation(async (input) => {
    const url = new URL(String(input));
    const page = decodeURIComponent(url.pathname.split('/definition/')[1] ?? '');
    if (PAGES[page]) return new Response(JSON.stringify(PAGES[page]));
    if (url.searchParams.get('prop') === 'sections') return new Response(JSON.stringify({ error: { code: 'missingtitle' } }));
    return new Response(JSON.stringify({ title: 'Not found' }), { status: 404 });
  });
}

const askedFor = () => fetchMock.mock.calls.map(([input]) => decodeURIComponent(String(input)).split('/definition/')[1]);
/** The meanings of the entry found: its own, then its dictionary form's. */
const meanings = (result: Awaited<ReturnType<typeof lookupWord>>) =>
  result.ok ? [...result.entry.definitions, ...(result.entry.lemmaDefinitions ?? [])].filter((d) => !d.formOf).map((d) => d.text) : [];

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
  routeFetch();
  forgetMisses();
  forgetCompounds();
  forgetRemembered();
});

describe('printedAsNoun', () => {
  it('takes a German word for a noun only by a capital that does not only open a sentence', () => {
    expect(printedAsNoun('de', 'Hand', false)).toBe(true);
    expect(printedAsNoun('de', 'du', false)).toBe(false);
    expect(printedAsNoun('de', 'Du', true)).toBe(false);
  });
  it('says nothing about languages whose nouns have no capital', () => {
    expect(printedAsNoun('es', 'casa', true)).toBe(true);
  });
});

describe('which entries a German word printed with a capital may be', () => {
  it('is the noun inside a sentence, both words at its start, and the word itself in lower case or in other languages', () => {
    expect(lookupCasing('de', 'mutter', 'Mutter', false)).toEqual({ casing: 'capital', capital: 'Mutter' });
    expect(lookupCasing('de', 'bis', 'Bis', true)).toEqual({ casing: 'either', capital: 'Bis' });
    expect(lookupCasing('de', 'äpfel', 'Äpfel', undefined)?.casing).toBe('either');
    expect(lookupCasing('de', 'lese', 'lese', false)).toBeNull();
    // Without its print, as Practice and the word list ask, a German word may be a noun.
    expect(lookupCasing('de', 'mutter', undefined, undefined)).toEqual({ casing: 'either', capital: 'Mutter' });
  });

  it('in other languages asks for a word printed with a capital inside a sentence capitalised first, as a name', () => {
    expect(lookupCasing('fr', 'claire', 'Claire', false)).toEqual({ casing: 'capital', capital: 'Claire' });
    expect(lookupCasing('ru', 'том', 'Том', false)).toEqual({ casing: 'capital', capital: 'Том' });
    expect(lookupCasing('tr', 'istanbul', 'İstanbul', false)?.capital).toBe('İstanbul');
    expect(lookupCasing('fr', 'claire', 'Claire', true)).toBeNull();
    expect(lookupCasing('fr', 'claire', 'Claire', undefined)).toBeNull();
    expect(lookupCasing('fr', 'claire', 'claire', false)).toBeNull();
    expect(lookupCasing('fr', 'claire', undefined, undefined)).toBeNull();
  });

  it('starts a sentence after its end, a colon, an opening quotation mark or nothing', () => {
    for (const before of ['', 'Er schlief. ', 'Sie rief: ', 'Er sagte: „', '(']) expect(opensSentence(before), before).toBe(true);
    for (const before of ['Ich lese ', 'Drei Büffel und vier ', 'Er sagte, ']) expect(opensSentence(before), before).toBe(false);
  });

  it("starts a sentence after Spanish's opening question and exclamation marks (walk of 21 Dec 2026)", () => {
    for (const before of ['¿', 'Y entonces dijo: ¿', '—¡', 'Lo vio. ¡']) expect(opensSentence(before), before).toBe(true);
    for (const [text, at] of [['¿Quién es?', 1], ['dijo ¡Basta!', 6]] as const) expect(opensSentenceAt(text, at), text).toBe(true);
    expect(lookupCasing('es', 'quién', 'Quién', opensSentence('¿'))).toBeNull();
  });
});

describe('looking up a German word printed with a capital', () => {
  it('asks for the noun first inside a sentence, so it is found in one request', async () => {
    const result = await lookupWord('de', 'mutter', { printed: 'Mutter', opening: false });
    expect(meanings(result)).toEqual(['mother']);
    expect(askedFor()).toEqual(['Mutter']);
  });

  it('finds a name inside a sentence under its capital, and the word in lower case when the capital has no entry in the language', async () => {
    expect(meanings(await lookupWord('fr', 'claire', { printed: 'Claire', opening: false }))).toEqual(['Claire (a first name)', 'a female given name']);
    expect(meanings(await lookupWord('fr', 'claire', { printed: 'Claire', opening: true }))).toEqual(['clear']);
    expect(meanings(await lookupWord('nb', 'mamma', { printed: 'Mamma', opening: false }))).toEqual(['mum']);
  });

  it('asks for the lower-case word alone when it is printed in lower case', async () => {
    await lookupWord('de', 'mutter', { printed: 'mutter' });
    expect(askedFor()[0]).toBe('mutter');
  });

  it('gives the noun first where the print is not known and the lower-case word is only a form: Practice asks for Haar "hair"', async () => {
    expect(meanings(await lookupWord('de', 'haar'))).toEqual(['hair', 'to moult']);
  });

  it('keeps the noun and the lower-case word apart: haar in lower case never answers for Haar inside a sentence', async () => {
    expect(meanings(await lookupWord('de', 'haar', { printed: 'haar' }))).toEqual(['to moult']);
    expect(meanings(await lookupWord('de', 'haar', { printed: 'Haar', opening: false }))).toEqual(['hair']);
  });

  it('at the start of a sentence takes both, the lower-case word first when it has meanings of its own (Bis es wieder …)', async () => {
    const result = await lookupWord('de', 'bis', { printed: 'Bis', opening: true });
    expect(meanings(result)).toEqual(['until', 'B-sharp']);
    expect(askedFor().sort()).toEqual(['Bis', 'bis']);
  });

  it('at the start of a sentence puts the noun first when the lower-case word is only a form of a verb (Feuer brennt)', async () => {
    const result = await lookupWord('de', 'feuer', { printed: 'Feuer', opening: true });
    expect(result.ok && result.entry.word).toBe('Feuer');
    expect(meanings(result)).toEqual(['fire', 'to fire']);
  });
});

describe('two casings put together', () => {
  const entry = (word: string, ...definitions: DictionaryEntry['definitions']): DictionaryEntry => ({ word, phonetic: '', definitions });
  it('keeps one when the other is missing, and never repeats a definition', () => {
    const lower = entry('bitte', { partOfSpeech: 'Adverb', text: 'please' });
    const capital = entry('Bitte', { partOfSpeech: 'Noun', text: 'request' }, { partOfSpeech: 'Adverb', text: 'please' });
    expect(bothCasings(lower, null)).toBe(lower);
    expect(bothCasings(lower, capital)?.definitions.map((d) => d.text)).toEqual(['please', 'request']);
  });
});

describe('an English word printed with a capital inside a sentence', () => {
  const entry = (word: string, ...definitions: DictionaryEntry['definitions']): DictionaryEntry => ({ word, phonetic: '', definitions });
  const name = (text: string) => ({ partOfSpeech: 'Proper noun', text });
  const texts = (e: DictionaryEntry | null) => e?.definitions.map((d) => d.text);
  const court = entry('court', { partOfSpeech: 'Noun', text: 'A tribunal that hears legal cases.' });

  it('asks for both pages inside a sentence, and only the lower-case one at its start', () => {
    expect(lookupCasing('en', 'court', 'Court', false)).toEqual({ casing: 'either', capital: 'Court' });
    expect(lookupCasing('en', 'court', 'Court', true)).toBeNull();
  });

  it('looks up both inside a sentence: the ordinary word before a page of names, a month before the verb', async () => {
    expect(meanings(await lookupWord('en', 'court', { printed: 'Court', opening: false }))).toEqual(['a tribunal', 'A surname.']);
    expect(meanings(await lookupWord('en', 'may', { printed: 'May', opening: false }))).toEqual(['the fifth month']);
    expect(meanings(await lookupWord('en', 'may', { printed: 'May', opening: true }))).toEqual(['to be able to']);
  });

  it('looks a possessive up without its ’s, with the capital it is printed with', async () => {
    expect(meanings(await lookupWord('en', 'china’s', { printed: 'China’s', opening: false }))).toEqual(['a country in Asia']);
    expect(meanings(await lookupWord('en', 'china’s', { printed: 'china’s', opening: false }))).toEqual(['fine dishes']);
  });

  it('keeps the lower-case answer apart, so a capitalised word is not taken for an ordinary word of the book (Pat McGrath)', async () => {
    await lookupWord('en', 'court', { printed: 'Court', opening: false });
    expect(peekDefinition('en', 'court')).toBeNull();
  });

  it('puts the ordinary word first when the capitalised page gives only names (the Supreme Court)', () => {
    const capital = entry('Court', name('A surname from Middle English.'), name('A municipality in Bern canton, Switzerland.'));
    expect(texts(ordinaryOrName('en', court, capital))).toEqual(['A tribunal that hears legal cases.', 'A surname from Middle English.', 'A municipality in Bern canton, Switzerland.']);
    expect(ordinaryOrName('en', court, capital)?.word).toBe('court');
  });

  it('keeps the capitalised page alone when it says more than names, or starts with a given name', () => {
    const may = entry('May', name('The fifth month of the Gregorian calendar.'), name('A female given name.'));
    const bill = entry('Bill', name('A diminutive of the male given name William.'), name('A surname.'));
    expect(ordinaryOrName('en', entry('may', { partOfSpeech: 'Verb', text: 'To be able to.' }), may)).toBe(may);
    expect(ordinaryOrName('en', entry('bill', { partOfSpeech: 'Noun', text: 'A beak.' }), bill)).toBe(bill);
  });

  it('explains an Italian church before the surname Chiesa, but a city before the verb spelled like it (Damasco)', () => {
    const church = entry('chiesa', { partOfSpeech: 'Noun', text: 'church' });
    expect(ordinaryOrName('it', church, entry('Chiesa', name('a surname')))?.word).toBe('chiesa');
    expect(ordinaryOrName('it', church, entry('Chiesa', name('a surname transferred from the given name')))?.word).toBe('chiesa');
    const damascus = entry('Damasco', name('Damascus (the capital city of Syria)'));
    expect(ordinaryOrName('it', entry('damasco', { partOfSpeech: 'Verb', text: 'to damask' }), damascus)).toBe(damascus);
  });

  it('puts an everyday word first whatever its capitalised page says, also a form of one (the Navy, Save the Children)', () => {
    const navy = entry('Navy', name('A female given name.'));
    expect(ordinaryOrName('en', entry('navy', { partOfSpeech: 'Noun', text: 'A country\'s ships of war.' }), navy)?.word).toBe('navy');
    const children = { ...entry('children', { partOfSpeech: 'Noun', text: 'plural of child', formOf: true }), lemma: 'child', lemmaDefinitions: [{ partOfSpeech: 'Noun', text: 'A young person.' }] };
    expect(ordinaryOrName('en', children, entry('Children', name('A surname.')))).toMatchObject({ word: 'children', lemma: 'child' });
  });

  it('takes an English name for the name at the start of a sentence too, where its lower-case word is rare (john "a toilet")', () => {
    expect(lookupCasing('en', 'john', 'John', true)).toEqual({ casing: 'capital', capital: 'John' });
    expect(lookupCasing('en', 'john', 'john', true)).toBeNull();
    expect(lookupCasing('en', 'rose', 'Rose', true)).toBeNull();
  });

  it('keeps the capitalised page when the lower-case word is only a form of another, and either page when the other is missing', () => {
    const goode = entry('Goode', name('A surname.'));
    expect(ordinaryOrName('en', entry('goode', { partOfSpeech: 'Adjective', text: 'Obsolete spelling of good.', formOf: true }), goode)).toBe(goode);
    expect(ordinaryOrName('en', court, null)).toBe(court);
    expect(ordinaryOrName('en', null, goode)).toBe(goode);
  });
});


describe('a word with more than one capital', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
    routeFetch();
    forgetMisses();
    forgetRemembered();
    forgetCompounds();
  });
  const said = async (language: string, word: string, printed: string, before: string) => {
    const result = await lookupWord(language, word, { printed, opening: opensSentence(before), before });
    return result.ok ? result.entry.definitions[0]!.text : result.reason;
  };

  it('is looked up as printed: Hà Nội, not Hà nội', async () => {
    expect(await said('vi', 'hà nội', 'Hà Nội', 'Tôi sống ở ')).toBe('Hanoi');
    expect(askedFor()[0]).toBe('Hà Nội');
  });

  it('is found at the start of a sentence too', async () => {
    expect(await said('vi', 'hà nội', 'Hà Nội', '')).toBe('Hanoi');
    expect(await said('sv', 'usa', 'USA', '')).toBe('United States');
  });

  it('keeps its capitals in its other forms', async () => {
    expect(await said('fi', 'valko-venäjän', 'Valko-Venäjän', 'Hän asuu ')).toBe('Belarus');
  });

  it('is a short form after words in lower case, and any word in a heading in capitals', async () => {
    expect(await said('es', 'se', 'SE', 'Viento del ')).toBe('south-east');
    forgetRemembered();
    expect(await said('es', 'se', 'SE', 'AQUÍ ')).toBe('himself');
  });

  it('is found from the Vocabulary list, which does not know how it was printed', async () => {
    const saved = async (language: string, word: string) => {
      const result = await lookupWord(language, word);
      return result.ok ? result.entry.definitions[0]!.text : result.reason;
    };
    expect(await saved('vi', 'hà nội')).toBe('Hanoi');
    expect(await saved('sv', 'usa')).toBe('United States');
    expect(await saved('es', 'se')).toBe('himself');
  });

  it('is asked for as before when the printed word is not the saved one with capitals', () => {
    expect(lookupCasing('vi', 'nội', 'Hà Nội', false)).toEqual({ casing: 'capital', capital: 'Nội' });
    expect(lookupCasing('fr', 'claire', 'Claire', false)).toEqual({ casing: 'capital', capital: 'Claire' });
  });
});
