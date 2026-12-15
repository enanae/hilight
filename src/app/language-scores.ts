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
  pl: { fit: 96, misleading: 2, measured: '2026-12-15' },
  es: { fit: 92, misleading: 3, measured: '2026-12-15' },
  pt: { fit: 91, misleading: 4, measured: '2026-12-15' },
  da: { fit: 90, misleading: 3, measured: '2026-12-15' },
  zh: { fit: 90, misleading: 6, measured: '2026-12-15' },
  it: { fit: 89, misleading: 3, measured: '2026-12-15' },
  fr: { fit: 88, misleading: 5, measured: '2026-12-15' },
  ru: { fit: 86, misleading: 4, measured: '2026-12-15' },
  sv: { fit: 86, misleading: 4, measured: '2026-12-15' },
  nb: { fit: 86, misleading: 5, measured: '2026-12-15' },
  vi: { fit: 85, misleading: 5, measured: '2026-12-15' },
  de: { fit: 84, misleading: 4, measured: '2026-12-15' },
  ko: { fit: 83, misleading: 5, measured: '2026-12-15' },
  ja: { fit: 83, misleading: 5, measured: '2026-12-15' },
  fi: { fit: 80, misleading: 1, measured: '2026-12-15' },
  hi: { fit: 79, misleading: 3, measured: '2026-12-15' },
  nl: { fit: 78, misleading: 3, measured: '2026-12-15' },
  th: { fit: 72, misleading: 5, measured: '2026-12-15' },
  ar: { fit: 71, misleading: 11, measured: '2026-12-15' },
  en: { fit: 68, misleading: 16, measured: '2026-12-15' },
  tr: { fit: 65, misleading: 3, measured: '2026-12-15' },
};

/** Whether a language is in beta. A language never measured is in beta too. */
export function isBeta(code: string): boolean {
  const score = LANGUAGE_SCORES[code];
  return !score || score.fit < LEAST_FIT || score.misleading > MOST_MISLEADING;
}
