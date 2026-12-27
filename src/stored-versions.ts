/**
 * When something HiLight keeps on the reader's device is out of date.
 *
 * What was worked out once is kept, so that it need not be worked out again: a word's definitions, a book split into
 * words. A change to how it is worked out never reaches what is kept already, unless its number here goes up: the kept
 * copy is then worked out again. From 10 to 18 December 2026 the number for definitions was forgotten through a week of
 * corrections, and no reader saw them for a word they had looked up before.
 *
 * Every such number is in this file. tests/guards/stored-versions.test.ts works each thing out for samples, and fails
 * when the result has changed and the number has not.
 */

/** Raised with a change to how a dictionary's page is read or a word is looked up, or to the shape of an entry. */
const DEFINITIONS = 18;
/** The oldest definitions still shown while a fresh copy is looked up in the background; older ones are deleted. */
const OLDEST_DEFINITIONS_SHOWN = 6;

/** The key a word's definitions from Wiktionary are kept under. The first ones had no number. */
const wiktionarySource = (version: number): string => (version === 1 ? 'wiktionary' : `wiktionary:${version}`);

const versions = (from: number, before: number): number[] => Array.from({ length: before - from }, (_, i) => from + i);

export const WIKTIONARY_SOURCE = wiktionarySource(DEFINITIONS);
/**
 * Earlier keys, whose definitions are shown at once while a fresh copy is looked up. Without them, raising the number
 * made every word looked up before wait on the network again (PR 750, 10 Dec 2026: Ane found lookups very slow).
 */
export const EARLIER_WIKTIONARY_SOURCES: readonly string[] = versions(OLDEST_DEFINITIONS_SHOWN, DEFINITIONS).map(wiktionarySource);
/** Keys too old to show: what is kept under them is deleted at the first lookup. */
export const OLD_WIKTIONARY_SOURCES: readonly string[] = versions(1, OLDEST_DEFINITIONS_SHOWN).map(wiktionarySource);

/**
 * Raised when the rule for "the same word" (src/text/word-key.ts) changes so that two saved words can become one: the
 * saved words are then joined once (src/app/join-words.ts).
 *   1: apostrophes (7 Dec 2026).
 *   2: NFC, İ as i in languages other than Turkish, Arabic vowel marks, Russian stress marks (8 Dec 2026).
 *   3: German and Luxembourgish dictionary forms in lower case (9 Dec 2026): Büffel and büffel are one word.
 *      Thai: sara am typed in two parts is the one letter ำ (9 Dec 2026): ทํา and ทำ are one word.
 *   4: every language, with no change of rule (25 Dec 2026): from the 9th on, a word's page in Vocabulary could save the
 *      word again as the dictionary writes it (German Schwester beside schwester, Arabic with its vowel marks).
 */
export const WORD_KEYS_VERSION = 4;

/**
 * Raised when saved phrases are moved to their grammar patterns in a new way (src/app/fold-patterns.ts), so that it is
 * done again with the same patterns. A change to the patterns themselves is noticed without it.
 *   2: saved patterns follow their pattern.
 *   3: patterns saved as only words ("bin gegangen") follow it to their words with a "…".
 */
export const FOLD_VERSION = 3;

/*
 * Books split into words (src/text/analysers/kept-splits.ts). A new version of an analyser or its dictionary has a number
 * of its own (kiwi-files.json, sudachi-files.json): these are for what HiLight itself makes of the analyser's answer.
 */

/** Chinese: where chinese-places.ts puts the words, and the word counts it uses (public/words/). */
export const CHINESE_SPLITS_VERSION = 2;
/** Japanese with IPADIC: the words japanese.ts makes. */
export const IPADIC_SPLITS_VERSION = 2;
/** Japanese with Sudachi: what sudachiPieces gives. */
export const SUDACHI_SPLITS_VERSION = 1;
/** Korean: what kiwiMorphemes gives (korean-names.ts). */
export const KOREAN_SPLITS_VERSION = 1;
