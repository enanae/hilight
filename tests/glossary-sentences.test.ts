// @vitest-environment node
/** A book's glossary is not a word's example sentence (R22, Ruth). */
import { describe, expect, it } from 'vitest';
import type { Book } from '../src/types';
import { clipAround, clipAroundWord, isGoodExample } from '../src/text/examples';
import { isListLike } from '../src/text/tokenizer';
import { splitSentences } from './support/split-sentences';
import { findOccurrences } from '../src/vocab/occurrences';
import { wordsInSentencesWith } from '../src/vocab/book-scan';
import { examplesInBook } from '../src/vocab/word-examples';
import { readOf } from './read-of';

const GLOSSARY =
  'Dieu, God. différent,-e, different. difficile, hard, difficult. digérer, to digest. digue, f., dike. dimanche, m., Sunday. ' +
  'diminu-a,-èrent,-é, diminished. dîner, m., dinner. dire, to say. disparaître, to disappear. ramass-a, picked up. ramassa, picked up.';
const STORY = 'Le vieux pêcheur ramassa son filet sur la plage et rentra chez lui avant la nuit.';

function bookOf(sections: string[][]): Book {
  return { sectionCount: sections.length, textBlocks: async (index: number) => sections[index] ?? [] } as unknown as Book;
}

describe('a glossary or index, as list-like text', () => {
  it('is told from running text by its many short entries starting in lower case', () => {
    expect(isListLike(GLOSSARY)).toBe(true);
    expect(isListLike(STORY)).toBe(false);
    expect(isListLike('Pero S. M. no dijo nada. Luego se fue. Y volvió. Ya era tarde. Nadie habló. Todos callaron.')).toBe(false);
    expect(isListLike('Vino a las 5 p. m. y se fue, p. ej. la casa, etc. y luego la otra cosa.')).toBe(false);
  });

  it('is cut into its entries, not taken as one sentence', () => {
    const entries = splitSentences(GLOSSARY, 'fr');
    expect(entries[0]).toBe('Dieu, God.');
    expect(entries[1]).toBe('différent,-e, different.');
    expect(entries.at(-1)).toBe('ramassa, picked up.');
    // A sentence with abbreviations stays whole.
    expect(splitSentences('Vino a las 5 p. m. y se fue, p. ej. la casa, etc. y luego la otra cosa.', 'es')).toHaveLength(1);
  });

  it('is never an example, even a page of it saved as one sentence before', () => {
    expect(isGoodExample(GLOSSARY, 'fr')).toBe(false);
  });

  it('gives a search only the words of the entry that has the text', () => {
    const found = wordsInSentencesWith(readOf([[STORY, GLOSSARY]], 'fr'), 'ramassa');
    expect(found.has('pêcheur')).toBe(true);
    expect(found.has('dimanche')).toBe(false);
    expect(found.has('différent')).toBe(false);
  });

  it('is not where a word\'s first example comes from, though the story comes after it', async () => {
    const { examples } = await examplesInBook({ book: bookOf([[GLOSSARY], [STORY]]), language: 'fr', splitting: 0 }, (key) => key === 'ramassa' || key === 'dimanche');
    expect(examples.get('ramassa')).toEqual([{ section: 1, sentence: STORY }]);
    expect(examples.has('dimanche')).toBe(false);
  });

  it('marks its entries as such among a word\'s sentences, each entry on its own', async () => {
    const { occurrences } = await findOccurrences({ book: bookOf([[STORY], [GLOSSARY]]), language: 'fr', splitting: 0 }, (key) => key === 'ramassa');
    expect(occurrences.map((o) => [o.sentence, o.inList ?? false])).toEqual([
      [STORY, false],
      ['ramassa, picked up.', true],
    ]);
  });
});

describe('a long sentence as an example', () => {
  const long =
    'Au matin, quand la mer se retira enfin et que les mouettes revinrent crier au-dessus des rochers noirs du port, ' +
    'le vieux pêcheur descendit lentement vers la plage, regarda longtemps les barques renversées, ramassa son filet ' +
    'déchiré et le porta sur son épaule jusqu\'à la maison blanche où sa femme l\'attendait depuis la veille, inquiète et silencieuse.';

  it('is cut to the stretch around the word, between words, with an ellipsis where it was cut', () => {
    const clipped = clipAroundWord(long, 'fr', (key) => key === 'ramassa');
    expect(clipped.length).toBeLessThanOrEqual(202);
    expect(clipped).toContain('ramassa');
    expect(clipped.startsWith('…')).toBe(true);
    expect(clipped.endsWith('…')).toBe(true);
    // Cut between words: the text inside the ellipses is a run of whole words of the sentence.
    const inside = clipped.slice(1, -1);
    expect(long.includes(inside)).toBe(true);
    expect(long[long.indexOf(inside) - 1]).toBe(' ');
  });

  it('is left whole when it is short enough', () => {
    expect(clipAroundWord(STORY, 'fr', (key) => key === 'ramassa')).toBe(STORY);
  });

  it('keeps the start when the word is near it', () => {
    const clipped = clipAround(long, 3, 8, 'fr');
    expect(clipped.startsWith('Au matin')).toBe(true);
    expect(clipped.endsWith('…')).toBe(true);
  });

  it('cut for a language without spaces keeps fewer characters', () => {
    const japanese = 'あ'.repeat(100) + '猫' + 'い'.repeat(100);
    const clipped = clipAround(japanese, 100, 101, 'ja');
    expect(clipped).toContain('猫');
    expect(clipped.length).toBeLessThanOrEqual(82);
  });
});

describe('a long sentence among a word\'s sentences', () => {
  it('is cut around the word', async () => {
    const filler = 'et la mer, et le vent, et les mouettes, et les rochers noirs du port, ';
    const sentence = `Le matin ${filler.repeat(4)}le pêcheur ramassa son filet ${filler.repeat(3)}puis il rentra.`;
    const { occurrences } = await findOccurrences({ book: bookOf([[sentence]]), language: 'fr', splitting: 0 }, (key) => key === 'ramassa');
    expect(occurrences[0]!.sentence).toContain('ramassa');
    expect(occurrences[0]!.sentence.length).toBeLessThanOrEqual(202);
  });
});
