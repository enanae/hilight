/** Whole-book reads for the vocabulary panel: every word with its count, and example sentences. */
import { searchFold } from '../text/word-key';
import { tokenizeBlock } from '../text/book-text';
import { isListLike, isVocabulary, normalizeWord, sentenceBounds, splitSentences, wordKey, wordsOf } from '../text/tokenizer';
import type { Book } from '../types';
import type { SectionWords } from '../pile/scan';
import { slicePauses } from '../reader/slices';
import { stopsAfterWords } from '../text/sentence-stops';
import { isGoodExample, keysOfSentence, tidyExample } from '../text/examples';
import { capitalised, countWord, emptyCapitals, type CapitalCounts } from '../text/book-names';
import { opensSentenceAt } from '../dictionary/casing';
import { storyBlocksOf } from '../reader/story-blocks';

// A one-word "sentence" such as "Once." is a fragment, not an example.
const MIN_EXAMPLE_WORDS = 2;

/**
 * Every distinct word of the book, by its key (dictionary form when the
 * language has an analyser, else normalised printed form), and how often it
 * occurs. Names and grammar words (see isVocabulary) are left out. Sections that fail to load are skipped.
 */
export async function scanBookWords(
  book: Book,
  language: string,
  onProgress?: (fraction: number) => void,
): Promise<Map<string, number>> {
  const words = new Map<string, number>();
  // Read while the reader reads: a few milliseconds at a time (a whole book in one go held a phone for seconds).
  const pause = slicePauses();
  for (let i = 0; i < book.sectionCount; i++) {
    const blocks = await book.textBlocks(i).catch(() => []);
    for (const block of blocks) {
      for (const token of tokenizeBlock(block, language)) {
        if (!isVocabulary(token)) continue;
        const word = wordKey(token, language);
        words.set(word, (words.get(word) ?? 0) + 1);
      }
      await pause();
    }
    onProgress?.((i + 1) / book.sectionCount);
  }
  return words;
}

/** A sentence of the book and the words in it, by key (as scanBookWords counts them). */
export interface IndexedSentence {
  text: string;
  /** The text by the search fold, worked out with the read so that a search does not fold every sentence at each key. */
  folded: string;
  keys: readonly string[];
}

/**
 * What the Vocabulary tab needs from one read of the book (stories VT3, VT5): every word with its count, as
 * scanBookWords gives them; the counts of each section, so that words can be counted from the reader's place on;
 * and the sentences with their words, so that a search can find the words of the sentences that hold the text typed.
 */
export interface BookIndex {
  words: Map<string, number>;
  sections: Map<string, number>[];
  sentences: IndexedSentence[];
}

/**
 * A section's words as the page reads them for saved phrases (src/phrases/chunks.ts): every word, not only those that
 * get a level, by key; whether each is one that gets a level (and is counted); whether a stop (sentence-stops.ts)
 * follows it; and where each block starts, as phrases are found within one block.
 */
export interface WordStream {
  words: string[];
  counted: boolean[];
  stops: boolean[];
  blocks: number[];
}

/**
 * One section of the book as one read gives it: its words in reading order by key, with where each ends in the
 * section's text (Sort's pile, src/pile/scan.ts), how often each comes, and its sentences with their words.
 */
export interface SectionRead extends SectionWords {
  counts: Map<string, number>;
  sentences: IndexedSentence[];
  /** Every word of the section in reading order, for finding saved phrases in the whole book (book-phrases.ts). */
  stream: WordStream;
  /** How the section prints its words with capitals, for finding the book's names (text/book-names.ts). */
  capitals: CapitalCounts;
}

/** Read one section's blocks of text. What is not the book's text (another language, initials) is left out by tokenizeBlock. */
export function readSection(blocks: readonly string[], language: string): SectionRead {
  const read = emptyRead();
  for (const block of blocks) readBlockInto(block, language, read);
  return read;
}

/** As readSection, giving the browser a turn whenever `pause` says (see slicePauses): a long chapter is not read in one go. */
async function readSectionInSlices(blocks: readonly string[], language: string, pause: () => Promise<void> | void): Promise<SectionRead> {
  const read = emptyRead();
  for (const block of blocks) {
    readBlockInto(block, language, read);
    await pause();
  }
  return read;
}

const emptyRead = (): SectionRead => ({ keys: [], ends: [], length: 0, counts: new Map(), sentences: [], stream: { words: [], counted: [], stops: [], blocks: [] }, capitals: emptyCapitals() });

function readBlockInto(block: string, language: string, read: SectionRead): void {
  readBlock(block, language, read);
  read.length += block.length;
}

/** Add a block's words and sentences to the section read so far. */
function readBlock(block: string, language: string, read: SectionRead): void {
  const bounds = sentenceBounds(block, language);
  const keysOf = bounds.map(() => [] as string[]);
  let at = 0;
  let sentence = 0;
  const tokens = tokenizeBlock(block, language);
  const { stream } = read;
  stream.blocks.push(stream.words.length);
  stream.stops.push(...stopsAfterWords(tokens));
  const words = tokens.filter((token) => token.isWord);
  let nth = -1;
  for (const token of tokens) {
    const start = at;
    at += token.text.length;
    if (token.isWord) {
      nth++;
      const beside = capitalised(words[nth - 1]?.text ?? '') || capitalised(words[nth + 1]?.text ?? '');
      countWord(read.capitals, language, token.text, opensSentenceAt(block, start), beside);
      stream.words.push(wordKey(token, language));
      stream.counted.push(isVocabulary(token));
    }
    if (!isVocabulary(token)) continue;
    const word = wordKey(token, language);
    read.keys.push(word);
    read.ends.push(read.length + at);
    read.counts.set(word, (read.counts.get(word) ?? 0) + 1);
    while (sentence < bounds.length - 1 && start >= bounds[sentence]!.end) sentence++;
    if (bounds.length > 0) keysOf[sentence]!.push(word);
  }
  bounds.forEach(({ start, end }, i) => {
    const text = block.slice(start, end).trim();
    if (text && keysOf[i]!.length > 0) read.sentences.push({ text, folded: searchFold(text, language), keys: [...new Set(keysOf[i])] });
  });
}

interface BookRead {
  sections: Promise<SectionRead[]>;
  /** The sections once read, for those who can use them at once. */
  done: SectionRead[] | null;
  progress: number;
  listeners: Set<(fraction: number) => void>;
  /** The blocks of text read so far, to tell whether a block the language pack split again is the book's (bookHoldsBlock). */
  blocks: Set<string>;
}

/** Per book: its one read, for the language and word splitting it was made with (a read made before an analyser loaded is stale). */
const reads = new WeakMap<Book, { key: string; read: BookRead }>();

/**
 * The book's sections as one read gives them, read once per book, language and word splitting and shared: the
 * footline's counts (book-words.ts), Vocabulary and Sort all use the same read, so the book is read through once,
 * not once for each (edge paths, situations finding 4). The browser gets the main thread back every few milliseconds
 * (slicePauses), so that a read never holds a frame for long, even in a long chapter. Sections that fail to load are left empty.
 */
export function readBook(book: Book, language: string, splitting: number, onProgress?: (fraction: number) => void): Promise<SectionRead[]> {
  const key = `${language}\n${splitting}`;
  let read = reads.get(book)?.key === key ? reads.get(book)!.read : null;
  if (!read) {
    const made: BookRead = { sections: Promise.resolve([]), done: null, progress: 0, listeners: new Set(), blocks: new Set() };
    made.sections = (async () => {
      const sections: SectionRead[] = [];
      const pause = slicePauses();
      for (let i = 0; i < book.sectionCount; i++) {
        const blocks = await book.textBlocks(i).catch(() => []);
        blocks.forEach((block) => made.blocks.add(block));
        sections.push(await readSectionInSlices(blocks, language, pause));
        made.progress = (i + 1) / book.sectionCount;
        for (const listener of made.listeners) listener(made.progress);
      }
      made.done = sections;
      made.listeners.clear();
      return sections;
    })();
    made.sections.catch(() => reads.get(book)?.read === made && reads.delete(book));
    reads.set(book, { key, read: made });
    read = made;
  }
  if (onProgress && !read.done) {
    if (read.progress > 0) onProgress(read.progress);
    read.listeners.add(onProgress);
  }
  return read.sections;
}

/**
 * Whether any of these texts is a block of the book, as read so far (with any white space run made one space, as the
 * language packs keep them). A text that is not changes none of the book's words: a section read later is read with
 * the new splitting anyway. False before the book is read.
 */
export function bookHoldsBlock(book: Book, texts: readonly string[]): boolean {
  const blocks = reads.get(book)?.read.blocks;
  if (!blocks) return false;
  return texts.some((text) => blocks.has(text) || blocks.has(text.replace(/\s+/g, ' ').trim()));
}

/** The book's read, if it is done; null while it runs or before it started. */
export function bookReadNow(book: Book, language: string, splitting: number): SectionRead[] | null {
  const kept = reads.get(book);
  return kept?.key === `${language}\n${splitting}` ? kept.read.done : null;
}

const indexes = new WeakMap<readonly SectionRead[], BookIndex>();

/** The BookIndex of a read: the same object for the same read, so that what is worked out from it can be kept. */
export function indexOfRead(sections: readonly SectionRead[]): BookIndex {
  const known = indexes.get(sections);
  if (known) return known;
  const words = new Map<string, number>();
  for (const section of sections) for (const [word, n] of section.counts) words.set(word, (words.get(word) ?? 0) + n);
  const index = { words, sections: sections.map((section) => section.counts), sentences: sections.flatMap((section) => section.sentences) };
  indexes.set(sections, index);
  return index;
}

/** Read the whole book (once, see readBook) into a BookIndex. */
export async function scanBookIndex(book: Book, language: string, onProgress?: (fraction: number) => void, splitting = 0): Promise<BookIndex> {
  return indexOfRead(await readBook(book, language, splitting, onProgress));
}

/** How often each word comes up from a section on to the end of the book (story VT3, Most frequent). */
export function countsFrom(index: Pick<BookIndex, 'sections'>, sectionIndex: number): Map<string, number> {
  const counts = new Map<string, number>();
  for (const section of index.sections.slice(Math.max(0, sectionIndex))) for (const [word, n] of section) counts.set(word, (counts.get(word) ?? 0) + n);
  return counts;
}

/**
 * The words met in the book's sentences that hold the text (story VT5), by key. Found by the search fold (case,
 * accents on Latin letters, Arabic vowel marks set aside, see src/text/word-key.ts); a language written without spaces is matched inside words too, as every language is.
 */
export function wordsInSentencesWith(index: Pick<BookIndex, 'sentences'>, query: string, language: string): Set<string> {
  const found = new Set<string>();
  const wanted = searchFold(query, language);
  if (!wanted) return found;
  for (const sentence of index.sentences) if (sentence.folded.includes(wanted)) for (const key of sentence.keys) found.add(key);
  return found;
}

/** Up to `max` distinct sentences of the book that contain the word (a word key, as scanBookWords returns). */
export function findExamples(book: Book, language: string, word: string, max: number, signal?: AbortSignal): Promise<string[]> {
  const target = normalizeWord(word, language);
  return findExamplesWhere(book, language, (key) => key === target, max, signal);
}

/** Up to `max` distinct sentences of the book with a word whose key matches. */
export async function findExamplesWhere(
  book: Book,
  language: string,
  matches: (key: string) => boolean,
  max: number,
  signal?: AbortSignal,
): Promise<string[]> {
  const examples: string[] = [];
  for (let i = 0; i < book.sectionCount && examples.length < max; i++) {
    if (signal?.aborted) break;
    const blocks = await book.textBlocks(i).catch(() => []);
    for (const block of blocks) {
      if (!wordsOf(block, language).some(matches)) continue;
      for (const sentence of splitSentences(block, language)) {
        const words = wordsOf(sentence, language);
        if (words.length >= MIN_EXAMPLE_WORDS && words.some(matches) && !examples.includes(sentence)) {
          examples.push(sentence);
          if (examples.length >= max) return examples;
        }
      }
    }
  }
  return examples;
}

/** A word's example sentence and the section it is in. */
export interface SectionExample {
  section: number;
  sentence: string;
}

/**
 * The first example sentence (see findExamples) of each word in each section of the book, by word key, the sections
 * in reading order, read in one pass: a card takes the one from the pages the reader has read (card-sentence.ts). A
 * sentence where the word stands only in a name ("Nick Casi Decapitado") is no example of it: it goes into `inNames`
 * instead, when given, for a word with no other sentence (Ane, 10 Dec: el Apagador, always with a capital, was said to
 * be nowhere in the book). Stops early, with what it
 * found so far, when aborted. A section that can't be read is tried once more, then passed over and its index put in
 * `unread` (Ane, 10 Dec: a word met in other chapters was said to be nowhere in the book).
 */
export async function examplesBySection(book: Book, language: string, signal?: AbortSignal, unread?: number[], inNames?: Map<string, SectionExample[]>): Promise<Map<string, SectionExample[]>> {
  const examples = new Map<string, SectionExample[]>();
  // In slices: a section already read comes back at once, so the whole book was read in one task, 1.9 s at 4x slower
  // on the full-size book, and the press that asked for it (Practice's Start) showed nothing until it ended (18 Dec).
  const pause = slicePauses();
  for (let i = 0; i < book.sectionCount; i++) {
    if (signal?.aborted) break;
    const blocks = await book
      .textBlocks(i)
      .catch(() => book.textBlocks(i))
      .catch(() => {
        unread?.push(i);
        return [];
      });
    const story = storyBlocksOf(book, i, blocks);
    for (const [at, block] of blocks.entries()) {
      // Not an entry of the book's glossary or index (R22), nor its title page, front matter or licence (story-blocks.ts):
      // a word's example is a sentence of the story.
      if (!story[at] || isListLike(block)) continue;
      for (const sentence of splitSentences(block, language)) {
        // Only whole sentences of running text: no contents line, heading or piece cut short (fix story S7).
        if (!isGoodExample(sentence, language)) continue;
        const example = tidyExample(sentence);
        for (const [word, use] of keysOfSentence(sentence, language)) {
          const into = use.onlyInNames ? inNames : examples;
          if (!into) continue;
          const found = into.get(word);
          if (!found) into.set(word, [{ section: i, sentence: example }]);
          else if (found.at(-1)!.section !== i) found.push({ section: i, sentence: example });
        }
      }
      await pause();
    }
  }
  return examples;
}
