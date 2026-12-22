// @vitest-environment node
import { afterEach, describe, expect, it } from 'vitest';
import { setStoryBoundsSource, storyBlockFlags, type StoryBounds } from '../src/reader/story-blocks';
import type { Book } from '../src/types';
import { examplesInBook } from '../src/vocab/word-examples';
import { findOccurrences } from '../src/vocab/occurrences';

/** A book whose sections hold the given blocks. */
function bookOf(title: string, sections: string[][]): Book {
  return { title, sectionCount: sections.length, textBlocks: async (index: number) => sections[index] ?? [] } as unknown as Book;
}

/** The Spanish starter's shape: a title page, then a story that starts in the next section. */
const TITLE_PAGE = ['Cuentos de Global Storybooks', 'Texto de la editorial de los cuentos.'];
const STORY = ['¡Me gusta leer!', 'Un elefante va a beber agua de la fuente.'];
const LICENCE = ['Licencia de uso de los textos.'];
const STARTS_AT_STORY: StoryBounds = { start: { sectionIndex: 1, textOffset: 0, share: 0 }, end: { sectionIndex: 2, textOffset: 0, share: 0 } };

afterEach(() => setStoryBoundsSource(() => null));

describe('which blocks are the story (example sentences, design check 17 Dec)', () => {
  it('leaves out sections before the start and from the end on', () => {
    const book = { title: 'Cuentos' };
    expect(storyBlockFlags(book, STARTS_AT_STORY, 0, TITLE_PAGE)).toEqual([false, false]);
    expect(storyBlockFlags(book, STARTS_AT_STORY, 1, STORY)).toEqual([true, true]);
    expect(storyBlockFlags(book, STARTS_AT_STORY, 2, LICENCE)).toEqual([false]);
  });

  it('leaves out the blocks before the start in its own section, and after the end in its own', () => {
    const blocks = ['Título', 'Primera frase del cuento.', 'Última frase.', 'Fin de la licencia.'];
    const total = blocks.join('').length;
    const startShare = blocks[0]!.length / total;
    const endShare = blocks.slice(0, 3).join('').length / total;
    const bounds: StoryBounds = { start: { sectionIndex: 0, textOffset: 0, share: startShare }, end: { sectionIndex: 0, textOffset: 0, share: endShare } };
    expect(storyBlockFlags({ title: null } as unknown as Book, bounds, 0, blocks)).toEqual([false, true, true, false]);
  });

  it('leaves out a line that is only the book\'s title, wherever it is', () => {
    expect(storyBlockFlags({ title: 'Cuentos de Global Storybooks' }, null, 3, ['  Cuentos de  Global Storybooks ', 'Cuentos de otra gente.'])).toEqual([false, true]);
  });

  it('keeps every block of a book with no edges found', () => {
    expect(storyBlockFlags({ title: '' } as unknown as Book, null, 0, TITLE_PAGE)).toEqual([true, true]);
  });
});

describe('example sentences come from the story only', () => {
  const book = bookOf('Cuentos de Global Storybooks', [TITLE_PAGE, STORY, LICENCE]);

  it("a word's sentences (Sort's cards, the word's page) skip the title page and licence", async () => {
    setStoryBoundsSource(() => STARTS_AT_STORY);
    const { occurrences } = await findOccurrences({ book, language: 'es', splitting: 0 }, (key) => key === 'de');
    expect(occurrences.map((o) => o.sentence)).toEqual(['Un elefante va a beber agua de la fuente.']);
  });

  it('a card sentence (Practice) skips them too', async () => {
    setStoryBoundsSource(() => STARTS_AT_STORY);
    const { examples } = await examplesInBook({ book, language: 'es', splitting: 0 }, (key) => key === 'de' || key === 'licencia');
    expect(examples.get('de')?.map((e) => e.section)).toEqual([1]);
    expect(examples.has('licencia')).toBe(false);
  });

  it('the title line alone is left out even before the edges are found', async () => {
    const { occurrences } = await findOccurrences({ book, language: 'es', splitting: 0 }, (key) => key === 'de');
    expect(occurrences.map((o) => o.sentence)).not.toContain('Cuentos de Global Storybooks');
  });
});
