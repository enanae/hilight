/**
 * A phrase's "Also seen" (story R12): the other shapes of the phrase met in the open book, each with where it was
 * first met. A shape is a partial match of the phrase (chunks.ts): two or more of its content words, in its order,
 * with only grammar words between them. A shape the reader kept as the same expression (a variant, variants.ts) is
 * listed too, so that it can be let go again. The phrase's own words, in its own order, are not another shape.
 */
import { tokenizeBlock } from '../text/book-text';
import { wordKey, type Token } from '../text/tokenizer';
import type { Book } from '../types';
import { chunkPatterns, findMarks, formsKey } from './chunks';
import type { SavedPhrase } from './db';

/** One shape of the phrase met in the book. */
export interface SeenShape {
  /** As printed, from its first word matched to its last. */
  text: string;
  /** Its words' saved forms (the words matched, not the grammar words between them). */
  words: string[];
  /** Their dictionary forms, joined by a space: the key a variant is kept under. */
  key: string;
  /** The section it was first met in. */
  sectionIndex: number;
  /** The sentence it was met in (its block, when the block is one sentence or no sentence is found). */
  sentence: string;
}

/** At most this many shapes are listed. */
export const MAX_SHAPES = 8;

/**
 * The other shapes of `row` in the book, in the order met, each once. `formOf` gives a word's dictionary form as the
 * page's chunks are drawn with. Stops early, with what it found, when aborted.
 */
export async function shapesInBook(
  book: Book,
  language: string,
  row: SavedPhrase,
  formOf: (word: string) => string,
  signal?: AbortSignal,
): Promise<SeenShape[]> {
  // The phrase alone, without its variants, so that a kept variant is found as the partial match it was.
  const { variants: _variants, ...bare } = row;
  const patterns = chunkPatterns([bare], formOf, language);
  if (!patterns) return [];
  const found = new Map<string, SeenShape>();
  for (let i = 0; i < book.sectionCount && found.size < MAX_SHAPES; i++) {
    if (signal?.aborted) break;
    const blocks = await book.textBlocks(i).catch(() => [] as string[]);
    for (const block of blocks) {
      for (const shape of shapesInBlock(block, language, patterns, i)) {
        if (!found.has(shape.key)) found.set(shape.key, shape);
        if (found.size >= MAX_SHAPES) break;
      }
    }
  }
  return [...found.values()];
}

/** The partial matches of the patterns' one phrase in one block of text. */
function shapesInBlock(block: string, language: string, patterns: NonNullable<ReturnType<typeof chunkPatterns>>, sectionIndex: number): SeenShape[] {
  const tokens = tokenizeBlock(block, language);
  // Where each token starts in the block: the tokens cover the text exactly.
  const starts: number[] = [];
  let at = 0;
  for (const token of tokens) {
    starts.push(at);
    at += token.text.length;
  }
  const wordAt: number[] = [];
  tokens.forEach((token, i) => {
    if (token.isWord) wordAt.push(i);
  });
  const words = wordAt.map((i) => wordKey(tokens[i]!, language));
  const forms = words.map((word) => patterns.formOf(word));
  const grammar = wordAt.map((i, k) => tokens[i]!.isGrammar === true || patterns.isGrammar(words[k]!, forms[k]!));
  const { partials } = findMarks(words, patterns, grammar, forms);
  return partials.map(({ start, end, matched, key }) => {
    const from = starts[wordAt[start]!]!;
    const last: Token = tokens[wordAt[end]!]!;
    const to = starts[wordAt[end]!]! + last.text.length;
    return { text: block.slice(from, to), words: matched.map((m) => words[m]!), key, sectionIndex, sentence: sentenceIn(block, from, to) };
  });
}

/** The sentence of the block holding the text from `from` to `to`: cut at the sentence ends around it. */
function sentenceIn(block: string, from: number, to: number): string {
  const before = block.slice(0, from);
  const startAt = Math.max(before.lastIndexOf('. '), before.lastIndexOf('! '), before.lastIndexOf('? '));
  const rest = block.slice(to);
  const ends = [rest.indexOf('. '), rest.indexOf('! '), rest.indexOf('? ')].filter((n) => n >= 0);
  const endAt = ends.length > 0 ? to + Math.min(...ends) + 1 : block.length;
  return block.slice(startAt < 0 ? 0 : startAt + 2, endAt).trim();
}

/** Whether a shape is kept as the same expression as the phrase. */
export function isKept(row: SavedPhrase | null, shape: Pick<SeenShape, 'key'>): boolean {
  return row?.variants?.some((variant) => formsKey(variant.forms) === shape.key) ?? false;
}
