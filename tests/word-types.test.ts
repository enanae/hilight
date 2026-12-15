// @vitest-environment node
/** Word types by use (src/dictionary/word-types.ts): the most used first, a form of another word named with it. */
import { describe, expect, it } from 'vitest';
import { loadWordTypes, parseWordTypes, typeRank } from '../src/dictionary/word-types';
import { shortGloss, partOfSpeech } from '../src/app/components/vocab/meaning';
import type { DictionaryEntry } from '../src/types';

const TYPES = parseWordTypes('bajo preposition adjective noun\nvino noun verb@venir\n');

describe('typeRank', () => {
  it('ranks the word\'s own types and those of the word it is a form of', () => {
    expect(typeRank(TYPES, 'es', 'bajo', 'bajo', 'Preposition')).toBe(0);
    expect(typeRank(TYPES, 'es', 'Bajo', 'bajo', 'adjective')).toBe(1);
    expect(typeRank(TYPES, 'es', 'vino', 'venir', 'verb')).toBe(1);
    expect(typeRank(TYPES, 'es', 'vino', 'vino', 'verb')).toBe(Infinity);
    expect(typeRank(TYPES, 'es', 'casa', 'casa', 'noun')).toBe(Infinity);
    expect(typeRank(null, 'es', 'bajo', 'bajo', 'preposition')).toBe(Infinity);
  });

  it('the Spanish file knows bajo is mostly a preposition', async () => {
    const types = await loadWordTypes('es');
    expect(types.get('bajo')?.[0]).toBe('preposition');
    expect((await loadWordTypes('fr')).size).toBe(0);
  });
});

describe('a word\'s short definition', () => {
  const bajo = {
    word: 'bajo',
    phonetic: '',
    definitions: [
      { partOfSpeech: 'Adjective', text: 'short (of little height); low' },
      { partOfSpeech: 'Preposition', text: 'under' },
    ],
  } as DictionaryEntry;
  const rank = (owner: string, kind: string) => typeRank(TYPES, 'es', 'bajo', owner, kind);

  it('comes from the most used type, unless the reader picked one', () => {
    expect(shortGloss(bajo)).toBe('short');
    expect(shortGloss(bajo, null, rank)).toBe('under');
    expect(partOfSpeech(bajo, null, rank)).toBe('preposition');
    expect(shortGloss(bajo, 'short (of little height); low', rank)).toBe('short');
  });
});
