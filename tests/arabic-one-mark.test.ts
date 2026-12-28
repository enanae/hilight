// Arabic news prints one vowel mark, mostly to show the passive (يُستخدم "is used"), and no dictionary page has it (27 Dec 2026).
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { arabicLemmaByOneMark } from '../src/dictionary/arabic-lemma';
import { lookupWord } from '../src/dictionary/lookup';
import { setFormTable } from '../src/forms/registry';

vi.mock('../src/vocab/db', () => ({
  getDefinitionFrom: vi.fn(async () => null),
  putDefinition: vi.fn(async () => {}),
  deleteDefinitionsFrom: vi.fn(async () => {}),
}));

const TABLES = [
  '#hilight-paradigms 1 ar',
  '@verb past.3ms pres.1p pres.3ms',
  'علم\tverb\t0عَلِمَ 0نَعْلَمُ 0يَعْلَمُ',
  'عَلَّمَ\tverb\t0عَلَّمَ 0نُعَلِّمُ 0يُعَلِّمُ',
  '',
].join('\n');
const USUAL: Record<string, string> = { يستخدم: 'استخدم', نعلم: 'علم', يظهر: 'ظهر', يعرف: 'عرف' };
const page = (...verbs: [headword: string, text: string][]) =>
  `<div class="mw-parser-output"><h2>Arabic</h2>${verbs.map(([headword, text], i) => `<h3>Etymology ${i + 1}</h3><h4>Verb</h4><p><strong class="Arab headword" lang="ar">${headword}</strong></p><ol><li>${text}</li></ol>`).join('')}</div>`;
const PAGES: Record<string, string> = {
  استخدم: page(['اِسْتَخْدَمَ', 'to employ somebody']),
  علم: page(['عَلِمَ', 'to know'], ['عَلَّمَ', 'to teach']),
  ظهر: page(['ظَهَرَ', 'to appear']),
  أظهر: page(['أَظْهَرَ', 'to show']),
};

const answer = async (input: RequestInfo | URL) => {
  if (String(input).endsWith('paradigms.ar.txt.gz')) return new Response(TABLES);
  const url = new URL(String(input), 'https://example.org');
  const html = PAGES[url.searchParams.get('page') ?? ''];
  if (html && url.searchParams.get('prop') === 'sections') return new Response(JSON.stringify({ parse: { sections: [{ index: '1', line: 'Arabic', level: '2' }] } }));
  if (html && url.searchParams.get('prop') === 'text') return new Response(JSON.stringify({ parse: { text: { '*': html } } }));
  if (url.searchParams.get('page')) return new Response(JSON.stringify({ error: { code: 'missingtitle' } }));
  return new Response(JSON.stringify({ title: 'Not found' }), { status: 404 });
};

beforeAll(() => {
  vi.stubGlobal('fetch', vi.fn(answer));
  setFormTable('ar', { size: { pairs: 4, lemmas: 6 }, family: () => 0, formsOf: () => [], candidates: (key: string) => (USUAL[key] ? [USUAL[key]] : null) });
});
afterAll(() => {
  vi.unstubAllGlobals();
  setFormTable('ar', null);
});

describe('an Arabic word printed with one vowel mark', () => {
  it.each([
    ['يُستخدم', 'يستخدم', 'استخدم', 'the passive has the definition of its verb'],
    ['يُظهر', 'يظهر', 'أظهر', 'the u says "it shows", not "it appears"'],
  ])('%s: %s is found as %s (%s)', async (printed, word, lemma) => {
    const result = await lookupWord('ar', word, { printed });
    expect(result.ok && result.entry.lemma).toBe(lemma);
  });

  it('a doubled letter chooses the verb that has it', async () => {
    expect(await arabicLemmaByOneMark('ar', ['نعلم'], 'نعلّم')).toEqual({ lemma: 'علم', headword: 'عَلَّمَ', verb: true });
  });

  it('a mark that tells nothing leaves the usual word', async () => {
    expect(await arabicLemmaByOneMark('ar', ['يعرف'], 'يُعرف')).toBeNull();
    expect(await arabicLemmaByOneMark('fa', ['يظهر'], 'يُظهر')).toBeNull();
  });

  it('is not said to be missing when the dictionary could not be reached', async () => {
    vi.mocked(fetch).mockImplementation(async () => { throw new TypeError('Failed to fetch'); });
    const result = await lookupWord('ar', 'يكرم', { printed: 'يُكرم' });
    vi.mocked(fetch).mockImplementation(answer);
    expect(!result.ok && result.reason).not.toBe('not-found');
  });
});
