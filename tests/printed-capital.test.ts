import { beforeEach, describe, expect, it, vi } from 'vitest';
import { printedCapitalForm } from '../src/dictionary/fallback-forms';
import { forgetCompounds, lookupWord } from '../src/dictionary/lookup';
import { forgetMisses } from '../src/dictionary/wiktionary-lookup';
import { forgetRemembered } from '../src/dictionary/definition-memory';

vi.mock('../src/vocab/db', () => ({
  getDefinition: vi.fn(async () => null),
  putDefinition: vi.fn(async () => {}),
  deleteDefinitionsFrom: vi.fn(async () => {}),
}));

const fetchMock = vi.fn<typeof fetch>();

/** The definition endpoint as it answers today: Mutter has a German entry, mutter only an English one. */
function routeFetch(): void {
  fetchMock.mockReset().mockImplementation(async (input) => {
    const url = new URL(String(input));
    const page = decodeURIComponent(url.pathname.split('/definition/')[1] ?? '');
    if (page === 'Mutter') {
      return new Response(JSON.stringify({ de: [{ partOfSpeech: 'Noun', language: 'German', definitions: [{ definition: 'mother' }] }] }));
    }
    if (page === 'mutter') {
      return new Response(JSON.stringify({ en: [{ partOfSpeech: 'Noun', language: 'English', definitions: [{ definition: 'a murmur' }] }] }));
    }
    if (url.searchParams.get('prop') === 'sections') {
      return new Response(JSON.stringify({ error: { code: 'missingtitle' } }));
    }
    return new Response(JSON.stringify({ title: 'Not found' }), { status: 404 });
  });
}

const askedFor = () => fetchMock.mock.calls.map(([input]) => decodeURIComponent(String(input)));

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
  routeFetch();
  forgetMisses();
  forgetCompounds();
  forgetRemembered();
});

describe('the printed capital form', () => {
  it('is the capitalised German word when the page printed a capital the word lost', () => {
    expect(printedCapitalForm('de', 'mutter', 'Mutter')).toBe('Mutter');
    expect(printedCapitalForm('de', 'äpfel', 'Äpfel')).toBe('Äpfel');
  });

  it('is null without a printed capital, in other languages, and when nothing is printed', () => {
    expect(printedCapitalForm('de', 'lese', 'lese')).toBeNull();
    expect(printedCapitalForm('nb', 'mamma', 'Mamma')).toBeNull();
    expect(printedCapitalForm('de', 'mutter', undefined)).toBeNull();
  });
});

describe('looking up a German word printed with a capital', () => {
  it('asks for the capitalised page first, so the noun is found in one request', async () => {
    const result = await lookupWord('de', 'mutter', { printed: 'Mutter' });
    expect(result.ok && result.entry.definitions[0]?.text).toBe('mother');
    expect(askedFor()).toEqual(['https://en.wiktionary.org/api/rest_v1/page/definition/Mutter']);
  });

  it('still finds the capitalised page last when the print gives no capital', async () => {
    const result = await lookupWord('de', 'mutter');
    expect(result.ok && result.entry.definitions[0]?.text).toBe('mother');
    expect(askedFor()[0]).toBe('https://en.wiktionary.org/api/rest_v1/page/definition/mutter');
  });
});
