// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { readPart, writtenPart } from '../src/text/analysers/kept-format';
import { KeptSplits, type KeptPart, type ReadPart, type SplitShelf } from '../src/text/analysers/kept-splits';

const entry = (surface: string) => ({ surface, details: ['*', `the word ${surface}, with every sense its dictionary gives`.repeat(5)], byte_start: 0, byte_end: 6, is_unknown: false });
/** A paragraph as each language pack gives it. */
const PARAGRAPHS: Record<string, object[]> = {
  'Chinese: a place and the word’s entry': [0, 2, 5].map((start) => ({ start, end: start + 2, piece: entry('什麼') })),
  'Korean: position and length, and a noun not known': [
    { str: '하', tag: 'VV', position: 4, length: 1 },
    { str: '안녕', tag: 'NNP', position: 0, length: 2, unknown: true },
    { str: '하', tag: 'VV', position: 9, length: 1 },
  ],
  'Japanese: whole words, no place': [{ text: '犬', isWord: true, lemma: '犬', endings: ['た/助動詞'] }, { text: '。', isWord: false }, { text: '犬', isWord: true, lemma: '犬', endings: ['た/助動詞'] }],
};

/** The part with all its pieces. */
const whole = ({ piecesOf, ...part }: ReadPart<object>): KeptPart<object> => ({ ...part, pieces: part.texts.map((_, i) => piecesOf(i)) });

function memoryShelf(): SplitShelf & { stored: Map<string, string> } {
  const stored = new Map<string, string>();
  return { stored, read: async (key) => stored.get(key) ?? null, write: async (key, value) => void stored.set(key, value), keys: async () => [...stored.keys()], remove: async (key) => void stored.delete(key) };
}

describe('a book’s splits on the device', () => {
  it.each(Object.entries(PARAGRAPHS))('are read as they were written: %s', async (_name, pieces) => {
    const part: KeptPart<object> = { texts: ['one', 'none', 'again'], pieces: [pieces, [], pieces], book: { names: ['a'] }, forms: 'all' };
    expect(whole(readPart(await writtenPart(part)))).toEqual(part);
  });

  it('say what a dictionary has of a word once, however often it is met', async () => {
    const ofPlaces = async (count: number) => (await writtenPart({ texts: ['t'], pieces: [Array.from({ length: count }, (_, i) => ({ start: i * 2, end: i * 2 + 2, piece: entry('什麼') }))] })).length;
    expect((await ofPlaces(1_000)) - (await ofPlaces(1))).toBeLessThan(1_000 * 7);
  });

  it('written before 24 Dec 2026 are read, and written smaller a while later', async () => {
    vi.useFakeTimers();
    try {
      const shelf = memoryShelf();
      const kept = () => new KeptSplits<object>('zh', 'test-1', shelf);
      const pieces = PARAGRAPHS['Chinese: a place and the word’s entry']!;
      const book = await kept().open(['one']);
      await book.add({ texts: ['one'], pieces: [pieces] });
      const place = [...shelf.stored.keys()].find((key) => key.endsWith('/0'))!;
      const before = place.replace('~2', '');
      shelf.stored.delete(place);
      shelf.stored.set(before, JSON.stringify({ texts: ['one'], pieces: [pieces] }));

      const opened = await kept().open(['one']);
      expect(opened.parts.map(whole)).toEqual([{ texts: ['one'], pieces: [pieces] }]);
      await opened.add({ texts: ['two'], pieces: [pieces] });
      await vi.advanceTimersByTimeAsync(60_000);
      expect(shelf.stored.has(before)).toBe(false);
      expect(shelf.stored.has(place)).toBe(true);
      expect((await kept().open(['one'])).parts.map((part) => part.texts)).toEqual([['one'], ['two']]);
    } finally {
      vi.useRealTimers();
    }
  });
});
