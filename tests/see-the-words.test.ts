import { describe, expect, it } from 'vitest';
import { entryFrom } from '../src/dictionary/wiktionary';
import { onlyPointsToWords } from '../src/dictionary/meanings';
import { cleanPhrase } from '../src/phrases/store';

const SEE = '<span class="use-with-mention">Used other than figuratively or idiomatically: <i>see</i> <span lang="es"><a href="/wiki/ir">ir</a></span>,‎ <span lang="es"><a href="/wiki/a">a</a></span>.</span>';

describe('a line that only sends the reader to the words (ir a, 10 Dec 2026)', () => {
  it('is known', () => {
    expect(onlyPointsToWords('Used other than figuratively or idiomatically: see ir, a.')).toBe(true);
    expect(onlyPointsToWords('to be going to, to be gonna')).toBe(false);
  });

  it('is no definition of the entry: "ir a" is "to be going to"', () => {
    const entry = entryFrom([{ partOfSpeech: 'Verb', definitions: [SEE, '<span class="usage-label-sense">usually in the present</span> to be going to, to be gonna'] }], 'ir a', undefined, 'es');
    expect(entry?.definitions.map((d) => d.text)).toEqual(['to be going to, to be gonna']);
  });

  it('is dropped from a phrase saved with it, which then shows its translation', () => {
    const row = cleanPhrase({
      language: 'es',
      text: 'iría a',
      words: ['iría', 'a'],
      level: 1,
      translation: 'would come',
      definition: { text: 'Used other than figuratively or idiomatically: see ir, a.', from: 'dictionary' },
    });
    expect(row?.definition).toBeUndefined();
    expect(row?.translation).toBe('would come');
  });
});
