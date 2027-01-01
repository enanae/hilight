import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { lookupWord } from '../src/dictionary/lookup';
import { forgetMisses } from '../src/dictionary/wiktionary-lookup';
import { forgetRemembered } from '../src/dictionary/definition-memory';
import { useGrammarSenses } from '../src/dictionary/grammar-senses';
import { setFormTable } from '../src/forms/registry';
import { parseFormTable } from '../src/forms/table';
import { entryForm } from '../src/phrases/forms';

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

  describe('whose definition is of a verb form', () => {
    afterEach(() => setFormTable('es', null));

    it('is left out while no table of forms says which verb it is (Spanish "tenía" would be saved as a word of its own)', async () => {
      useGrammarSenses('es', 'tenía\tVerb\thad\n');
      expect((await lookupWord('es', 'tenía')).ok).toBe(false);
    });

    it('follows the verb that the table gives it: tener', async () => {
      useGrammarSenses('es', 'tenía\tVerb\thad\n');
      setFormTable('es', parseFormTable('#hilight-forms 1 lemma-edits\ntener 3ía\n'));
      const result = await lookupWord('es', 'tenía');
      expect(result.ok && result.entry).toMatchObject({ word: 'tenía', lemma: 'tener', definitions: [{ text: 'had', of: 'tener' }] });
      expect(result.ok && entryForm('es', 'tenía', result.entry)).toBe('tener');
    });

    it('is a word of its own when the table in use does not know it ("sucedió-o-no", whether it happened or not)', async () => {
      useGrammarSenses('es', 'sucedió-o-no\tVerb\twhether it happened or not\n');
      setFormTable('es', parseFormTable('#hilight-forms 1 lemma-edits\ntener 3ía\n'));
      const result = await lookupWord('es', 'sucedió-o-no');
      expect(result.ok && result.entry.definitions.map((d) => d.text)).toEqual(['whether it happened or not']);
      expect(result.ok && result.entry.lemma).toBeUndefined();
    });
  });

  it('leaves any other word not found', async () => {
    useGrammarSenses('tr', 'mu\tParticle\t(makes a question)\n');
    const result = await lookupWord('tr', 'heybetli');
    expect(result.ok).toBe(false);
  });
});
