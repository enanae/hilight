/**
 * Keeps the read of each shelf book on the device, beside the book, and says when it may be used again: by a version of
 * the app with the same code for splitting text into words, in the same browser (which splits it too), for the same
 * language and word splitting.
 */
import { untracked } from '@preact/signals';
import type { Book } from '../types';
import type { KeptBookRead } from '../vocab/book-read';
import { dropShelfBookRead, saveShelfBookRead, shelfBookRead } from '../vocab/db';
import { keepReadsIn } from '../vocab/kept-reads';
import { shelfIdOf } from './shelf';
import { splittingCode } from './this-version';

const shelfId = (book: Book): string | null => untracked(() => shelfIdOf(book));

const madeFor = (language: string, splitting: string): string => [splittingCode(), navigator.userAgent, language, splitting].join('\n');

export function keepBookReads(): void {
  keepReadsIn({
    async find(book, language, splitting) {
      const id = shelfId(book);
      return id === null ? null : shelfBookRead(id, madeFor(language, splitting));
    },
    async keep(book, language, splitting, read) {
      const id = shelfId(book);
      if (id === null) return;
      // Room that is running out is left for the reader's own words and books.
      const { nearlyFull, spaceUse } = await import('./space');
      if (nearlyFull(await spaceUse())) return;
      await saveShelfBookRead(id, { madeFor: madeFor(language, splitting), bytes: bytesOf(read), read });
    },
    async drop(book) {
      const id = shelfId(book);
      if (id !== null) await dropShelfBookRead(id);
    },
  });
}

/** About how many bytes a read takes on the device, for Settings' list of what takes room. */
function bytesOf({ words, capitals, blocks, sections }: KeptBookRead): number {
  const text = (value: string) => value.length * 2;
  const texts = [words, capitals.mid.keys(), capitals.opening.keys(), capitals.lower.keys(), capitals.alone.keys()].flatMap((list) => [...list]);
  const lists = sections.flatMap(({ length: _, sentences, ...own }) => [...Object.values(own), sentences.starts, sentences.firstWords]);
  return [...texts, ...sections.map(({ sentences }) => sentences.text)].reduce((sum, value) => sum + text(value), 0) + [blocks, ...lists].reduce((sum, list) => sum + list.byteLength, 0);
}
