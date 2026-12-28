/**
 * A Norwegian word English Wiktionary has no entry for (nødt, dit) is found in the app's own definitions
 * (word-glosses.ts): when Wiktionary answers it has no page, and when it cannot be reached at all.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetCompounds } from '../src/dictionary/compound-parts';
import { lookupWord } from '../src/dictionary/lookup';
import { setFormTable } from '../src/forms/registry';
import { parseFormTable } from '../src/forms/table';
import { forgetMisses } from '../src/dictionary/wiktionary-lookup';
import { forgetRemembered } from '../src/dictionary/definition-memory';

vi.mock('../src/vocab/db', () => ({
  getDefinitionFrom: vi.fn(async () => null),
  putDefinition: vi.fn(async () => {}),
  deleteDefinitionsFrom: vi.fn(async () => {}),
}));

const fetchMock = vi.fn<typeof fetch>();
let offline = false;
/** Words Wiktionary has a page for, with a definition. */
let pages: Record<string, string> = {};

beforeEach(() => {
  offline = false;
  pages = {};
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockReset().mockImplementation(async (input) => {
    if (offline) throw new TypeError('Failed to fetch');
    const url = new URL(String(input));
    const definition = pages[url.pathname.split('/').pop()!];
    if (definition) {
      const senses = { partOfSpeech: 'Noun', definitions: [{ definition }] };
      return new Response(JSON.stringify({ nb: [{ ...senses, language: 'Norwegian Bokmål' }], hi: [{ ...senses, language: 'Hindi' }] }));
    }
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

  it('is not taken for a form of a shorter word: prestere and presterer are to achieve, not prest "priest"', async () => {
    setFormTable('nb', parseFormTable(['#hilight-forms 1 lemma-edits', 'prest 5en 5er|1', 'prestere 7|0 8r'].join('\n') + '\n'));
    pages = { prest: 'a priest', prester: 'plural of prest' };
    for (const word of ['prestere', 'presterer']) {
      const result = await lookupWord('nb', word);
      expect(result.ok && result.entry.word).toBe('prestere');
      expect(result.ok && result.entry.definitions[0]?.text).toMatch(/achieve/u);
    }
    setFormTable('nb', null);
  });

  it('is still not found when the app has no definition either', async () => {
    const result = await lookupWord('nb', 'qzxv');
    expect(result.ok).toBe(false);
  });
});

describe('a Hindi word in the spelling its dictionary does not have (25 Dec 2026)', () => {
  it('is looked up in the other one: मन्दिर is मंदिर, लगाई is लगायी', async () => {
    pages = { [encodeURIComponent('मंदिर')]: 'temple', [encodeURIComponent('लगायी')]: 'attached' };
    for (const [printed, meaning] of [['मन्दिर', 'temple'], ['लगाई', 'put, attached (आवाज़ लगाई: called out)']] as const) {
      const result = await lookupWord('hi', printed);
      expect(result.ok && result.entry.definitions[0]?.text).toBe(meaning);
    }
  });

  it('is found in the app\'s own definitions in either (गुम्बद, गुंबद "dome")', async () => {
    for (const printed of ['गुम्बद', 'गुंबद']) {
      const result = await lookupWord('hi', printed);
      expect(result.ok && result.entry.definitions[0]?.text).toBe('dome');
    }
  });
});

describe('an inflected Danish compound the table of forms lacks (26 Dec 2026)', () => {
  it('is found under its dictionary form: vælgermøder and pistolmanden are not cut into two words', async () => {
    for (const [printed, meaning] of [['vælgermøder', 'election meeting'], ['pistolmanden', 'gunman']] as const) {
      const result = await lookupWord('da', printed);
      expect(result.ok && result.entry.definitions[0]?.text).toBe(meaning);
    }
  });

  it('is not looked for in short words, which may be English: "coker" is not coke "cocaine"', async () => {
    const result = await lookupWord('da', 'coker');
    expect(result.ok).toBe(false);
  });
});
