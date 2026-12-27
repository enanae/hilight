/**
 * A word's example sentences in the open book, one for each chapter that has one: a card takes the one from the pages
 * the reader has read (app/card-sentence.ts). Found through the book's one read (book-read.ts), so that only the
 * paragraphs that hold the word are looked at, and in each chapter only until every form of the word has its sentence:
 * a card costs what its word costs, whatever the book's length.
 */
import { slicePauses } from '../reader/slices';
import { storyBlocksOf } from '../reader/story-blocks';
import { keysOfExample, tidyExample } from '../text/examples';
import { isListLike, sentenceBounds } from '../text/tokenizer';
import type { WordPlace } from './book-read';
import { readBook, type BookText } from './book-scan';

/** A word's example sentence and the section it is in. */
export interface SectionExample {
  section: number;
  sentence: string;
}

/** Each form of a word, by word key, with its first example in each section, the sections in reading order. */
export type FormExamples = Map<string, SectionExample[]>;

export interface WordExamples {
  examples: FormExamples;
  /**
   * All there is for a word with no better sentence: those where the form stands only in a name ("Nick Casi
   * Decapitado"; Ane, 10 Dec: el Apagador, always with a capital, was said to be nowhere in the book), and those of only
   * two words ("Estoy cantando.").
   */
  lastResort: FormExamples;
  /**
   * The line a form stands in, for a word that is in no sentence at all: a heading, a chapter's title, a line under it
   * ("المستوى 1", Ane, 27 Dec 2026: the card said the book had no sentence with a word the reader had just met there).
   * One outside the story (its title page, contents, glossary or licence) only when the story has the word nowhere.
   */
  lines: FormExamples;
  /** Whether every section could be read (Ane, 10 Dec: a word met in other chapters was said to be nowhere in the book). */
  whole: boolean;
}

/** The examples of the words `matches` takes: a word's own key and its forms'. */
export async function examplesInBook(text: BookText, matches: (key: string) => boolean): Promise<WordExamples> {
  const { book, language } = text;
  const read = await readBook(text);
  const pause = slicePauses();
  const chosen = await read.wordsWhere(matches, pause);
  const found: WordExamples = { examples: new Map(), lastResort: new Map(), lines: new Map(), whole: read.unread.size === 0 };
  const outsideStory: FormExamples = new Map();
  for (const [index, section] of read.sections.entries()) {
    const holding = section.blocksHolding(chosen);
    if (holding.length === 0) continue;
    const blocks = await book.textBlocks(index).catch(() => null);
    if (!blocks) {
      found.whole = false;
      continue;
    }
    const story = storyBlocksOf(book, index, blocks);
    const wanted = new Set(holding.flatMap(({ places }) => places.map((place) => place.word)));
    for (const { block, places } of holding) {
      const looked = places.filter((place) => wanted.has(place.word));
      if (looked.length === 0) continue;
      const paragraph = blocks[block]!;
      // Not an entry of the book's glossary or index (R22), nor its title page, front matter or licence (story-blocks.ts):
      // a word's example is a sentence of the story.
      const inStory = story[block]! && !isListLike(paragraph);
      const bounds = sentenceBounds(paragraph, language);
      addLines(paragraph, bounds, index, looked, inStory ? found.lines : outsideStory);
      if (!inStory) continue;
      addExamples(bounds.map(({ start, end }) => paragraph.slice(start, end)), index, language, wanted, found);
      if (wanted.size === 0) break;
      await pause();
    }
  }
  const inStory = found.examples.size + found.lastResort.size + found.lines.size > 0;
  return inStory ? found : { ...found, lines: outsideStory };
}

/**
 * Add the line each of the places stands in. Taken from the place itself, not by splitting the line into words again,
 * so that no word the book has is missed.
 */
function addLines(block: string, bounds: readonly { start: number; end: number }[], section: number, places: readonly WordPlace[], lines: FormExamples): void {
  for (const { word, start } of places) {
    const bound = bounds.find((b) => start >= b.start && start < b.end);
    if (bound) addFirst(lines, word, { section, sentence: tidyExample(block.slice(bound.start, bound.end)) });
  }
}

/** Add the block's examples of the forms still wanted in this section; a form with an example is wanted no more. */
function addExamples(sentences: readonly string[], section: number, language: string, wanted: Set<string>, found: WordExamples): void {
  for (const sentence of sentences) {
    // Only whole sentences of running text: no contents line, heading or piece cut short (fix story S7).
    const example = keysOfExample(sentence, language);
    if (!example) continue;
    for (const [word, use] of example.keys) {
      if (!wanted.has(word)) continue;
      const good = example.quality === 'good' && !use.onlyInNames;
      addFirst(good ? found.examples : found.lastResort, word, { section, sentence: tidyExample(sentence) });
      if (good) wanted.delete(word);
    }
    if (wanted.size === 0) return;
  }
}

/** Keep the example unless the word has one from its section already. */
function addFirst(examples: FormExamples, word: string, example: SectionExample): void {
  const found = examples.get(word);
  if (!found) examples.set(word, [example]);
  else if (found.at(-1)!.section !== example.section) found.push(example);
}
