import { beforeEach, describe, expect, it, vi } from 'vitest';
import { lookupWord } from '../src/dictionary/lookup';
import { forgetMisses } from '../src/dictionary/wiktionary-lookup';
import { forgetRemembered } from '../src/dictionary/definition-memory';
import { useGrammarSenses } from '../src/dictionary/grammar-senses';

vi.mock('../src/vocab/db', () => ({
  getDefinition: vi.fn(async () => null),
  putDefinition: vi.fn(async () => {}),
  deleteDefinitionsFrom: vi.fn(async () => {}),
}));

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockReset().mockImplementation(async (input) => {
    const url = new URL(String(input));
    if (url.searchParams.get('prop') === 'sections') return new Response(JSON.stringify({ error: { code: 'missingtitle' } }));
    return new Response(JSON.stringify({ title: 'Not found' }), { status: 404 });
  });
  forgetMisses();
  forgetRemembered();
});

describe('a grammar word the dictionary has no page for', () => {
  it('shows the app own definition (Turkish "mu" makes a question), not "No definition found"', async () => {
    useGrammarSenses('tr', 'mu\tParticle\t(makes a question)\n');
    const result = await lookupWord('tr', 'mu');
    expect(result.ok && result.entry.definitions.map((d) => d.text)).toEqual(['(makes a question)']);
  });

  it('shows a verb form\'s own definition when the word was found in no way, not its parts (Ukrainian "жила-була" was "sinew + was")', async () => {
    useGrammarSenses('uk', 'сталося-не-сталося\tVerb\twhether it happened or not\n');
    const result = await lookupWord('uk', 'сталося-не-сталося');
    expect(result.ok && result.entry.definitions.map((d) => d.text)).toEqual(['whether it happened or not']);
  });

  it('leaves any other word not found', async () => {
    useGrammarSenses('tr', 'mu\tParticle\t(makes a question)\n');
    const result = await lookupWord('tr', 'heybetli');
    expect(result.ok).toBe(false);
  });
});
