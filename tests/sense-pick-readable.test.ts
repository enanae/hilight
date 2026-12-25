/**
 * A meaning the reader picked before 17 Dec 2026 is kept as its text as it then read. Definitions are now shown
 * readable (wiktionary.ts, readableDefinition: no "See usage note", measure words for "Classifier"), also those kept
 * from before, so the stored pick has to still find its meaning, or the panel, Practice and the word page go back to
 * the dictionary's first sense without a word to the reader.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { wordSenses } from '../src/app/components/word-panel/senses';
import { pickSense } from '../src/app/sense-picks';
import { definitionOf, definitionWhileReading, entryShowing } from '../src/app/shown-definition';
import { readableEntry } from '../src/dictionary/wiktionary';
import type { DictionaryEntry } from '../src/types';

const OLD_PICK = 'river, especially a smaller river. See usage note. (Classifier: 條／条 m c; 道 m)';
const entry = readableEntry({
  word: '河',
  definitions: [
    { text: 'Yellow River, Huang He', partOfSpeech: 'Noun' },
    { text: OLD_PICK, partOfSpeech: 'Noun' },
  ],
} as DictionaryEntry);

const river = { language: 'zh', word: '河' };

describe('a meaning picked before definitions were made readable', () => {
  beforeEach(() => pickSense('zh', '河', OLD_PICK));

  it('the entry shows it readable now', () => {
    expect(entry.definitions[1]!.text).toBe('river, especially a smaller river. (measure words: 條／条, 道)');
  });

  it('is still the meaning the word panel shows', () => {
    expect(definitionWhileReading(wordSenses(entry), river, entry)).toEqual({ at: 1, settled: true });
  });

  it('still comes first in Practice', () => {
    expect(entryShowing(entry, river, null).definitions[0]!.text).toBe(entry.definitions[1]!.text);
  });

  it('is still the meaning the word page chooses', () => {
    expect(definitionOf(entry, river, null)?.sense.text).toBe(entry.definitions[1]!.text);
  });
});
