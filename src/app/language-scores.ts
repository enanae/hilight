/**
 * How well each reading language works, measured, and which languages are in beta because of it (launch checklist
 * Must 4.9, sprint 2 story 2.2). A language is in beta while its measured score falls short of the rule below. The
 * scores are the only thing to change after a new measurement: the start page's language menu, its note under
 * "I am learning", Help, Features and Compare all follow from them (run `node tools/site-pages/build.mjs` after a
 * change), so a language leaves beta as soon as it passes on new text.
 *
 * How a score is measured: about 150 words of text that no check or build tool has used before are opened in the
 * app, with the sentence translation the phone makes, and each word's first definition is judged in its sentence.
 * Fit is the share that fits; misleading is the share whose definition points the wrong way. Words with no record
 * are left out. The texts, verdicts and method are on the language readiness page (section "New scores on text never
 * used before") and in the project folder language-scores-15dec/.
 */
export interface LanguageScore {
  /** Share of words whose first definition fits the sentence, in percent. */
  fit: number;
  /** Share of words whose first definition misleads, in percent. */
  misleading: number;
  /** When it was measured (YYYY-MM-DD). */
  measured: string;
}

/** The rule: a language is out of beta when at least this share of first definitions fit… */
export const LEAST_FIT = 80;
/** …and no more than this share mislead. A wrong definition is worse than none: the reader learns the wrong thing. */
export const MOST_MISLEADING = 6;

export const LANGUAGE_SCORES: Readonly<Record<string, LanguageScore>> = {
  es: { fit: 92, misleading: 3, measured: '2026-12-15' },
  pl: { fit: 93, misleading: 2, measured: '2026-12-15' },
  pt: { fit: 91, misleading: 4, measured: '2026-12-15' },
  da: { fit: 90, misleading: 3, measured: '2026-12-15' },
  zh: { fit: 90, misleading: 6, measured: '2026-12-15' },
  nl: { fit: 96, misleading: 1, measured: '2026-12-24' },
  it: { fit: 93, misleading: 4, measured: '2026-12-24' },
  tr: { fit: 88, misleading: 3, measured: '2026-12-15' },
  fr: { fit: 95, misleading: 2, measured: '2026-12-24' },
  ru: { fit: 89, misleading: 4, measured: '2026-12-24' },
  sv: { fit: 94, misleading: 3, measured: '2026-12-24' },
  nb: { fit: 93, misleading: 2, measured: '2026-12-24' },
  // 25 Dec 2026: 283 words of news (NTREX), after short definitions of common words. Round 1 was 327 words of other text.
  vi: { fit: 94, misleading: 3, measured: '2026-12-25' },
  de: { fit: 92, misleading: 3, measured: '2026-12-24' },
  // 16 Dec 2026: measured again on new text (Finnish on a novel), averaged with 15 Dec; Korean after its name fix.
  hi: { fit: 85, misleading: 2, measured: '2026-12-16' },
  // Finnish again on two more novels after the compound and word-ending fix (Pakkala, Lassila: 87 / 5), averaged with the Linnankoski round.
  fi: { fit: 88, misleading: 3, measured: '2026-12-16' },
  // 25 Dec 2026: 300 words of news (NTREX), after the round on names from other languages, everyday words and ได้, ให้, ตัว.
  // The version before it was 81 / 10 on the same words.
  th: { fit: 92, misleading: 4, measured: '2026-12-25' },
  // 24 Dec 2026: 289 words of news and web text (UD Japanese GSD), after the round on words after numbers and word
  // endings. The version before it was 86 / 6 on the same words.
  ja: { fit: 89, misleading: 3, measured: '2026-12-24' },
  ko: { fit: 81, misleading: 5, measured: '2026-12-16' },
  // 24 Dec 2026: 347 words of 18 news articles from this summer, after the second round (plain definitions of common
  // words, and words cut in the wrong place). The version before it was 87 / 6 on the same words. The first round
  // measured 84 / 5 on other text.
  ar: { fit: 93, misleading: 4, measured: '2026-12-25' },
  // 24 Dec 2026: 450 words of 12 news articles from October, after the second round on English (the word's class read
  // from its sentence, and everyday definitions written for HiLight). Another 450 words, from November, gave 81 / 4
  // shortly before the round was finished, and 74 / 8 before it began.
  en: { fit: 87, misleading: 4, measured: '2026-12-24' },
  // 24 Dec 2026, the first measurement: 551 words of three picture-book stories (Let's Read: 88 / 1) and 32 sentences of
  // news and encyclopedia text (UD Indonesian PUD: 90 / 5), judged by a reader who had not built the definitions (the one
  // who had counted 94 / 2). Names and foreign words are left out.
  id: { fit: 89, misleading: 3, measured: '2026-12-24' },
  // 24 Dec 2026, the first measurement: 440 words of 45 sentences, each from another document (UD Ukrainian IU: news, law,
  // fiction, letters and web posts), judged by readers who had not built the definitions. Names are left out.
  // The definitions written later that day are not counted here: on other text (317 words of translated news) they went
  // from 94 / 2 to 94 / 1, but the judge was the one who had written them, who counts more kindly.
  uk: { fit: 84, misleading: 4, measured: '2026-12-24' },
};

/** Whether a language is in beta. A language never measured is in beta too. */
export function isBeta(code: string): boolean {
  const score = LANGUAGE_SCORES[code];
  return !score || score.fit < LEAST_FIT || score.misleading > MOST_MISLEADING;
}

/**
 * How well the app marks expressions ("sin embargo") and grammar patterns ("tener que" + verb) in a language, measured
 * on text no check or build tool had used before: 40 random marks judged in their sentences, and 25 random sentences
 * read for common expressions and grammar a learner would want explained but the app left unmarked. The texts,
 * verdicts and method are on the phrase and grammar help page (project folder phrase-grammar-check/).
 */
export interface PhraseHelpScore {
  /** Share of marks that are the right expression or pattern, with a definition that fits, in percent. */
  right: number;
  /** Share of marks that point the wrong way (words that only look like the expression, or a wrong sense), in percent. */
  misleading: number;
  /** Common expressions or grammar patterns left unmarked in 25 sentences. */
  missed: number;
  /** Whether the language has a list of grammar patterns at all (src/phrases/patterns/). */
  grammar: boolean;
  /** When it was measured (YYYY-MM-DD). */
  measured: string;
}

/** The rule for promising expression and grammar help in a language: at least this share of marks right… */
export const LEAST_PHRASES_RIGHT = 85;
/** …no more than this share misleading… */
export const MOST_PHRASES_MISLEADING = 5;
/** …and no more than this many common expressions or patterns left unmarked in 25 sentences. */
export const MOST_PHRASES_MISSED = 5;

export const PHRASE_HELP_SCORES: Readonly<Record<string, PhraseHelpScore>> = {
  es: { right: 87.5, misleading: 0, missed: 4.5, grammar: true, measured: '2026-12-17' },
  ko: { right: 89, misleading: 5, missed: 2.75, grammar: true, measured: '2026-12-17' },
  nb: { right: 95, misleading: 2.5, missed: 6.25, grammar: true, measured: '2026-12-17' },
  zh: { right: 96, misleading: 4, missed: 10, grammar: true, measured: '2026-12-17' },
  fr: { right: 90, misleading: 10, missed: 6, grammar: true, measured: '2026-12-16' },
  vi: { right: 79, misleading: 10, missed: 9.5, grammar: true, measured: '2026-12-17' },
  pt: { right: 84, misleading: 16, missed: 5, grammar: true, measured: '2026-12-16' },
  ru: { right: 99, misleading: 1, missed: 4, grammar: true, measured: '2026-12-15' },
  it: { right: 81, misleading: 14, missed: 6, grammar: true, measured: '2026-12-17' },
  sv: { right: 91, misleading: 9, missed: 5, grammar: true, measured: '2026-12-16' },
  da: { right: 93, misleading: 8, missed: 4, grammar: true, measured: '2026-12-16' },
  de: { right: 93, misleading: 8, missed: 4, grammar: true, measured: '2026-12-16' },
  ja: { right: 84, misleading: 16, missed: 10, grammar: true, measured: '2026-12-17' },
  fi: { right: 85, misleading: 10, missed: 7, grammar: true, measured: '2026-12-15' },
};

/** Whether the app promises expression and grammar help in a language: measured, out of beta, with grammar patterns, and passing the rule. */
export function hasPhraseHelp(code: string): boolean {
  const score = PHRASE_HELP_SCORES[code];
  if (!score || isBeta(code) || !score.grammar) return false;
  return score.right >= LEAST_PHRASES_RIGHT && score.misleading <= MOST_PHRASES_MISLEADING && score.missed <= MOST_PHRASES_MISSED;
}
