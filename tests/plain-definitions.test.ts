// @vitest-environment node
import { describe, expect, it } from 'vitest';
// @ts-expect-error: a plain JavaScript tool, without types
import { plainDefinition, wordsInside } from '../tools/plain-definitions.mjs';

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
