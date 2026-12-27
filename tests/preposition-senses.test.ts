// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { isPreposition, prepositionRange, saysPreposition } from '../src/app/preposition-senses';

const på = [
  { text: 'on', partOfSpeech: 'Preposition' },
  { text: 'on, against, touching; hanging from or being attached to (a vertical surface)', partOfSpeech: 'Preposition' },
  { text: 'at (some abstract concepts)', partOfSpeech: 'Preposition' },
  { text: 'in (a language or dialect)', partOfSpeech: 'Preposition' },
];

describe('a preposition outside an expression', () => {
  it('shows its usual senses side by side, each by its head word', () => {
    expect(prepositionRange(på)).toBe('on, at, in');
  });

  it('keeps to the preposition senses when the word is also something else', () => {
    expect(prepositionRange([{ text: 'because', partOfSpeech: 'Conjunction' }, { text: 'for', partOfSpeech: 'Preposition' }, { text: 'too', partOfSpeech: 'Preposition' }])).toBe('for, too');
  });

  it('gives nothing for a single sense, which is no guess', () => {
    expect(prepositionRange([{ text: 'with', partOfSpeech: 'Preposition' }])).toBeNull();
  });

  it('is no Japanese or Korean particle, whose neighbours the translation would name in its place', () => {
    expect(isPreposition('ja', 'の', [{ text: "of, 's (links two nouns)", partOfSpeech: 'Particle', ownSense: true }])).toBe(false);
    expect(isPreposition('ko', '의', [{ text: "of, 's", partOfSpeech: 'Particle', ownSense: true }])).toBe(false);
    // German zu is a particle before a verb, and a preposition too.
    expect(isPreposition('de', 'zu', [{ text: 'to', partOfSpeech: 'Preposition', ownSense: true }, { text: 'to (before a verb)', partOfSpeech: 'Particle', ownSense: true }])).toBe(true);
  });

  it('takes the translation\'s word only where it can be a preposition\'s meaning', () => {
    expect(saysPreposition('for', 'en')).toBe(true);
    expect(saysPreposition('less than', 'en')).toBe(true);
    expect(saysPreposition('including', 'en')).toBe(true);
    // Swedish "för att" is "in order to", and Finnish "tämän vuoksi" is "therefore".
    expect(saysPreposition('order', 'en')).toBe(true);
    expect(saysPreposition('Therefore', 'en')).toBe(true);
    // German "besteht aus": aus turned into no word of its own.
    expect(saysPreposition('consisted', 'en')).toBe(false);
    expect(saysPreposition('major issuers', 'en')).toBe(false);
    expect(saysPreposition(null, 'en')).toBe(false);
    expect(saysPreposition('aus', 'de')).toBe(false);
  });

  it('knows a preposition from the counted list, else from the dictionary', () => {
    expect(isPreposition('nb', 'På', [])).toBe(true);
    expect(isPreposition('nb', 'hus', [{ text: 'house', partOfSpeech: 'Noun' }])).toBe(false);
    expect(isPreposition('x-none', 'zu', [{ text: 'to', partOfSpeech: 'Preposition' }])).toBe(true);
  });
});
