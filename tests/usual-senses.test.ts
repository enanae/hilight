// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { parseUsualSenses, useUsualSenses, withUsualSenses } from '../src/dictionary/usual-senses';
import type { DictionaryEntry } from '../src/types';

const entry = (word: string, texts: string[], more: Partial<DictionaryEntry> = {}): DictionaryEntry => ({
  word,
  phonetic: '',
  definitions: texts.map((text) => ({ text, partOfSpeech: 'Verb' })),
  ...more,
});
const texts = (found: DictionaryEntry) => found.definitions.map((d) => d.text);

describe('usual senses', () => {
  useUsualSenses('de', '# comment\naufhören\tstop\nAufnahme\trecording\nbleiben\tstay\n');

  it('reads the file', () => {
    expect(parseUsualSenses('# c\nx\tto stop\n\nbad line\n').get('x')).toEqual(['to', 'stop']);
  });

  it('puts the usual sense first', () => {
    expect(texts(withUsualSenses('de', 'aufhören', entry('aufhören', ['to listen up', 'to stop; to quit; to cease'])))).toEqual(['to stop; to quit; to cease', 'to listen up']);
  });

  it('keeps own short definitions and form lines where they were', () => {
    const given: DictionaryEntry = {
      word: 'Aufnahme',
      phonetic: '',
      definitions: [
        { text: 'admission', partOfSpeech: 'Noun', ownSense: true },
        { text: 'plural of Aufnahm', partOfSpeech: 'Noun', formOf: true },
        { text: 'reception', partOfSpeech: 'Noun' },
        { text: 'recording (of sound)', partOfSpeech: 'Noun' },
      ],
    };
    expect(texts(withUsualSenses('de', 'Aufnahme', given))).toEqual(['admission', 'plural of Aufnahm', 'recording (of sound)', 'reception']);
  });

  it('reorders the dictionary form\'s senses by its own line', () => {
    const given = entry('blieb', [], { lemma: 'bleiben', lemmaDefinitions: [{ text: 'to remain', partOfSpeech: 'Verb' }, { text: 'to stay', partOfSpeech: 'Verb' }] });
    expect(withUsualSenses('de', 'blieb', given).lemmaDefinitions?.map((d) => d.text)).toEqual(['to stay', 'to remain']);
  });

  it('changes nothing without a line, a matching sense, or a file', () => {
    const plain = entry('gehen', ['to go']);
    expect(withUsualSenses('de', 'gehen', plain)).toBe(plain);
    const none = entry('aufhören', ['to listen up', 'to hear']);
    expect(withUsualSenses('de', 'aufhören', none)).toBe(none);
    const first = entry('aufhören', ['to stop', 'to listen up']);
    expect(withUsualSenses('de', 'aufhören', first)).toBe(first);
    const elsewhere = entry('aufhören', ['to listen up', 'to stop']);
    expect(withUsualSenses('xx', 'aufhören', elsewhere)).toBe(elsewhere);
  });

  it('needs the whole word, not a part of one', () => {
    const given = entry('aufhören', ['to listen up', 'to stopper']);
    expect(withUsualSenses('de', 'aufhören', given)).toBe(given);
  });
});
