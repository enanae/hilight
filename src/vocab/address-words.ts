/**
 * Vietnamese family words for "you" and "I" (interview round on the Languages page, 18 Dec 2026: "the family words are
 * the biggest reading problem because they also tell you who the characters are to each other"). Vietnamese says "you"
 * and "I" with family words chosen by age and relationship, also to strangers, and each speaker uses their own word
 * for "I": an older sister says chị for "I" and em for her younger brother. The Forms tab of each word's page shows the
 * whole set, older people at the top, with the word each one answers with.
 *
 * Facts from the English Wikipedia article "Pronouns in Vietnamese", and the
 * Wiktionary entries of the words; the wording is HiLight's own.
 */
import { primaryLanguage } from '../text/word-key';

/** One family word: who it is said to, and the word that person answers with. */
export interface AddressWord {
  /** The word, as written ("anh"); a second spelling used in the South after a slash ("bố/ba"). */
  word: string;
  /** Who the word is said to, in plain English: one short line, as the table shows it beside the words. */
  who: string;
  /** The words the person called so calls you back. */
  answers: readonly string[];
}

/** One age group, older than the reader or younger, in order from the oldest. */
export interface AddressGroup {
  /** Whether the group is older than the one speaking. */
  older: boolean;
  words: readonly AddressWord[];
}

export const ADDRESS_GROUPS: readonly AddressGroup[] = [
  {
    older: true,
    words: [
      { word: 'ông', who: 'grandfather; an old man', answers: ['cháu'] },
      { word: 'bà', who: 'grandmother; an old woman', answers: ['cháu'] },
    ],
  },
  {
    older: true,
    words: [
      { word: 'bố/ba', who: 'father', answers: ['con'] },
      { word: 'mẹ/má', who: 'mother', answers: ['con'] },
      { word: 'bác', who: 'anyone older than your parents', answers: ['cháu'] },
      { word: 'chú', who: 'a man younger than your parents', answers: ['cháu'] },
      { word: 'cô', who: 'a woman younger than your parents; a teacher', answers: ['cháu', 'em'] },
      { word: 'dì', who: "mother's younger sister", answers: ['cháu'] },
      { word: 'cậu', who: "mother's younger brother", answers: ['cháu'] },
    ],
  },
  {
    older: true,
    words: [
      { word: 'anh', who: 'older brother; a man a bit older', answers: ['em'] },
      { word: 'chị', who: 'older sister; a woman a bit older', answers: ['em'] },
    ],
  },
  {
    older: false,
    words: [
      { word: 'em', who: 'anyone a bit younger than you', answers: ['anh', 'chị'] },
      { word: 'con', who: 'your child', answers: ['bố', 'mẹ'] },
      { word: 'cháu', who: 'grandchild; a child, to an older person', answers: ['ông', 'bà', 'bác', 'chú', 'cô', 'dì', 'cậu'] },
    ],
  },
];

/** The spellings a row's word stands for: "bố/ba" is bố and ba. */
export function spellingsOf(row: AddressWord): string[] {
  return row.word.split('/');
}

const LISTED = new Set(ADDRESS_GROUPS.flatMap((group) => group.words.flatMap(spellingsOf)));

/** Whether a Vietnamese word's page shows the family words: it is one of them. */
export function isAddressWord(word: string, language: string): boolean {
  return primaryLanguage(language) === 'vi' && LISTED.has(word.normalize('NFC').toLowerCase());
}
