import { describe, expect, it } from 'vitest';
import { phraseInEnglish } from '../src/phrases/words-in-english';

/** The translation with the phrase's words in asterisks. */
function shown(matched: string[], definition: string, translation: string): string {
  const places = phraseInEnglish(matched, definition, translation);
  return places.reduceRight((text, { start, end }) => `${text.slice(0, start)}*${text.slice(start, end)}*${text.slice(end)}`, translation);
}

describe('the words of a translation a phrase turned into', () => {
  it('are bold where the definition says the same, in any form of the word', () => {
    expect(shown(['liked'], 'like', 'Sakima liked to sing.')).toBe('Sakima *liked* to sing.');
    expect(shown(['starting', 'to'], 'start to, begin to', 'Rahim is starting to feel nauseous.')).toBe('Rahim is *starting* *to* feel nauseous.');
    expect(shown(['began', 'to'], 'start to, begin to', 'He began to climb.')).toBe('He *began* *to* climb.');
    expect(shown(['getting'], 'to get', 'She is getting up.')).toBe('She is *getting* up.');
  });

  it('take in a pronoun or a helping verb beside them', () => {
    expect(shown(['I', 'like'], 'like', 'I like to read.')).toBe('*I* *like* to read.');
    expect(shown(["I'll"], 'will', "I'll wait here.")).toBe("*I'll* wait here.");
  });

  it('are none where the engine matched a word the definition does not have', () => {
    expect(shown(['corners', 'not'], 'neither … nor', 'The corners were not filled.')).toBe('The corners were not filled.');
    expect(shown(['I'], 'I, me', 'I read.')).toBe('I read.');
    expect(shown(['to'], 'to, in order to', 'He went to eat.')).toBe('He went to eat.');
  });

  it('are none where only the translation says "not", or a word would be bold twice', () => {
    expect(shown(['did', 'not', 'want'], 'want to', 'He did not want to go.')).toBe('He did not want to go.');
    expect(shown(['too', 'too'], 'too …, so …', 'It was too, too late.')).toBe('It was too, too late.');
  });

  it('are none where the words stand far apart, and never a part of a longer word', () => {
    expect(shown(['want', 'to'], 'want to', 'We want all of them to go.')).toBe('We want all of them to go.');
    expect(shown(['like'], 'like', 'It is unlikely.')).toBe('It is unlikely.');
  });
});
