import { describe, expect, it } from 'vitest';
import { pickedIn } from '../src/app/components/PhraseSheet';

const entry = {
  word: 'я',
  phonetic: '',
  definitions: [
    { partOfSpeech: 'Pronoun', text: 'I' },
    { partOfSpeech: 'Letter', text: 'The name of the Cyrillic script letter Я.' },
  ],
};

describe("a phrase's word line", () => {
  it("says the meaning the reader picked for the word in its panel, when the entry still has it", () => {
    expect(pickedIn({ entry }, 'I')).toBe('I');
    expect(pickedIn({ entry }, 'gone from the dictionary')).toBeNull();
    expect(pickedIn({ entry }, null)).toBeNull();
    expect(pickedIn(null, 'I')).toBeNull();
  });

  it("finds it among the analyser's senses too (Chinese 在: be …-ing)", () => {
    expect(pickedIn({ entry: null, gloss: 'zài\tto exist; to be alive; (indicating an action in progress)' }, '(indicating an action in progress)')).toBe('(indicating an action in progress)');
  });
});
