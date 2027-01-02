/**
 * Where a saved phrase stands in the sentence it is practised in: the card marks it there, or blanks it out while it
 * is the answer (card-parts.tsx PhraseSentence), and a phrase with no definition is practised from that gap.
 *
 * Break test, 18 Dec 2026: the first match of its letters was taken, wherever it was. "en fait" was blanked inside
 * "rien fait" ("Il n'a ri___ de mal, en fait"), leaving the phrase itself in view; a phrase said twice was blanked
 * once, its second place beside the gap; and a phrase split by a line break or another case was not found at all,
 * so Produce showed the sentence whole, answer and all.
 */
import { ownWordPlaces } from '../phrases/expressions';

/** Scripts written without spaces between words: there, a phrase's letters next to other letters are no sign of another word. */
const UNSPACED = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u;
const LETTER = /[\p{L}\p{N}\p{M}]/u;

/** One place of the phrase in the sentence, from `start` up to `end`. */
export interface PhrasePlace {
  start: number;
  end: number;
}

/**
 * Every place the phrase stands whole in the sentence, in any case, with any spaces between its words; none inside a
 * longer word (in a language written with spaces). Empty when the phrase is not there, or when it is all the sentence
 * holds (no letter is left around it), which leaves nothing to go on once it is blanked.
 */
export function phrasePlacesIn(sentence: string, phrase: string): PhrasePlace[] {
  const words = phrase.trim().split(/\s+/u).filter(Boolean);
  if (words.length === 0) return [];
  const body = words.map((word) => word.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')).join('\\s+');
  const first = [...words[0]!][0]!;
  const last = [...words.at(-1)!].at(-1)!;
  // Only a letter of a spaced script, next to a letter, makes the match part of a longer word.
  const before = LETTER.test(first) && !UNSPACED.test(first) ? '(?<![\\p{L}\\p{N}\\p{M}])' : '';
  const after = LETTER.test(last) && !UNSPACED.test(last) ? '(?![\\p{L}\\p{N}\\p{M}])' : '';
  const places = [...sentence.matchAll(new RegExp(`${before}${body}${after}`, 'giu'))].map((match) => ({ start: match.index, end: match.index + match[0].length }));
  let rest = '';
  let at = 0;
  for (const place of places) {
    rest += sentence.slice(at, place.start);
    at = place.end;
  }
  rest += sentence.slice(at);
  return LETTER.test(rest) ? places : [];
}

/**
 * The places to blank while the phrase is the answer: an expression's own words only, so that a word standing between
 * them is still there to read: "Zum Glück ___ keiner ___." for "kam keiner ums Leben".
 */
export function phraseGapsIn(sentence: string, phrase: string, language: string): PhrasePlace[] {
  return phrasePlacesIn(sentence, phrase).flatMap((place) => ownWordPlaces(sentence, place.start, place.end, language) ?? [place]);
}
