// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { lookupWord } from '../src/dictionary/lookup';
import { forgetRemembered } from '../src/dictionary/definition-memory';

vi.mock('../src/vocab/db', () => ({
  getDefinitionFrom: vi.fn(async () => null),
  putDefinition: vi.fn(async () => {}),
  deleteDefinitionsFrom: vi.fn(async () => {}),
}));

/** Pages as Wiktionary's definition endpoint gives them: a word to its definitions. */
const PAGES: Readonly<Record<string, string>> = {
  كتبت: 'Tibet',
  كتب: 'to write',
  تصبح: 'to sleep in the morning',
  أصبح: 'to become',
  عش: 'nest',
  أسمع: 'to make hear',
  سمع: 'to hear',
};

function wiktionary(input: RequestInfo | URL): Response {
  const word = decodeURIComponent(new URL(String(input)).pathname.split('/').pop() ?? '');
  const definition = PAGES[word];
  if (!definition) return new Response(JSON.stringify({ title: 'Not found' }), { status: 404 });
  return new Response(JSON.stringify({ ar: [{ partOfSpeech: 'Noun', language: 'Arabic', definitions: [{ definition }] }] }));
}

const firstDefinition = async (word: string) => {
  const result = await lookupWord('ar', word);
  return result.ok ? [result.entry.word, result.entry.definitions[0]?.text] : null;
};

describe('an unvowelled Arabic spelling that fits two dictionary words (23 Dec 2026)', () => {
  beforeEach(() => {
    forgetRemembered();
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => wiktionary(input)));
  });
  afterEach(() => vi.unstubAllGlobals());

  it('opens the word modern text means by it', async () => {
    expect(await firstDefinition('كتبت')).toEqual(['كتب', 'I wrote, you wrote, she wrote']);
    expect(await firstDefinition('تصبح')).toEqual(['أصبح', 'to become']);
  });

  it('opens it too after "and" and the future\'s س: وأسمع is "and I hear"', async () => {
    for (const word of ['أسمع', 'وأسمع', 'سأسمع']) expect(await firstDefinition(word), word).toEqual(['سمع', 'to hear']);
  });

  it('goes by its own page as before when the list does not have it', async () => {
    expect(await firstDefinition('عش')).toEqual(['عش', 'nest']);
  });
});
