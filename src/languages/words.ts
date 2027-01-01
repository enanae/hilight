/** Questions about how a language's text is divided into words, answered from its description. */
import { descriptionOf } from './all';
import { known, type JoinedPronouns, type JoinedWords } from './shape';

/** Whether a language pack finds the language's words and gives them in their dictionary form (Japanese, Chinese, Korean). */
export const needsLanguagePack = (language: string): boolean => descriptionOf(language)?.words?.needsLanguagePack === 'yes';

/** Whether a noun takes an -s that means "of" (Norwegian bestemors, "grandmother's"). */
export const hasGenitiveS = (language: string): boolean => {
  const genitiveS = descriptionOf(language)?.dictionaryForm?.genitiveS;
  return genitiveS === 'in the table' || genitiveS === 'not in the table';
};

/** The pronouns written onto the end of a verb (Spanish dámelo), or undefined where the language has none. */
export const joinedPronounsOf = (language: string): JoinedPronouns | undefined => known(descriptionOf(language)?.dictionaryForm?.joinedPronouns);

/** How the language writes two words as one (Haustür), or undefined where it does not, or nobody has looked. */
export const joinedWordsOf = (language: string): JoinedWords | undefined => known(descriptionOf(language)?.dictionaryForm?.joinedWords);

/** Whether a sentence ends with a space and has no mark after it (Thai). */
export const sentenceEndsWithSpace = (language: string): boolean => descriptionOf(language)?.words?.sentenceEndsWithSpace === 'yes';

/** The sign that print often leaves out, so that the dictionary has the word under another spelling: "without hamza". */
export const otherSpellings = (language: string) => descriptionOf(language)?.dictionaryForm?.otherSpellings;

/** Whether the table of word forms is asked before an ending is guessed, for a word with no page of its own. */
export const tableBeforeEndings = (language: string): boolean => descriptionOf(language)?.dictionaryForm?.askedForAForm === 'the table first';

/** Which words with something written onto them the language's table of forms does not list. */
export const missingFromTable = (language: string) => descriptionOf(language)?.dictionaryForm?.missingFromTable;
