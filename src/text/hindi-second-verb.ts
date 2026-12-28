/**
 * A Hindi verb that stands after another verb's stem and only adds to it: सो गया is "fell asleep", and गया alone "went".
 * The panel gave the second verb its own meaning, which was right for 1 of 34 such verbs in stories and news (28 Dec 2026).
 *
 * Pure.
 */
import { isFormOf } from '../forms/registry';

const SECOND_VERBS = ['जाना', 'देना', 'लेना', 'पड़ना', 'उठना', 'बैठना', 'डालना', 'निकलना', 'पाना', 'रखना'];

/**
 * A noun spelled like a verb's stem, with the verb that has its own meaning after it: भाग लेना is "to take part" and
 * छूट देना "to give a discount"; ले जाना is "to take away", where जाना is still "to go".
 */
const OWN_MEANING = new Set([
  'भाग लेना', 'चाल लेना', 'गोद लेना', 'सीख लेना', 'जान देना', 'छूट देना', 'सीख देना', 'सजा देना', 'सज़ा देना', 'जन्म देना', 'मार पड़ना', 'विचार रखना', 'ले जाना', 'फिर जाना',
]);

/** The word before, with at most "not", "also" or "only" between: बता नहीं पाया, "could not say". */
const WORD_BEFORE = /(?<![\p{L}\p{M}])([\p{L}\p{M}]+)(?:\s+(?:नहीं|न|भी|ही))?\s+$/u;

/** Whether `word` after `before` is such a second verb. */
export function isHindiSecondVerb(before: string, word: string): boolean {
  const stem = WORD_BEFORE.exec(before)?.[1];
  if (!stem || !word || !isFormOf('hi', stem, `${stem}ना`)) return false;
  return SECOND_VERBS.some((verb) => isFormOf('hi', word, verb) && !OWN_MEANING.has(`${stem} ${verb}`));
}

/** Whether `word` before `after` is the stem such a verb adds to: भाग is "run away" in भाग निकले, and "part" elsewhere. */
export const isBeforeHindiSecondVerb = (word: string, after: string): boolean => isHindiSecondVerb(`${word} `, /^\s+([\p{L}\p{M}]+)/u.exec(after)?.[1] ?? '');
