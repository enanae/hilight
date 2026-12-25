/**
 * A word printed with a typographic apostrophe (zebra’s, ’s, aujourd’hui) is looked up with a straight one first:
 * Wiktionary's page names have ', and it has no page for most words as books print them.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetCompounds } from '../src/dictionary/compound-parts';
import { lookupWord } from '../src/dictionary/lookup';
import { forgetMisses } from '../src/dictionary/wiktionary-lookup';
import { forgetRemembered } from '../src/dictionary/definition-memory';

vi.mock('../src/vocab/db', () => ({
  getDefinitionFrom: vi.fn(async () => null),
  putDefinition: vi.fn(async () => {}),
  deleteDefinitionsFrom: vi.fn(async () => {}),
}));

const fetchMock = vi.fn<typeof fetch>();

const PAGES: Record<string, unknown> = {
  "zebra's": { nl: [{ partOfSpeech: 'Noun', language: 'Dutch', definitions: [{ definition: 'plural of zebra' }] }] },
  "aujourd'hui": { fr: [{ partOfSpeech: 'Adverb', language: 'French', definitions: [{ definition: 'today' }] }] },
  'vind’': { nl: [{ partOfSpeech: 'Verb', language: 'Dutch', definitions: [{ definition: 'printed so on its page' }] }] },
};

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockReset().mockImplementation(async (input) => {
    const url = new URL(String(input));
    const page = decodeURIComponent(url.pathname.split('/definition/')[1] ?? '');
    if (page in PAGES) return new Response(JSON.stringify(PAGES[page]));
    if (url.searchParams.get('prop') === 'sections') return new Response(JSON.stringify({ error: { code: 'missingtitle' } }));
    return new Response(JSON.stringify({ title: 'Not found' }), { status: 404 });
  });
  forgetMisses();
  forgetCompounds();
  forgetRemembered();
});

const asked = () => fetchMock.mock.calls.map(([input]) => decodeURIComponent(String(input)).split('/definition/')[1]).filter(Boolean);

describe('a word printed with a typographic apostrophe', () => {
  it('is looked up with a straight apostrophe first, in one request', async () => {
    const result = await lookupWord('nl', 'zebra’s');
    expect(result.ok && result.entry.definitions[0]?.text).toBe('plural of zebra');
    expect(asked()).toEqual(["zebra's"]);
  });

  it('finds French aujourd’hui', async () => {
    const result = await lookupWord('fr', 'aujourd’hui');
    expect(result.ok && result.entry.definitions[0]?.text).toBe('today');
  });

  it('is still looked up as printed when the straight form has no page', async () => {
    const result = await lookupWord('nl', 'vind’');
    expect(result.ok && result.entry.definitions[0]?.text).toBe('printed so on its page');
    expect(asked().slice(0, 2)).toEqual(["vind'", 'vind’']);
  });

  it('costs no extra request for a word without one', async () => {
    await lookupWord('nl', 'zebra');
    expect(asked()[0]).toBe('zebra');
    expect(asked()).not.toContain("zebra'");
  });
});
