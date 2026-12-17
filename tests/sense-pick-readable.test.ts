/**
 * A meaning the reader picked before 17 Dec 2026 is kept as its text as it then read. Definitions are now shown
 * readable (wiktionary.ts, readableDefinition: no "See usage note", measure words for "Classifier"), also those kept
 * from before, so the stored pick has to still find its meaning, or the panel, Practice and the word page go back to
 * the dictionary's first sense without a word to the reader.
 */
import { describe, expect, it } from 'vitest';
import { hereIndex } from '../src/app/components/word-panel/senses';
import { entryWithPick } from '../src/app/sentence-help';
import { readableEntry } from '../src/dictionary/wiktionary';
import { chosenSense } from '../src/app/components/vocab/define-groups';
import type { DictionaryEntry } from '../src/types';

const OLD_PICK = 'river, especially a smaller river. See usage note. (Classifier: 條／条 m c; 道 m)';
const entry = readableEntry({
  word: '河',
  definitions: [
    { text: 'Yellow River, Huang He', partOfSpeech: 'Noun' },
    { text: OLD_PICK, partOfSpeech: 'Noun' },
  ],
} as DictionaryEntry);

describe('a meaning picked before definitions were made readable', () => {
  it('the entry shows it readable now', () => {
    expect(entry.definitions[1]!.text).toBe('river, especially a smaller river. (measure words: 條／条, 道)');
  });

  it('is still the meaning the word panel shows', () => {
    expect(hereIndex(entry.definitions.map((d) => ({ text: d.text, partOfSpeech: d.partOfSpeech })), OLD_PICK)).toBe(1);
  });

  it('still comes first in Practice', () => {
    expect(entryWithPick(entry, OLD_PICK).definitions[0]!.text).toBe(entry.definitions[1]!.text);
  });

  it('is still the meaning the word page chooses', () => {
    const groups = [{ senses: entry.definitions.map((d) => ({ text: d.text, partOfSpeech: d.partOfSpeech })) }];
    expect(chosenSense(groups as never, null, OLD_PICK)?.sense.text).toBe(entry.definitions[1]!.text);
  });
});
