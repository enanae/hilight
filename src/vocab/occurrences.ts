/**
 * Where a word occurs in a book, for the vocabulary panel's peek and entry:
 * every sentence that holds it, in reading order, with the place in the book
 * as a fraction (for the track of dots) and the place in its section (for
 * "Open in book"); and where the reader is in the book, as the same fraction.
 */
import { tokenizeBlock } from '../text/book-text';
import { clipAround } from '../text/examples';
import { isListLike, normalizeWord, sentenceBounds, wordKey } from '../text/tokenizer';
import { storyBlocksOf } from '../reader/story-blocks';
import { slicePauses } from '../reader/slices';
import type { BlockHolding } from './book-read';
import { readBook, type BookText } from './book-scan';

export interface Occurrence {
  /** The section that holds the sentence. */
  sectionIndex: number;
  /** The word's key there, see wordKey: the form met, or its dictionary form where the language's analyser gives one. */
  word: string;
  /** The form as printed there, normalised (see normalizeWord): what the reader met. */
  form: string;
  /** How many words with the same key come before it in its section: which of the section's word spans it is. */
  nth: number;
  /** The whole sentence, trimmed; a long one cut to the stretch around the word (clipAround), with an ellipsis. */
  sentence: string;
  /** An entry of a list, such as the book's glossary or index, not a sentence of running text (R22). */
  inList?: true;
  /** Printed with a capital inside its sentence (not as its first word), as a name is: Rosa, where the key is rosa. */
  capital?: true;
  /** Where the sentence starts in the book's text, 0 (the start) to 1 (the end). */
  at: number;
}

/** A word's sentences in a book, and where each section starts, as fractions of the book's text. */
export interface BookOccurrences {
  occurrences: Occurrence[];
  /** Where each section starts, 0..1; one more entry than sections, the last being 1. */
  sectionStarts: number[];
}

/** A sentence found before the book's length is known: its start in characters from the book's start. */
type Found = Omit<Occurrence, 'at'> & { offset: number };

/**
 * Every sentence of the book with a word whose key matches, once per
 * sentence (the first matching word in it), in reading order. Sections that
 * fail to load count as empty. Stops early, with what it found, when aborted.
 * Only the story's own text counts: not a title page, front matter, a licence after the end, or the title on its own
 * (story-blocks.ts).
 *
 * The paragraphs that hold the word are found in the book's one read (book-read.ts), and only those are split into
 * sentences and words again, a few milliseconds at a time: the whole book split anew for every word took seconds on a
 * phone, and held a sheet's rise still when done in one go (D1, 10 Dec).
 *
 * `wordOf`, when several words are looked for at once, names the word each key stands for: each word then has its
 * own sentences, so two words in one sentence both find it. Without it, all keys are forms of one word.
 */
export async function findOccurrences(
  text: BookText,
  matches: (key: string) => boolean,
  signal?: AbortSignal,
  wordOf: (key: string) => string = () => '',
): Promise<BookOccurrences> {
  const { book, language } = text;
  const read = await readBook(text);
  const pause = slicePauses();
  const chosen = await read.wordsWhere(matches, pause);
  const found: Found[] = [];
  const starts: number[] = [];
  let bookOffset = 0;
  for (const [index, section] of read.sections.entries()) {
    if (signal?.aborted) break;
    starts.push(bookOffset);
    const holding = new Map(section.blocksHolding(chosen).map((held) => [held.block, held]));
    if (holding.size > 0) {
      const joined = joinBrokenLines(await book.textBlocks(index).catch(() => [] as string[]));
      // A title page, a licence or a line that is only the title gives no sentence; its words still count for `nth`,
      // which says which of the section's word spans a sentence's word is.
      const story = storyBlocksOf(book, index, joined.map((b) => b.text), joined.map((b) => b.length));
      let offset = bookOffset;
      for (const [at, { text: block, length, blocks }] of joined.entries()) {
        const before = story[at] ? wordsBefore(holding, blocks) : null;
        if (before) {
          found.push(...occurrencesInBlock(block, language, matches, before, wordOf).map((hit) => ({ ...hit, sectionIndex: index, offset: offset + hit.offset })));
          await pause();
          if (signal?.aborted) break;
        }
        offset += length;
      }
    }
    bookOffset += section.length;
  }
  const length = Math.max(bookOffset, 1);
  return {
    occurrences: found.map(({ offset, ...hit }) => ({ ...hit, at: Math.min(offset / length, 1) })),
    sectionStarts: [...starts.map((start) => start / length), 1],
  };
}

/** How often each word looked for came before in its section, for the words in these paragraphs; null when they hold none. */
function wordsBefore(holding: ReadonlyMap<number, BlockHolding>, { from, to }: { from: number; to: number }): Map<string, number> | null {
  const before = new Map<string, number>();
  for (let block = from; block < to; block++) {
    for (const [word, times] of holding.get(block)?.before ?? []) if (!before.has(word)) before.set(word, times);
  }
  return before.size > 0 ? before : null;
}

/** A line that stops mid-sentence: no full stop, question or exclamation mark (or closing quote after one) at its end. */
const OPEN_END = /[^.!?…。！？»"”’)\]]\s*$/u;
/** A line that goes on a sentence: it starts with a lower-case letter. */
const GOES_ON = /^\s*\p{Ll}/u;

interface JoinedBlock {
  text: string;
  length: number;
  /** The section's blocks it was joined from: the first, and the one after the last. */
  blocks: { from: number; to: number };
}

/**
 * Blocks joined where a book put each printed line in a paragraph of its own (a plain-text conversion: Sofia's Polish
 * starter gave the sentence "Wielka jej"), so that a sentence is whole. Each joined block keeps the length of the
 * blocks it came from, for the places in the book, and which they are.
 */
export function joinBrokenLines(blocks: readonly string[]): JoinedBlock[] {
  const joined: JoinedBlock[] = [];
  for (const [at, block] of blocks.entries()) {
    const last = joined.at(-1);
    if (last && OPEN_END.test(last.text) && GOES_ON.test(block)) {
      last.text = `${last.text.trimEnd()} ${block.trimStart()}`;
      last.length += block.length;
      last.blocks.to = at + 1;
    } else joined.push({ text: block, length: block.length, blocks: { from: at, to: at + 1 } });
  }
  return joined;
}

/**
 * The matching sentences of one block of text. `seen` counts the words of
 * each key looked for met so far in the section, and is updated with this block's.
 */
function occurrencesInBlock(
  block: string,
  language: string,
  matches: (key: string) => boolean,
  seen: Map<string, number>,
  wordOf: (key: string) => string,
): Omit<Found, 'sectionIndex'>[] {
  const sentences = sentenceBounds(block, language);
  const inList = isListLike(block);
  const hits: Omit<Found, 'sectionIndex'>[] = [];
  // One hit per sentence for each word looked for.
  const lastSentence = new Map<string, number>();
  let position = 0;
  for (const token of tokenizeBlock(block, language)) {
    const start = position;
    position += token.text.length;
    if (!token.isWord) continue;
    const key = wordKey(token, language);
    if (!matches(key)) continue;
    const nth = seen.get(key) ?? 0;
    seen.set(key, nth + 1);
    // A word the reader ignored as a name (Rosa) is not the word looked for (rosa), though its key is the same.
    if (token.isName) continue;
    const sentenceIndex = sentences.findIndex((bound) => start >= bound.start && start < bound.end);
    const word = wordOf(key);
    if (lastSentence.get(word) === sentenceIndex) continue;
    lastSentence.set(word, sentenceIndex);
    const bound = sentences[sentenceIndex] ?? { start: 0, end: block.length };
    const first = token.text.charAt(0);
    const capital = first !== first.toLocaleLowerCase() && /[\p{L}\p{N}]/u.test(block.slice(bound.start, start));
    const whole = block.slice(bound.start, bound.end);
    const lead = whole.length - whole.trimStart().length;
    const sentence = clipAround(whole.trim(), start - bound.start - lead, start - bound.start - lead + token.text.length, language);
    hits.push({ word: key, form: normalizeWord(token.text, language), nth, sentence, offset: bound.start, ...(capital && { capital: true as const }), ...(inList && { inList: true as const }) });
  }
  return hits;
}

/** Where a place in a section is in the whole book, 0..1, from the section starts findOccurrences gave. */
export function placeInBook(sectionStarts: readonly number[], sectionIndex: number, fraction: number): number {
  const start = sectionStarts[sectionIndex];
  if (start === undefined) return 0;
  const end = sectionStarts[sectionIndex + 1] ?? 1;
  return start + Math.min(Math.max(fraction, 0), 1) * (end - start);
}
