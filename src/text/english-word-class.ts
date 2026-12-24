/**
 * The class of an English word in its sentence: "spoke" is a verb in "she spoke to us" and a noun in "a broken spoke".
 * An English book read in English has no translation to choose a word's definition, and the word before it tells the
 * class of only two words in three that can be several (class-in-sentence.ts). In 444 words of news, a third of the
 * misleading definitions were of the wrong class (23 Dec 2026).
 *
 * The words from the start of the sentence are read in turn. Each one's clues (its own classes, the classes chosen for
 * the two words before it, those the next two can have, the words beside it) are looked up in a table made by
 * tools/build-english-word-class.py, whose `clues` are written here again: a change to one is a change to both.
 */
import { wordLists } from './word-lists';

const NOUN = 'N';
const NAME = 'P';
/** The classes a reader looks words up by, as sense-fit.ts names them; the others (articles, pronouns...) are left to other rules. */
const CLASS_OF: Readonly<Record<string, string>> = { [NOUN]: 'noun', [NAME]: 'proper noun', V: 'verb', J: 'adjective', R: 'adverb' };
/** Every class, in the order the table was made with: the first of two as likely is chosen. */
const LETTERS = [...'CDIJMNOPRTUVX'];
/** What stands beside a word at either end of its sentence. */
const EDGE = '-';

/**
 * The words and signs of a text, cut as the table's sentences were: "don't" in "do" and "n't", "cannot" in "can" and "not", "bank's" in "bank" and
 * "'s".
 */
const PIECES = /\p{N}[\p{N}.,]*(?<![.,])|\p{L}+(?=n'\p{L})|can(?=not(?!\p{L}))|n't(?!\p{L})|'(?:s|re|ve|ll|d|m)(?!\p{L})|[\p{L}\p{M}]+|[^\s\p{L}\p{N}]/giu;
const piecesOf = (text: string): string[] => text.replace(/’/gu, "'").match(PIECES) ?? [];

/** The table: lines of a key, a tab and what it says, in the order of the keys. */
class Table {
  constructor(private readonly text: string) {}

  /** What the key's line says; '' when it has none. The lines are halved until it is found, so nothing is read ahead. */
  read(key: string): string {
    let from = 0;
    let to = this.text.length;
    while (from < to) {
      const start = this.text.lastIndexOf('\n', ((from + to) >> 1) - 1) + 1;
      const tab = this.text.indexOf('\t', start);
      const end = this.text.indexOf('\n', start);
      const found = this.text.slice(start, tab);
      if (found === key) return this.text.slice(tab + 1, end);
      if (found < key) from = end + 1;
      else to = start;
    }
    return '';
  }

  /** The classes the word was counted in, a letter each; '!' before the one of a word that hardly has another. */
  classesOf(word: string): string {
    return this.read(`=${word.toLowerCase()}`);
  }
}

const tables = wordLists(import.meta.glob('./word-class/*.txt', { query: '?raw', import: 'default' }), (text) => new Table(text));

/** Reads the language's table once; nothing for a language without one. Never rejects. */
export const loadWordClasses = async (language: string): Promise<void> => void (await tables.load(language));

/** For tests: use this table for the language; null forgets it. */
export const useWordClasses = (language: string, text: string | null): void => tables.set(language, text === null ? null : new Table(text));

function shape(piece: string): string {
  if (/^\p{N}/u.test(piece)) return '9';
  if (!/^\p{Lu}/u.test(piece)) return 'a';
  return piece.length > 1 && piece === piece.toUpperCase() ? 'AA' : 'Aa';
}

/** What is known of a word without its sentence: its classes, else its shape and last letters. */
function kind(table: Table, piece: string | undefined): string {
  if (piece === undefined) return EDGE;
  const word = piece.toLowerCase();
  return table.classesOf(word).replace('!', '') || `?${shape(piece)}${word.length > 3 ? word.slice(-2) : ''}`;
}

/** The clues to the class of the word at `i`, after words of the classes `before` (the nearest) and `earlier`. */
function clues(table: Table, pieces: readonly string[], i: number, before: string, earlier: string): string[] {
  const piece = pieces[i]!;
  const word = piece.toLowerCase();
  const own = kind(table, piece);
  const following = kind(table, pieces[i + 1]);
  const last = pieces[i - 1]?.toLowerCase() ?? EDGE;
  const next = pieces[i + 1]?.toLowerCase() ?? EDGE;
  const looks = shape(piece) + (i === 0 ? '^' : '');
  const shapeOf = (at: number) => (pieces[at] === undefined ? EDGE : shape(pieces[at]));
  const found = [
    `k ${own}`, `p ${before} ${own}`, `q ${earlier}${before} ${own}`, `n ${following} ${own}`,
    `m ${following} ${kind(table, pieces[i + 2])} ${own}`, `b ${before} ${following} ${own}`,
    `l ${last} ${own}`, `a ${next} ${own}`, `L ${last}`, `A ${next}`, `P ${before}`, `s ${looks} ${before}`,
    `S ${looks} ${shapeOf(i + 1)} ${shapeOf(i - 1)}`,
  ];
  if (table.classesOf(word)) return [...found, `w ${word}`, `v ${before} ${word}`];
  return [...found, `3 ${word.slice(-3)}`, `2 ${word.slice(-2)}`, `4 ${word.slice(-4)}`, `e ${before} ${word.slice(-2)}`];
}

/** How well the word at `i` fits each class: the weights of its clues, added up. */
function scores(table: Table, found: readonly string[]): Map<string, number> {
  const sums = new Map(LETTERS.map((letter) => [letter, 0]));
  for (const clue of found) {
    for (const weight of table.read(clue).split(' ')) {
      const letter = weight[0];
      if (letter) sums.set(letter, sums.get(letter)! + Number(weight.slice(1)));
    }
  }
  return sums;
}

const bestOf = (sums: Map<string, number>): string => [...sums].reduce((best, each) => (each[1] > best[1] ? each : best))[0];

/**
 * The class of `word` between `before` and `after`, the rest of its sentence; undefined for a word that is no noun,
 * verb, adjective or adverb there, for one with a hyphen, and while the language's table is not read. A name made of
 * an ordinary word ("All Souls' Day") has that word's class, since its definition is the one that helps.
 */
export function wordClassInSentence(before: string, language: string, word: string, after: string): string | undefined {
  const table = tables.ask(language);
  if (!table || /-/u.test(word) || /-$/u.test(before) || /^-/u.test(after)) return undefined;
  const at = piecesOf(before).length;
  const pieces = [...piecesOf(before), ...piecesOf(word + after)];
  if (at >= pieces.length) return undefined;
  let earlier = EDGE;
  let nearest = EDGE;
  for (let i = 0; ; i++) {
    const known = table.classesOf(pieces[i]!);
    const sums = known.startsWith('!') ? null : scores(table, clues(table, pieces, i, nearest, earlier));
    const chosen = sums ? bestOf(sums) : known[1]!;
    if (i === at) return CLASS_OF[chosen === NAME ? ordinaryClass(known, sums) : chosen];
    [earlier, nearest] = [nearest, chosen];
  }
}

/** The class of a name's word: the likeliest of the word's own classes, or a name where it is no word of the language's. */
function ordinaryClass(known: string, sums: Map<string, number> | null): string {
  const ordinary = [...known].filter((letter) => letter !== NAME && CLASS_OF[letter] !== undefined);
  if (!sums || ordinary.length === 0) return NAME;
  return bestOf(new Map(ordinary.map((letter) => [letter, sums.get(letter)!])));
}
