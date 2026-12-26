/** Questions about how a language's text is divided into words, answered from its description. */
import { descriptionOf } from './all';
import type { JoinedPronouns } from './shape';

/** Whether a language pack finds the language's words and gives them in their dictionary form (Japanese, Chinese, Korean). */
export const needsLanguagePack = (language: string): boolean => descriptionOf(language)?.words?.needsLanguagePack === 'yes';

/** Whether a noun takes an -s that means "of" (Norwegian bestemors, "grandmother's"). */
export const hasGenitiveS = (language: string): boolean => {
  const genitiveS = descriptionOf(language)?.dictionaryForm?.genitiveS;
  return genitiveS === 'in the table' || genitiveS === 'not in the table';
};

/** The pronouns written onto the end of a verb (Spanish dámelo), or undefined where the language has none. */
export const joinedPronounsOf = (language: string): JoinedPronouns | undefined => {
  const pronouns = descriptionOf(language)?.dictionaryForm?.joinedPronouns;
  return typeof pronouns === 'object' ? pronouns : undefined;
};
