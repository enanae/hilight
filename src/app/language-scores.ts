/**
 * How well each reading language works, measured, and which languages are in beta because of it (launch checklist
 * Must 4.9, sprint 2 story 2.2). A language is in beta while its measured score falls short of the rule below. The
 * scores, `definitionScore` in each file of src/languages/, are the only thing to change after a new measurement: the start page's language menu, its note under
 * "I am learning", Help, Features and Compare all follow from them (run `node tools/site-pages/build.mjs` after a
 * change), so a language leaves beta as soon as it passes on new text.
 *
 * How a score is measured: 150 to 300 different words of text that no check or build tool has used before are opened in the
 * app, with the sentence translation the phone makes, and each word's first definition is judged in its sentence.
 * Fit is the share that fits; misleading is the share whose definition points the wrong way. Words with no record
 * are left out. The texts, verdicts and method are in the project folder
 * language-rounds/full-review-29dec/; earlier ones are in language-scores-15dec/.
 */
import { OFFERED } from '../languages/all';
import type { LanguageScore, PhraseHelpScore } from '../languages/shape';

/** The scores of the languages that have one, by code. */
const scoresFrom = <Score extends object>(kind: 'definitionScore' | 'phraseScore'): Readonly<Record<string, Score>> =>
  Object.fromEntries(OFFERED.flatMap(({ code, offered }) => (typeof offered[kind] === 'object' ? [[code, offered[kind] as Score]] : [])));

/** The rule: a language is out of beta when at least this share of first definitions fit… */
export const LEAST_FIT = 80;
/** …and no more than this share mislead. A wrong definition is worse than none: the reader learns the wrong thing. */
export const MOST_MISLEADING = 6;

/** Each language's score, from its description (src/languages/). */
export const LANGUAGE_SCORES = scoresFrom<LanguageScore>('definitionScore');

/** Whether a language is in beta. A language never measured is in beta too. */
export function isBeta(code: string): boolean {
  const score = LANGUAGE_SCORES[code];
  return !score || score.fit < LEAST_FIT || score.misleading > MOST_MISLEADING;
}

/**
 * How well the app marks expressions ("sin embargo") and grammar patterns ("tener que" + verb) in a language, measured
 * on text no check or build tool had used before: 40 random marks judged in their sentences, and 25 random sentences
 * read for common expressions and grammar a learner would want explained but the app left unmarked. The texts,
 * verdicts and method are in the project folder language-rounds/full-review-29dec/; earlier ones are in phrase-grammar-check/.
 */
/** The rule for promising expression and grammar help in a language: at least this share of marks right… */
export const LEAST_PHRASES_RIGHT = 85;
/** …no more than this share misleading… */
export const MOST_PHRASES_MISLEADING = 5;
/** …and no more than this many common expressions or patterns left unmarked in 25 sentences. */
export const MOST_PHRASES_MISSED = 5;

/** How well expressions and grammar patterns are marked in each language where it was measured. */
export const PHRASE_HELP_SCORES = scoresFrom<PhraseHelpScore>('phraseScore');

/** Whether the app promises expression and grammar help in a language: measured, out of beta, with grammar patterns, and passing the rule. */
export function hasPhraseHelp(code: string): boolean {
  const score = PHRASE_HELP_SCORES[code];
  if (!score || isBeta(code) || !score.grammar) return false;
  return score.right >= LEAST_PHRASES_RIGHT && score.misleading <= MOST_PHRASES_MISLEADING && score.missed <= MOST_PHRASES_MISSED;
}
