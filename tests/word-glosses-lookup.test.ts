// @vitest-environment node
/**
 * A Norwegian word English Wiktionary has no entry for (nødt, dit) is found in the app's own definitions
 * (word-glosses.ts): when Wiktionary answers it has no page, and when it cannot be reached at all.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetCompounds, lookupWord } from '../src/dictionary/lookup';
import { forgetMisses } from '../src/dictionary/wiktionary-lookup';
import { forgetRemembered } from '../src/dictionary/definition-memory';

vi.mock('../src/vocab/db', () => ({
  getDefinitionFrom: vi.fn(async () => null),
  putDefinition: vi.fn(async () => {}),
  deleteDefinitionsFrom: vi.fn(async () => {}),
}));

const fetchMock = vi.fn<typeof fetch>();
let offline = false;

beforeEach(() => {
  offline = false;
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockReset().mockImplementation(async (input) => {
    if (offline) throw new TypeError('Failed to fetch');
    const url = new URL(String(input));
    if (url.searchParams.get('prop') === 'sections') return new Response(JSON.stringify({ error: { code: 'missingtitle' } }));
    if (url.searchParams.get('list') === 'search') return new Response(JSON.stringify({ query: { search: [] } }));
    return new Response(JSON.stringify({ title: 'Not found' }), { status: 404 });
  });
  forgetMisses();
  forgetCompounds();
  forgetRemembered();
});

describe('a Norwegian word Wiktionary has no entry for', () => {
  it('has the app\'s own English definition', async () => {
    const result = await lookupWord('nb', 'nødt');
    expect(result.ok && result.entry.definitions[0]?.partOfSpeech).toBe('Adjective');
    expect(result.ok && result.entry.definitions[0]?.text).toMatch(/oblig|forced/u);
  });

  it('has it offline too', async () => {
    offline = true;
    const result = await lookupWord('nb', 'dit');
    expect(result.ok && result.entry.definitions[0]?.text).toMatch(/there/u);
  });

  it('is still not found when the app has no definition either', async () => {
    const result = await lookupWord('nb', 'qzxv');
    expect(result.ok).toBe(false);
  });
});
