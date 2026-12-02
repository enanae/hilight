/**
 * Which sentences make good examples on a practice card (fix story S7): a
 * whole sentence of running text, not a contents line, a heading, a page
 * number or a piece cut short. And the sentence tidied: a quote mark that
 * opens or closes a quotation running on beyond it is dropped.
 */
import { wordsOf } from './tokenizer';

/** At least this many words (two where words are not set apart by spaces): "Once." or "Chapter two" is not an example. */
const LEAST_WORDS = 3;
/** Where a sentence may end, before any closing quote marks or brackets. */
const SENTENCE_END = /[.!?…:;。！？；：‥]$/u;
/** Closing quote marks and brackets after the end of a sentence. */
const CLOSERS = /[»"”’'›」』）)\]]+$/u;
/** A word glued to a number ("11Una", "página12"): a contents line or a page number in the text. */
const NUMBER_GLUED = /\d\p{L}|\p{L}\d/u;
/** A piece cut short at its start: it begins with a lowercase letter. */
const STARTS_LOWER = /^\p{Ll}/u;

const PAIRS: Record<string, string> = { '«': '»', '“': '”', '„': '“', '‹': '›', '「': '」', '『': '』', '‘': '’' };
const OPENERS = new Set(Object.keys(PAIRS));
const CLOSING = new Set(Object.values(PAIRS));

/** Whether the sentence is whole running text, good to show as an example. */
export function isGoodExample(sentence: string, language: string): boolean {
  const text = sentence.trim();
  if (wordsOf(text, language).length < (hasNoSpaces(language) ? 2 : LEAST_WORDS)) return false;
  if (!SENTENCE_END.test(text.replace(CLOSERS, ''))) return false;
  if (STARTS_LOWER.test(text)) return false;
  return !NUMBER_GLUED.test(text);
}

/** Languages written without spaces between words: a short sentence there may still have few words. */
function hasNoSpaces(language: string): boolean {
  return ['ja', 'zh', 'th', 'lo', 'km', 'my'].includes(language.split('-')[0]!.toLowerCase());
}

/**
 * The sentence without a quote mark that opens a quotation it does not close
 * (at its start) or closes one it did not open (at its end), and with plain
 * double quotes when there is an odd number of them, at either end.
 */
export function tidyExample(sentence: string): string {
  let text = sentence.trim();
  const first = text[0];
  if (first && OPENERS.has(first) && !text.includes(PAIRS[first]!, 1)) text = text.slice(1).trimStart();
  const last = text.at(-1);
  if (last && CLOSING.has(last)) {
    const opener = Object.keys(PAIRS).find((o) => PAIRS[o] === last && o !== last);
    if (opener && !text.slice(0, -1).includes(opener)) text = text.slice(0, -1).trimEnd();
  }
  if ((text.match(/"/g) ?? []).length % 2 === 1) {
    if (text.startsWith('"')) text = text.slice(1).trimStart();
    else if (text.endsWith('"')) text = text.slice(0, -1).trimEnd();
  }
  return text;
}
