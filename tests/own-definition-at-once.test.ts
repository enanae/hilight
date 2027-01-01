import { beforeEach, describe, expect, it, vi } from 'vitest';
import { lookupWord } from '../src/dictionary/lookup';
import { forgetMisses } from '../src/dictionary/wiktionary-lookup';
import { forgetRemembered } from '../src/dictionary/definition-memory';

vi.mock('../src/vocab/db', () => ({
  getDefinition: vi.fn(async () => null),
  putDefinition: vi.fn(async () => {}),
  deleteDefinitionsFrom: vi.fn(async () => {}),
}));

const fetchMock = vi.fn<typeof fetch>();
const asked = () => fetchMock.mock.calls.map(([url]) => decodeURIComponent(String(url)));

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockReset().mockImplementation(async () => new Response(JSON.stringify({ title: 'Not found' }), { status: 404 }));
  forgetMisses();
  forgetRemembered();
});

describe('a word HiLight defines itself', () => {
  it.each([
    ['uk', 'жила-була', 'Жила-була'],
    ['uk', 'жив-був', 'Жив-був'],
    ['ru', 'жили-были', 'Жили-были'],
  ])('is shown without asking the dictionary (%s %s, the opening of a fairy tale)', async (language, word, printed) => {
    const result = await lookupWord(language, word, { printed, opening: true });
    expect(result.ok && result.entry.definitions[0]?.text).toBe('once upon a time there lived (at the start of a fairy tale)');
    expect(asked()).toEqual([]);
  });

  it('is still asked for when it may be a Korean word with a particle (사고가: 사고 "accident", not "thinker")', async () => {
    await lookupWord('ko', '사고가');
    expect(asked().length).toBeGreaterThan(0);
  });

  it('is still asked for when its capital may make it a name', async () => {
    await lookupWord('da', 'pressemeddelelse', { printed: 'Pressemeddelelse', opening: false });
    expect(asked().length).toBeGreaterThan(0);
  });
});
