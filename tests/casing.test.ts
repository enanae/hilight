import { beforeEach, describe, expect, it, vi } from 'vitest';
import { bothCasings, lookupCasing, opensSentence } from '../src/dictionary/casing';
import { forgetCompounds, lookupWord } from '../src/dictionary/lookup';
import { forgetMisses } from '../src/dictionary/wiktionary-lookup';
import { forgetRemembered } from '../src/dictionary/definition-memory';
import { useGrammarSenses } from '../src/dictionary/grammar-senses';
import type { DictionaryEntry } from '../src/types';

// These tests read the dictionary's own answers, so HiLight's definitions of common grammar words (grammar-senses.ts) stay out.
for (const language of ['ar', 'da', 'de', 'en', 'es', 'fi', 'fr', 'hi', 'it', 'ja', 'nb', 'nl', 'pl', 'pt', 'ru', 'sv', 'tr', 'vi', 'zh']) {
  useGrammarSenses(language, '');
}

vi.mock('../src/vocab/db', () => ({
  getDefinition: vi.fn(async () => null),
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

describe('which entries a German word printed with a capital may be', () => {
  it('is the noun inside a sentence, both words at its start, and the word itself in lower case or in other languages', () => {
    expect(lookupCasing('de', 'mutter', 'Mutter', false)).toEqual({ casing: 'capital', capital: 'Mutter' });
    expect(lookupCasing('de', 'bis', 'Bis', true)).toEqual({ casing: 'either', capital: 'Bis' });
    expect(lookupCasing('de', 'äpfel', 'Äpfel', undefined)?.casing).toBe('either');
    expect(lookupCasing('de', 'lese', 'lese', false)).toBeNull();
    expect(lookupCasing('de', 'mutter', undefined, false)).toBeNull();
  });

  it('in other languages asks for a word printed with a capital inside a sentence capitalised first, as a name', () => {
    expect(lookupCasing('fr', 'claire', 'Claire', false)).toEqual({ casing: 'capital', capital: 'Claire' });
    expect(lookupCasing('ru', 'том', 'Том', false)).toEqual({ casing: 'capital', capital: 'Том' });
    expect(lookupCasing('tr', 'istanbul', 'İstanbul', false)?.capital).toBe('İstanbul');
    expect(lookupCasing('fr', 'claire', 'Claire', true)).toBeNull();
    expect(lookupCasing('fr', 'claire', 'Claire', undefined)).toBeNull();
    expect(lookupCasing('fr', 'claire', 'claire', false)).toBeNull();
    expect(lookupCasing('de', 'mutter', undefined, false)).toBeNull();
  });

  it('starts a sentence after its end, a colon, an opening quotation mark or nothing', () => {
    for (const before of ['', 'Er schlief. ', 'Sie rief: ', 'Er sagte: „', '(']) expect(opensSentence(before), before).toBe(true);
    for (const before of ['Ich lese ', 'Drei Büffel und vier ', 'Er sagte, ']) expect(opensSentence(before), before).toBe(false);
  });
});

describe('looking up a German word printed with a capital', () => {
  it('asks for the noun first inside a sentence, so it is found in one request', async () => {
    const result = await lookupWord('de', 'mutter', { printed: 'Mutter', opening: false });
    expect(meanings(result)).toEqual(['mother']);
    expect(askedFor()).toEqual(['Mutter']);
  });

  it('finds a name inside a sentence under its capital, and the word in lower case when the capital has no entry in the language', async () => {
    expect(meanings(await lookupWord('fr', 'claire', { printed: 'Claire', opening: false }))).toEqual(['a female given name']);
    expect(meanings(await lookupWord('fr', 'claire', { printed: 'Claire', opening: true }))).toEqual(['clear']);
    expect(meanings(await lookupWord('nb', 'mamma', { printed: 'Mamma', opening: false }))).toEqual(['mum']);
  });

  it('asks for the lower-case word first when the print gives no capital', async () => {
    await lookupWord('de', 'mutter');
    expect(askedFor()[0]).toBe('mutter');
  });

  it('keeps the noun and the lower-case word apart: a lookup without the print never answers for Haar inside a sentence', async () => {
    expect(meanings(await lookupWord('de', 'haar'))).toEqual(['to moult']);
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
