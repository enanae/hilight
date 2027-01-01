/**
 * The one place that decides which words of a book's block of text are the book's own words. Every reader of a
 * book's text (the page's highlights, the word list's counts, the share known, Sort, examples, Also seen, name
 * finding) splits a block with tokenizeBlock, so that what is not the book's text is left out everywhere at once:
 * not underlined, not counted, not saved, not offered in Sort or Practice (R16 W1, R17 F10, Sort first finding 4).
 *
 * Left out: a block in another language than the book's (Gutenberg's English credits, an English preface in a
 * French book), an initial ("S. M.", "J. R. Jiménez"), a footnote mark in brackets ([A]), the pieces of a web or
 * e-mail address (https, creativecommons, php), a run of dashes (ーー), and in Japanese a reading in brackets.
 * Such a word becomes a gap, as a number is.
 */
import { isForeignBlock } from './foreign-blocks';
import { tokenize, type Token } from './tokenizer';
import { descriptionOf } from '../languages/all';
import { writtenWithoutSpaces } from '../languages/writing';


const CAPITAL = /^\p{Lu}$/u;
const KANA = /^[\p{Script=Hiragana}\p{Script=Katakana}ー]+$/u;
const DASHES = /^[ー〜～―‐-]+$/u;
const OPEN = /[（(]/gu;
const CLOSE = /[）)]/gu;
/** A web or e-mail address: with a scheme, starting with www., or a name@host. */
const ADDRESS = /(?:\b[a-z][a-z0-9+.-]*:\/\/|\bwww\.)[^\s<>"«»]+|[\w.+-]+@[\w-]+(?:\.[\w-]+)+/giu;

/**
 * A Roman numeral of two letters or more in capitals, up to 39 (Capítulo II, Part XIV): a chapter's number, not a word
 * to learn (R18). One letter alone stays a word: English "I" is one.
 */
const ROMAN = /^(?=[IVX]{2})X{0,3}(?:IX|IV|V?I{0,3})$/u;

const count = (text: string, re: RegExp) => text.match(re)?.length ?? 0;
const gap = (token: Token): Token => ({ text: token.text, isWord: false });

/** The tokens of one block of a book's text (see tokenize), with what is not the book's text turned into gaps. */
export function tokenizeBlock(text: string, language: string): Token[] {
  const tokens = tokenize(text, language);
  if (isForeignBlock(text, language)) return tokens.map((token) => (token.isWord ? gap(token) : token));
  const readingsPrinted = descriptionOf(language)?.words?.afterDividing === 'leave out printed readings';
  // Without spaces one character can be a word, and "." is not a full stop.
  const spaced = !writtenWithoutSpaces(language);
  const addresses = addressRanges(text);
  let position = 0;
  let inBrackets = 0;
  return tokens.map((token, i) => {
    const start = position;
    position += token.text.length;
    if (!token.isWord) {
      inBrackets = Math.max(0, inBrackets + count(token.text, OPEN) - count(token.text, CLOSE));
      return token;
    }
    const before = tokens[i - 1]?.text ?? '';
    const after = tokens[i + 1]?.text ?? '';
    if (DASHES.test(token.text)) return gap(token);
    if (ROMAN.test(token.text)) return gap(token);
    if (addresses.some(([from, to]) => start < to && position > from)) return gap(token);
    if (spaced && CAPITAL.test(token.text) && after.startsWith('.')) return gap(token);
    if (/\[\s*$/u.test(before) && /^\s*\]/u.test(after) && token.text.length <= 2) return gap(token);
    if (readingsPrinted && inBrackets > 0 && KANA.test(token.text)) return gap(token);
    return token;
  });
}

/** Where the block's web and e-mail addresses start and end. */
function addressRanges(text: string): [number, number][] {
  if (!text.includes('://') && !text.includes('www.') && !text.includes('@')) return [];
  return [...text.matchAll(ADDRESS)].map((match) => [match.index, match.index + match[0].length]);
}
