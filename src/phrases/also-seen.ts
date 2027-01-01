/**
 * A phrase's "Also seen" (story R12): the other shapes of the phrase met in the open book, each with where it was
 * first met. A shape is a partial match of the phrase (chunks.ts): two or more of its content words, in its order,
 * with only grammar words between them. A shape the reader kept as the same expression (a variant, variants.ts) is
 * listed too, so that it can be let go again. The phrase's own words, in its own order, are not another shape.
 */
import { tokenizeBlock } from '../text/book-text';
import { sentenceBounds, wordKey, type Token } from '../text/tokenizer';
import { stopsAfterWords } from '../text/sentence-stops';
import type { Book } from '../types';
import type { WordPlace } from '../vocab/book-read';
import { readBook, type BookText } from '../vocab/book-scan';
import { chunkPatterns, findMarks, formsKey, isSavedPattern, mayBePartOf, mayStart, savedOnly } from './chunks';
import { loadPatterns, patternsIn, type PatternWord } from './grammar-patterns';
import type { SavedPhrase } from './db';
import type { SentencePiece } from '../translate/marked';
import { slicePauses } from '../reader/slices';
import { storyBlocksOf } from '../reader/story-blocks';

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
 * page's chunks are drawn with. Only the paragraphs that hold one of the phrase's words are looked at, found in the
 * book's one read (book-read.ts), and the browser gets a turn every few milliseconds (slicePauses). Stops early, with
 * what it found, when aborted.
 */
export async function shapesInBook(
  text: BookText,
  row: SavedPhrase,
  formOf: (word: string) => string,
  signal?: AbortSignal,
): Promise<SeenShape[]> {
  const { book, language } = text;
  // The phrase alone, without its variants, so that a kept variant is found as the partial match it was.
  const { variants: _variants, ...bare } = row;
  const patterns = chunkPatterns([bare], formOf, language);
  if (!patterns) return [];
  const found = new Map<string, SeenShape>();
  const read = await readBook(text);
  const pause = slicePauses();
  const chosen = await read.wordsWhere((word) => mayBePartOf(patterns, word), pause);
  for (const [i, section] of read.sections.entries()) {
    if (signal?.aborted) break;
    const holding = section.blocksHolding(chosen);
    if (holding.length === 0) continue;
    const blocks = await book.textBlocks(i).catch(() => [] as string[]);
    const story = storyBlocksOf(book, i, blocks);
    for (const { block: at } of holding) {
      if (!story[at]) continue;
      for (const shape of shapesInBlock(blocks[at]!, language, patterns, i)) {
        if (!found.has(shape.key)) found.set(shape.key, shape);
        if (found.size >= MAX_SHAPES) return [...found.values()];
      }
      await pause();
      if (signal?.aborted) return [...found.values()];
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
  const { partials } = findMarks(words, patterns, grammar, forms, true, stopsAfterWords(tokens));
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

/** One place the phrase is in the book: its sentence, with where the phrase starts and ends in it. */
export interface PhrasePlace {
  sectionIndex: number;
  /** The sentence, trimmed. */
  sentence: string;
  /** Where the phrase is in the sentence, from its first word to its last, as printed. */
  start: number;
  end: number;
  /** The phrase's first word's key there (wordKey), and how many words with that key come before it in its section: where Open in book goes, as for a word's sentence. */
  word: string;
  nth: number;
  /** Where the phrase starts in the book's text, 0 (the start) to 1 (the end). */
  at: number;
}

/** Places already found, per book: a phrase opened again shows its count and its sentences at once. */
const found = new WeakMap<Book, Map<string, PhrasePlace[]>>();

/** The key the places are kept under: how the book is split into words, the phrase, and the variants kept with it, which are looked for too. */
function placesKey({ language, splitting }: BookText, row: SavedPhrase): string {
  return `${language}|${splitting}|${row.id}|${(row.variants ?? []).map((v) => formsKey(v.forms)).join(',')}`;
}

/** The places found before for this phrase in this book, or null. */
export function placesBefore(text: BookText, row: SavedPhrase): readonly PhrasePlace[] | null {
  return found.get(text.book)?.get(placesKey(text, row)) ?? null;
}

/** A count made before for this phrase in this book, or null. */
export function countedBefore(text: BookText, row: SavedPhrase): number | null {
  return placesBefore(text, row)?.length ?? null;
}

/**
 * Every place the phrase is in the book (Ane, 10 Dec: "see all 44 instances of it"): every place it is marked on the
 * page, in any of its forms ("llena de" finds "lleno de", by the dictionary forms the page's phrases are found with)
 * and its kept variants. Not its partial matches, which the page only suggests. The phrase panel's count and the
 * phrase page's Context are both this list, so the two always agree. Only the paragraphs that hold a word the phrase can
 * start with are looked at, found in the book's one read (book-read.ts), with a turn for the page every few
 * milliseconds. Null when aborted.
 */
export async function placesInBook(
  text: BookText,
  row: SavedPhrase,
  formOf: (word: string) => string,
  signal?: AbortSignal,
  /** Whether formOf's answers are final (forms.ts settled): places found before the language's table is in use are not kept for later. */
  formsSettled = true,
  /** Every dictionary form a printed word may have, for a grammar pattern (forms.ts candidates). */
  candidates?: (printed: string) => readonly string[],
): Promise<readonly PhrasePlace[] | null> {
  const before = placesBefore(text, row);
  if (before !== null) return before;
  const { book, language } = text;
  // A saved grammar pattern is found by its language's rules, once they have arrived (grammar-patterns.ts).
  if (isSavedPattern(row)) await loadPatterns(language);
  const patterns = chunkPatterns([row], formOf, language, candidates);
  const places: PhrasePlace[] = [];
  if (patterns) {
    const read = await readBook(text);
    const pause = slicePauses();
    // A grammar pattern may start at any word: every paragraph is looked at.
    const chosen = await read.wordsWhere((word) => patterns.grammar !== undefined || mayStart(patterns, word), pause);
    const length = Math.max(1, read.sections.reduce((sum, section) => sum + section.length, 0));
    let sectionStart = 0;
    for (const [i, section] of read.sections.entries()) {
      const textBefore = sectionStart;
      sectionStart += section.length;
      if (signal?.aborted) return null;
      const holding = section.blocksHolding(chosen);
      if (holding.length === 0) continue;
      const blocks = await book.textBlocks(i).catch(() => [] as string[]);
      // A title page or a licence gives no sentence (story-blocks.ts).
      const story = storyBlocksOf(book, i, blocks);
      for (const { block, textStart, places: starts } of holding) {
        if (!story[block]) continue;
        places.push(...placesInBlock(blocks[block]!, language, patterns, i, starts).map(({ from, ...place }) => ({ ...place, at: Math.min(1, (textBefore + textStart + from) / length) })));
        await pause();
        if (signal?.aborted) return null;
      }
    }
  }
  if (!formsSettled) return places;
  if (!found.has(book)) found.set(book, new Map());
  found.get(book)!.set(placesKey(text, row), places);
  return places;
}

/** How many times the phrase is in the book: the number of its places (placesInBook). Null when aborted. */
export async function timesInBook(text: BookText, row: SavedPhrase, formOf: (word: string) => string, signal?: AbortSignal): Promise<number | null> {
  return (await placesInBook(text, row, formOf, signal))?.length ?? null;
}

/**
 * Where a saved grammar pattern is in a block's words, as the page draws it (chunks.ts chunkBlock): its first and last
 * word. A pattern's saved words are never words of a page, so it is not found as other phrases are (it was counted 0
 * times in every book).
 */
function grammarPlaces(page: readonly PatternWord[], grammar: NonNullable<NonNullable<ReturnType<typeof chunkPatterns>>['grammar']>): { start: number; end: number }[] {
  return patternsIn(page, savedOnly(grammar))
    .map((at) => ({ start: at.first, end: at.last }));
}

/** The places the patterns' phrase is found whole in one block of text. `mayStartAt`: where in it the words stand that a phrase can start with. */
function placesInBlock(block: string, language: string, patterns: NonNullable<ReturnType<typeof chunkPatterns>>, sectionIndex: number, mayStartAt: readonly WordPlace[]): (Omit<PhrasePlace, 'at'> & { from: number })[] {
  const tokens = tokenizeBlock(block, language);
  const wordAt: number[] = [];
  tokens.forEach((token, i) => {
    if (token.isWord) wordAt.push(i);
  });
  const words = wordAt.map((i) => wordKey(tokens[i]!, language));
  const forms = words.map((word) => patterns.formOf(word));
  // The words as the page reads them for a pattern (chunks.ts chunkBlock): printed, key and form, and the text before.
  const page = (): PatternWord[] =>
    wordAt.map((i, k) => ({
      printed: tokens[i]!.text,
      forms: patterns.formsForPatterns(words[k]!, tokens[i]!.text),
      before: k === 0 ? '' : tokens.slice(wordAt[k - 1]! + 1, i).map((token) => token.text).join(''),
    }));
  const chunks = patterns.grammar ? grammarPlaces(page(), patterns.grammar) : [];
  if (words.some((word) => mayStart(patterns, word))) {
    const grammar = wordAt.map((i, k) => tokens[i]!.isGrammar === true || patterns.isGrammar(words[k]!, forms[k]!));
    chunks.push(...findMarks(words, patterns, grammar, forms, true, stopsAfterWords(tokens)).chunks);
  }
  if (chunks.length === 0) return [];
  // Where each token starts in the block: the tokens cover the text exactly.
  const starts: number[] = [];
  let at = 0;
  for (const token of tokens) {
    starts.push(at);
    at += token.text.length;
  }
  const sentences = sentenceBounds(block, language);
  return chunks.map(({ start, end }) => {
    const from = starts[wordAt[start]!]!;
    const to = starts[wordAt[end]!]! + tokens[wordAt[end]!]!.text.length;
    const bound = sentences.find((b) => b.start <= from && to <= b.end) ?? { start: 0, end: block.length };
    const whole = block.slice(bound.start, bound.end);
    const lead = whole.length - whole.trimStart().length;
    return { from, sectionIndex, sentence: whole.trim(), start: from - bound.start - lead, end: to - bound.start - lead, word: words[start]!, nth: mayStartAt.find((place) => place.start === from)?.nth ?? 0 };
  });
}

/**
 * A sentence cut where a saved grammar pattern's own words are (pattern leftovers round, 17 Dec 2026: Practice marks
 * "volvió a" in a sentence, or blanks it, and leaves the reader's own verb). The words are read as placesInBook reads a
 * block, so a sentence found there is cut the same way. Every place of the pattern in the sentence is cut so. `own`: the
 * pattern's own words, which Practice marks or blanks. Null when the pattern is not in it, or its patterns have not arrived.
 */
export function patternPiecesIn(sentence: string, language: string, row: SavedPhrase, formOf: (word: string) => string, candidates?: (printed: string) => readonly string[]): SentencePiece[] | null {
  const saved = chunkPatterns([row], formOf, language, candidates);
  const patterns = saved?.grammar;
  if (!patterns) return null;
  const tokens = tokenizeBlock(sentence, language);
  const wordAt: number[] = [];
  tokens.forEach((token, i) => {
    if (token.isWord) wordAt.push(i);
  });
  const page: PatternWord[] = wordAt.map((i, k) => {
    const word = wordKey(tokens[i]!, language);
    return { printed: tokens[i]!.text, forms: saved.formsForPatterns(word, tokens[i]!.text), before: k === 0 ? '' : tokens.slice(wordAt[k - 1]! + 1, i).map((token) => token.text).join('') };
  });
  // Every place of it, not only the first: a second "ni … ni" left beside the blank gives the answer away (break test, 18 Dec 2026).
  const own = patternsIn(page, savedOnly(patterns)).flatMap((at) => at.own);
  if (own.length === 0) return null;
  const ownTokens = new Set(own.map((k) => wordAt[k]!));
  // The space between two own words is theirs: "volvió a" is one mark, and one blank.
  for (const k of own) {
    if (!own.includes(k + 1)) continue;
    const between = tokens.slice(wordAt[k]! + 1, wordAt[k + 1]!);
    if (between.every((token) => /^\s*$/u.test(token.text))) for (let i = wordAt[k]! + 1; i < wordAt[k + 1]!; i++) ownTokens.add(i);
  }
  const pieces: SentencePiece[] = [];
  for (const [i, token] of tokens.entries()) {
    const own = ownTokens.has(i);
    const last = pieces.at(-1);
    if (last && last.own === own) last.text += token.text;
    else pieces.push({ text: token.text, own });
  }
  return pieces;
}
