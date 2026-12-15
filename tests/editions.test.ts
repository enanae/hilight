import { beforeEach, describe, expect, it, vi } from 'vitest';
import { chapterByName, chapterCore, editionOf, findText, placeText, sectionText } from '../src/app/editions';
import { carriedPlace, ownPlace } from '../src/app/edition-places';
import { copyNote } from '../src/app/shelf';
import { positionsOf, rememberedPosition, rememberPosition } from '../src/app/state';
import { openEpub } from '../src/epub/epub';
import type { Book, TocItem } from '../src/types';
import { removeShelfBook, saveBook, shelfBooks, type ShelfBook } from '../src/vocab/db';

vi.mock('../src/epub/epub', async (importOriginal) => ({ ...(await importOriginal<typeof import('../src/epub/epub')>()), openEpub: vi.fn() }));

const KEY = 'La casa de los relojes\nGraham';
const entry = (label: string, sectionIndex: number): TocItem => ({ label, location: { sectionIndex, fragment: null }, children: [] });

/** The older edition: chapters VI and VII, each one file. */
const OLD = [
  '<h2>VI. La caja de madera</h2><p>Una semana después partieron hacia la montaña.</p>',
  '<h2>VII. El camino a la montaña</h2><p>Subieron por un sendero estrecho.</p>\n<p>Que   briesurción estar “agua” carta del pueblo, dijo Marta en voz baja mientras subían.</p>',
];
/** The newer edition: a foreword first, chapters renamed, chapter VII split in two. */
const NEW = [
  '<h1>Prólogo a esta edición</h1><p>Esta edición corrige erratas.</p>',
  '<h2>Capítulo 6. La caja de madera</h2><p>Una semana después partieron hacia la montaña.</p>',
  '<h2>Capítulo 7. El camino a la montaña (1.ª parte)</h2><p>Subieron por un sendero estrecho.</p>',
  '<h2>Capítulo 7. El camino a la montaña (2.ª parte)</h2><p>Que briesurción estar "agua" carta del pueblo, dijo Marta en voz baja mientras subían.</p>',
];

function book(sections: string[], toc: TocItem[]): Book {
  return {
    title: 'La casa de los relojes',
    author: 'Graham',
    language: 'es',
    toc,
    sectionCount: sections.length,
    section: async (index) => ({ index, html: sections[index]!, css: '' }),
    textBlocks: async () => [],
    resolve: () => null,
    close: () => {},
  };
}

const oldBook = () => book(OLD, [entry('VI. La caja de madera', 0), entry('VII. El camino a la montaña', 1)]);
const newBook = () =>
  book(NEW, [
    entry('Prólogo a esta edición', 0),
    entry('Capítulo 6. La caja de madera', 1),
    entry('Capítulo 7. El camino a la montaña (1.ª parte)', 2),
    entry('Capítulo 7. El camino a la montaña (2.ª parte)', 3),
  ]);

/** Where the sentence Graham stopped at starts in the old copy's chapter VII, as the reader counts it. */
const placeInOld = () => sectionText(OLD[1]!).indexOf('Que');

beforeEach(async () => {
  localStorage.clear();
  for (const b of await shelfBooks()) await removeShelfBook(b.id);
  vi.mocked(openEpub).mockReset();
});

describe('telling editions apart (R22, graham-1)', () => {
  it('gives a re-split edition another name, and the same edition the same one', () => {
    expect(editionOf(oldBook())).toBe(editionOf(oldBook()));
    expect(editionOf(newBook())).not.toBe(editionOf(oldBook()));
  });

  it('keeps a place for each edition of one book', () => {
    rememberPosition(KEY, { sectionIndex: 1, scrollFraction: 0.6, textOffset: 40 }, { edition: 'old' });
    rememberPosition(KEY, { sectionIndex: 3, scrollFraction: 0.1, textOffset: 5 }, { edition: 'new' });
    expect(rememberedPosition(KEY, 'old')).toEqual({ sectionIndex: 1, scrollFraction: 0.6, textOffset: 40 });
    expect(rememberedPosition(KEY, 'new')).toEqual({ sectionIndex: 3, scrollFraction: 0.1, textOffset: 5 });
    expect(positionsOf(KEY)).toHaveLength(2);
  });

  it('keeps the text of a place when the same place is kept again without it (a look)', () => {
    rememberPosition(KEY, { sectionIndex: 1, scrollFraction: 0.6, textOffset: 40 }, { edition: 'old', sentence: 'Que briesurción', chapter: 'VII' });
    rememberPosition(KEY, { sectionIndex: 1, scrollFraction: 0.6, textOffset: 40 }, { edition: 'old' });
    expect(positionsOf(KEY)[0]).toMatchObject({ sentence: 'Que briesurción', chapter: 'VII' });
  });
});

describe('finding a place by its text', () => {
  it('finds the sentence in another section of the other edition, whatever its spaces and quotation marks', async () => {
    const sentence = placeText(sectionText(OLD[1]!), placeInOld());
    expect(sentence.startsWith('Que briesurción estar "agua"')).toBe(true);
    const found = await findText(newBook(), sentence, 1);
    expect(found).toEqual({ sectionIndex: 3, textOffset: sectionText(NEW[3]!).indexOf('Que') });
  });

  it('finds nothing when the text is not in the book', async () => {
    expect(await findText(newBook(), 'Una frase que no está en ninguna edición del libro.', 1)).toBeNull();
  });

  it('matches chapters by their names, numbers and parts aside', () => {
    expect(chapterCore('VII. El camino a la montaña')).toBe('el camino a la montana');
    expect(chapterCore('Capítulo 7. El camino a la montaña (1.ª parte)')).toBe('el camino a la montana');
    expect(chapterByName(newBook().toc, 'VII. El camino a la montaña')?.label).toBe('Capítulo 7. El camino a la montaña (1.ª parte)');
    expect(chapterByName(newBook().toc, 'IX. El reloj parado')).toBeNull();
  });
});

describe('opening another edition of a book read before', () => {
  async function keep(id: string, name: string, place: Partial<ShelfBook>): Promise<string> {
    return (await saveBook({ id, name, title: 'La casa de los relojes', author: 'Graham', language: 'es', sectionIndex: 0, scrollFraction: 0, ...place, file: new Blob([name]) })).id;
  }

  it('carries the old place over by its text, and the old copy keeps its own place (a place kept before editions were told apart)', async () => {
    const oldId = await keep(KEY, 'la-casa.epub', { sectionIndex: 1, scrollFraction: 0.6, textOffset: placeInOld() });
    // Kept before editions were told apart: no edition and no text.
    rememberPosition(KEY, { sectionIndex: 1, scrollFraction: 0.6, textOffset: placeInOld() });
    vi.mocked(openEpub).mockResolvedValue(oldBook());
    const fresh = newBook();
    expect(await ownPlace(fresh, KEY, null)).toBeNull();
    const carried = await carriedPlace(fresh, KEY, null);
    expect(carried?.at).toEqual({ sectionIndex: 3, scrollFraction: 0, textOffset: sectionText(NEW[3]!).indexOf('Que') });
    expect(carried?.from).toBe('VII. El camino a la montaña');

    // The new copy is kept and read; the old copy still opens at its own place.
    const newId = await keep(KEY, 'la-casa (edicion revisada).epub', { sectionIndex: 3, scrollFraction: 0 });
    expect(newId).not.toBe(oldId);
    rememberPosition(KEY, { sectionIndex: 3, scrollFraction: 0.5, textOffset: 9 }, { edition: editionOf(fresh) });
    expect(await ownPlace(oldBook(), KEY, oldId)).toEqual({ sectionIndex: 1, scrollFraction: 0.6, textOffset: placeInOld() });
    expect(await ownPlace(newBook(), KEY, newId)).toEqual({ sectionIndex: 3, scrollFraction: 0.5, textOffset: 9 });
  });

  it('offers the chapter of the same name when the place is not found in the other edition', async () => {
    rememberPosition(KEY, { sectionIndex: 1, scrollFraction: 0.6 }, { edition: 'old', sentence: 'Una frase que esta edición ya no tiene en ningún sitio.', chapter: 'VII. El camino a la montaña' });
    const carried = await carriedPlace(newBook(), KEY, null);
    expect(carried?.at).toBeNull();
    expect(carried?.chapter?.label).toBe('Capítulo 7. El camino a la montaña (1.ª parte)');
  });

  it('keeps using a place kept before editions were told apart for the only copy of a book', async () => {
    rememberPosition(KEY, { sectionIndex: 1, scrollFraction: 0.3 });
    expect(await ownPlace(oldBook(), KEY, null)).toEqual({ sectionIndex: 1, scrollFraction: 0.3 });
  });
});

describe('two copies on the shelf (R22, graham-2)', () => {
  const shelfBook = (id: string, name: string, firstOpenedAt?: number): ShelfBook => ({ id, name, title: 'La casa de los relojes', author: 'Graham', language: 'es', sectionIndex: 0, scrollFraction: 0, openedAt: 0, ...(firstOpenedAt && { firstOpenedAt }) });

  it('tells two copies with one title apart by their files, or the day they were added', () => {
    const a = shelfBook(KEY, 'la-casa.epub', Date.UTC(2026, 2, 3));
    const b = shelfBook(`${KEY}\n2`, 'la-casa (edicion revisada).epub', Date.UTC(2026, 11, 9));
    expect(copyNote(b, [a, b])).toBe('la-casa (edicion revisada)');
    expect(copyNote(a, [a])).toBeNull();
    const c = shelfBook(`${KEY}\n2`, 'la-casa.epub', Date.UTC(2026, 11, 9, 12));
    expect(copyNote(c, [a, c])).toBe('Added 9 Dec');
  });
});
