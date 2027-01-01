// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
// @ts-expect-error: a plain JavaScript tool, without types
import { plainDefinition, saidToTheReader, wordsInside } from '../tools/plain-definitions.mjs';

describe('the definitions of English phrases', () => {
  const inside = wordsInside(['to speak, as Chinese is spoken', 'to grow, as I do']);
  it.each([
    ['To grow rapidly.', 'to grow rapidly'],
    ['^ To cut.; To defeat.', '^ to cut; to defeat'],
    ['Chinese, spoken.', 'Chinese, spoken'],
    ['I think', 'I think'],
    ['Books, papers, etc.', 'books, papers, etc.'],
    ['Do you agree?', 'Do you agree?'],
  ])('writes "%s" as "%s"', (dictionary, plain) => expect(plainDefinition(dictionary, inside)).toBe(plain));
});

describe('the definitions of phrases in every language', () => {
  it.each([
    ["to lose one's head", 'to lose your head'],
    ["to mourn a loved one's death", "to mourn a loved one's death"],
    ['to help oneself', 'to help yourself'],
    ['as one pleases, as one wishes', 'as you please, as you wish'],
    ['a situation one does not like', 'a situation you do not like'],
    ['the last one is the best', 'the last one is the best'],
    ['to curry favor; to labor', 'to curry favour; to labour'],
    ['a moment of honorary laborious work', 'a moment of honorary laborious work'],
  ])('says "%s" as "%s"', (dictionary, plain) => expect(saidToTheReader(dictionary)).toBe(plain));

  it('speak to the reader and never open with a bracket', async () => {
    const { readdirSync, readFileSync } = await vi.importActual<{ readdirSync(path: string): string[]; readFileSync(path: string, encoding: 'utf8'): string }>('node:fs');
    const folder = 'src/phrases/expressions/';
    const wrong = readdirSync(folder).filter((file) => file.endsWith('.txt')).flatMap((file) =>
      readFileSync(folder + file, 'utf8').split('\n').filter((line) => {
        const definition = line.split('\t')[1] ?? '';
        return /^(?:[\^~] )?\(/u.test(definition) || saidToTheReader(definition) !== definition;
      }));
    expect(wrong).toEqual([]);
  });
});
