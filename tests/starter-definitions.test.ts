/** The starter books' own definitions (src/dictionary/starter-definitions.ts): up to date, and enough without a connection. */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import languageFiles from '../src/app/language-files.json';
import { STARTER_BOOKS } from '../src/app/starter-books';
import { forgetRemembered } from '../src/dictionary/definition-memory';
import { lookupWord } from '../src/dictionary/lookup';
import { isInStarterBook, setStarterPages } from '../src/dictionary/starter-definitions';
import { forgetMisses } from '../src/dictionary/wiktionary-lookup';

vi.mock('../src/vocab/db', () => ({
  getDefinition: vi.fn(async () => null),
  putDefinition: vi.fn(async () => {}),
  deleteDefinitionsFrom: vi.fn(async () => {}),
}));

const definitions = (language: string) => gunzipSync(readFileSync(`public/starters/definitions-${language}.txt.gz`)).toString('utf8');
const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockReset().mockRejectedValue(new TypeError('no connection'));
  forgetMisses();
  forgetRemembered();
});

describe('the file of a starter book', () => {
  it.each(STARTER_BOOKS.map(({ language }) => language))('is made from the book and the dictionary as they are now (%s): run tools/starters/build-definitions.mjs', (language) => {
    const book = createHash('sha256').update(readFileSync(`public/starters/${language}.epub`)).digest('hex').slice(0, 12);
    const builds: Record<string, string> = languageFiles.dictionaryBuilds;
    expect(definitions(language).split('\n')[0]).toContain(`# book ${book} dictionary ${builds[language]} `);
  });
});

describe('a word of the open starter book', () => {
  afterEach(() => {
    setStarterPages('uk', null);
    setStarterPages('nl', null);
  });

  it.each([
    ['дівчинка', 'girl'],
    ['сонце', 'sun'],
    ['жила', 'to live'],
  ])('is defined without asking anybody (%s: %s)', async (word, meaning) => {
    setStarterPages('uk', definitions('uk'));
    const result = await lookupWord('uk', word);
    const texts = result.ok ? [...result.entry.definitions, ...(result.entry.lemmaDefinitions ?? [])].map((d) => d.text) : [];
    expect(texts.join('; ')).toContain(meaning);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('is known at once to have no definition, as a name in the story', async () => {
    setStarterPages('nl', definitions('nl'));
    expect(await lookupWord('nl', 'Bwire')).toEqual({ ok: false, reason: 'not-found' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('is known to have no page with a capital where the book has it without one', async () => {
    setStarterPages('uk', definitions('uk'));
    await lookupWord('uk', 'Рахуємо', { printed: 'Рахуємо', opening: false });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('is asked for as before when the book does not have it', async () => {
    setStarterPages('uk', '# book x dictionary y format 1\n');
    await lookupWord('uk', 'сонце');
    expect(fetchMock).toHaveBeenCalled();
  });
});

describe('whether a word is in the open starter book', () => {
  afterEach(() => setStarterPages('en', null));

  it('is so for a word it has a page for, and for one the dictionary is known to lack', async () => {
    setStarterPages('en', '# format 1\nare\tVerb\tpresent of be\nzzz\t\n');
    expect(await Promise.all(['are', 'zzz', 'elsewhere'].map((word) => isInStarterBook('en', word)))).toEqual([true, true, false]);
  });

  it('is never so while no starter book is open', async () => {
    expect(await isInStarterBook('en', 'are')).toBe(false);
  });
});
