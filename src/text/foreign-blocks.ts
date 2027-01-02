/**
 * Text in a book that is not in the book's language: Project Gutenberg's English credits ("Produced by…"), a
 * publisher's advertisements, an English glossary. Mark the rest known leaves such a block alone, so that it does
 * not mark "produced", "by" and "company" as known words of a Japanese or French book (live round, 4 Dec).
 */
import { descriptionOf } from '../languages/all';
import { primaryLanguage } from './word-key';

/** Fewer words than this say too little about a block's language. */
const MIN_WORDS = 4;
/** Share of a block's words that are English little words for it to count as English. */
const ENGLISH_SHARE = 0.12;
/** English little words that are not words of the other Latin-script languages (unlike in, is, of, for, by, was). */
const ONLY_ENGLISH = new Set(
  'the and with this that these those which are you your from have been were would should could their there what'.split(' '),
);

/**
 * Whether a block may be English at all: it holds one of those words, or names Gutenberg. Most blocks of a book hold
 * none, and are told apart without counting their words, as every paragraph of a book is asked about.
 */
const MAY_BE_ENGLISH = new RegExp(`(?<![a-z])(?:${[...ONLY_ENGLISH].join('|')})(?![a-z])|gutenberg`, 'i');

const WORD = /[\p{L}\p{M}'’]+/gu;
/** Project Gutenberg by name or address, never Johannes Gutenberg in a German book about printing. */
const GUTENBERG = /project gutenberg|gutenberg\.org/iu;

/** The most words a line of Project Gutenberg's own has (its longest, the title line, has about 20). */
const GUTENBERG_LINE_WORDS = 40;


const LETTER = /\p{L}/u;
const LATIN_LETTER = /(?=\p{Script=Latin})\p{L}/u;
const OTHER_LETTER = /(?!\p{Script=Latin})\p{L}/u;

/**
 * Whether a block of text is in another language than the book's. A book in another script (Japanese, Korean,
 * Arabic...) has a block of Latin letters only as foreign; a book in Latin letters, a block with no Latin letter, and
 * one other than English, a block whose little words are mostly English ones.
 */
export function isForeignBlock(text: string, language: string): boolean {
  const code = primaryLanguage(language);
  const alphabet = descriptionOf(code)?.writing?.alphabet;
  if (alphabet !== undefined && alphabet !== 'Latin') return LETTER.test(text) && !OTHER_LETTER.test(text);
  // A book in Latin letters: a block with letters and none of them Latin is in another script, so another language
  // (red team 21 Dec, F4: a Chinese, Arabic or Korean chapter of a book labelled English was sorted and marked as English).
  if (code !== '' && !LATIN_LETTER.test(text) && LETTER.test(text)) return true;
  return code !== 'en' && readsAsEnglish(text);
}

/** Whether a text reads as English: by its little words, which are told from four words on, or as Project Gutenberg's own. */
export function readsAsEnglish(text: string): boolean {
  // Project Gutenberg's own lines around a book (its title line, "*** START OF THE PROJECT GUTENBERG EBOOK …",
  // "Other information and formats: www.gutenberg.org…") are always English, but have too few little words to tell.
  // A long block naming Gutenberg is one of them (its licence) only if it reads as English at all: otherwise it is the
  // book's text that they ran into (subtitles with no pause, a PDF page with no paragraph breaks), whose words stay the
  // book's (red-team walk, 22 Dec 2026).
  if (!MAY_BE_ENGLISH.test(text)) return false;
  const words = text.match(WORD) ?? [];
  const english = words.filter((word) => ONLY_ENGLISH.has(word.toLowerCase())).length;
  if (GUTENBERG.test(text) && (words.length <= GUTENBERG_LINE_WORDS || english / words.length >= ENGLISH_SHARE / 2)) return true;
  // Little words of English that no other language here shares: a block full of them is English.
  if (words.length < MIN_WORDS) return false;
  return english >= 2 && english / words.length >= ENGLISH_SHARE;
}

