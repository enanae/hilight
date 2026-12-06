/**
 * The sorting pile's view of a book (story SP3): every word met in the pages already read, how many times, how many
 * times it comes again further on, and how often in the next pages. Counted from the book's own text, so that it
 * works for a book read before the reading record existed. Little words (de, la, och) are counted too, in every
 * language: met so often, they come first, and a reader can give them a level early on (Ane, 4 Dec).
 */
import { isForeignBlock } from '../text/foreign-blocks';
import { isVocabulary, tokenize, wordKey, type Token } from '../text/tokenizer';
import type { Book } from '../types';

/** One section's vocabulary in reading order: each word's key and where it ends in the section's text. */
export interface SectionWords {
  keys: string[];
  ends: number[];
  length: number;
}

/** Where the reader is: a section, and how far through its text (0 to 1). */
export interface PilePlace {
  sectionIndex: number;
  fraction: number;
}

/** A word's counts around the reader's place. */
export interface Around {
  /** Times met before the place: in the pages read. */
  met: number;
  /** Times it comes after the place, to the book's end. */
  ahead: number;
  /** Times it comes in the next pages: the rest of this section and the whole of the next. */
  soon: number;
}

/** One section's words, from its blocks of text. */
export function sectionWords(blocks: readonly string[], language: string): SectionWords {
  const keys: string[] = [];
  const ends: number[] = [];
  let offset = 0;
  for (const block of blocks) {
    let position = offset;
    // A block in another language (an English preface, Gutenberg's credits) is not the book's words to sort.
    const foreign = isForeignBlock(block, language);
    const tokens = tokenize(block, language);
    let inBrackets = 0;
    tokens.forEach((token, i) => {
      position += token.text.length;
      if (!token.isWord) inBrackets = Math.max(0, inBrackets + count(token.text, OPEN) - count(token.text, CLOSE));
      if (foreign || !isVocabulary(token) || notAWordToSort(token, tokens[i + 1], inBrackets > 0, language)) return;
      const key = wordKey(token, language);
      keys.push(key);
      ends.push(position);
    });
    offset += block.length;
  }
  return { keys, ends, length: offset };
}

const OPEN = /[（(]/gu;
const CLOSE = /[）)]/gu;
const count = (text: string, re: RegExp) => text.match(re)?.length ?? 0;
const LETTER = /^\p{L}$/u;
const KANA = /^[\p{Script=Hiragana}\p{Script=Katakana}ー]+$/u;
const DASHES = /^[ー〜～―‐-]+$/u;

/**
 * Pieces of text a reader should not be asked about (live round, 5 Dec): an initial or an abbreviation's letter ("S. M.",
 * "D.", a glossary's "m."), a Japanese reading printed in brackets after its word (倒（さかさま）), a run of dashes (ーー).
 */
function notAWordToSort(token: Token, next: Token | undefined, inBrackets: boolean, language: string): boolean {
  if (DASHES.test(token.text)) return true;
  if (LETTER.test(token.text) && next?.text.startsWith('.') && !NO_SPACES.has(language.split('-')[0] ?? '')) return true;
  return inBrackets && language.startsWith('ja') && KANA.test(token.text);
}

/** Languages written without spaces, where one character is a word and a full stop is not "." */
const NO_SPACES = new Set(['ja', 'zh', 'th']);

/** Every word's counts around the place, given the book's sections in order. */
export function countsAround(sections: readonly SectionWords[], place: PilePlace): Map<string, Around> {
  const counts = new Map<string, Around>();
  const get = (key: string) => counts.get(key) ?? counts.set(key, { met: 0, ahead: 0, soon: 0 }).get(key)!;
  sections.forEach((section, index) => {
    const cut = index === place.sectionIndex ? place.fraction * section.length : index < place.sectionIndex ? Infinity : -Infinity;
    const next = index === place.sectionIndex + 1;
    section.keys.forEach((key, i) => {
      const counted = get(key);
      if (section.ends[i]! <= cut) counted.met += 1;
      else {
        counted.ahead += 1;
        if (index === place.sectionIndex || next) counted.soon += 1;
      }
    });
  });
  return counts;
}

/** Per book, language and word splitting: its sections' words, read once. */
const read = new WeakMap<Book, Map<string, Promise<SectionWords[]>>>();

/** The book's sections' words, read once per book, language and word splitting. Sections that fail to load count as empty. */
export function bookSections(book: Book, language: string, splitting: number): Promise<SectionWords[]> {
  const key = `${language}\n${splitting}`;
  const forBook = read.get(book) ?? new Map<string, Promise<SectionWords[]>>();
  read.set(book, forBook);
  const known = forBook.get(key);
  if (known) return known;
  const reading = (async () => {
    const sections: SectionWords[] = [];
    for (let i = 0; i < book.sectionCount; i++) sections.push(sectionWords(await book.textBlocks(i).catch(() => []), language));
    return sections;
  })();
  forBook.set(key, reading);
  reading.catch(() => forBook.delete(key));
  return reading;
}

/** The words after the place, in reading order: the rest of its section, then the whole of the next (SF1). */
export function wordsAfter(sections: readonly SectionWords[], place: PilePlace): string[] {
  const words: string[] = [];
  for (const index of [place.sectionIndex, place.sectionIndex + 1]) {
    const section = sections[index];
    if (!section) continue;
    const cut = index === place.sectionIndex ? place.fraction * section.length : -Infinity;
    section.keys.forEach((key, i) => {
      if (section.ends[i]! > cut) words.push(key);
    });
  }
  return words;
}
