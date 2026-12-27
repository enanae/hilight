/**
 * A word's example sentences in the open book, one for each chapter that has one: a card takes the one from the pages
 * the reader has read (app/card-sentence.ts). Found through the book's one read (book-read.ts), so that only the
 * paragraphs that hold the word are looked at, and in each chapter only until every form of the word has its sentence:
 * a card costs what its word costs, whatever the book's length.
 */
import { slicePauses } from '../reader/slices';
import { storyBlocksOf } from '../reader/story-blocks';
import { keysOfExample, tidyExample } from '../text/examples';
import { isListLike, splitSentences } from '../text/tokenizer';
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
  /** Whether every section could be read (Ane, 10 Dec: a word met in other chapters was said to be nowhere in the book). */
  whole: boolean;
}

/** The examples of the words `matches` takes: a word's own key and its forms'. */
export async function examplesInBook(text: BookText, matches: (key: string) => boolean): Promise<WordExamples> {
  const { book, language } = text;
  const read = await readBook(text);
  const pause = slicePauses();
  const chosen = await read.wordsWhere(matches, pause);
  const found: WordExamples = { examples: new Map(), lastResort: new Map(), whole: read.unread.size === 0 };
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
      // Not an entry of the book's glossary or index (R22), nor its title page, front matter or licence (story-blocks.ts):
      // a word's example is a sentence of the story.
      if (!story[block] || isListLike(blocks[block]!) || !places.some((place) => wanted.has(place.word))) continue;
      addExamples(blocks[block]!, index, language, wanted, found);
      if (wanted.size === 0) break;
      await pause();
    }
  }
  return found;
}

/** Add the block's examples of the forms still wanted in this section; a form with an example is wanted no more. */
function addExamples(block: string, section: number, language: string, wanted: Set<string>, found: WordExamples): void {
  for (const sentence of splitSentences(block, language)) {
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
