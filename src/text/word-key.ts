/**
 * The one rule for "two spellings are the same word" (RC1). Every part of the app that saves, compares or looks
 * up a word by its key folds it here, with the language's row of the table below:
 *
 * - The key (wordKeyOf): what a word is saved and compared under. NFC; the language's lower case (Turkish and
 *   Azerbaijani İ → i, I → ı); every apostrophe the straight ' (src/text/apostrophes.ts); a dotted capital İ in
 *   other languages as i; then the language's own marks (below).
 * - The search fold (searchFold): looser, for what a reader types in a search box. The key, then without accents on
 *   Latin letters and with the letters a keyboard may lack written plain (ł → l, ø → o, æ → ae, ß → ss).
 *
 * German ß: the key keeps ß, as Wiktionary's page names, the definitions kept on this device and the dictionary forms
 * met so far write it. The capital ẞ (STRAẞE) lower-cases to ß, so it is the same word as Straße. A word printed in
 * capitals with SS (STRASSE) cannot be mapped back: MASSE is Masse or Maße, so its key is strasse, apart from straße.
 * The search fold writes ß as ss, so typing either spelling finds both.
 *
 * The spelling key (spellingKeyOf) is the key without the lower case: for words that may be dictionary forms, which
 * keep their capital (a Spanish name's dictionary form), as when saved words are joined or a backup is read. Not so in
 * the languages that write every noun with a capital (German, Luxembourgish): there the dictionary form of a noun
 * differs from the word met only by its capital (Büffel for büffel, Löwe for Löwen's löwe), and a capital kept made
 * two saved words of one (R21, daniel-3: "Büffel" and "büffel", both practised and counted). Their spelling key is
 * the key, lower case, as every word met in the text is saved (src/dictionary/casing.ts: Haar is saved as haar).
 *
 * Russian and Ukrainian: the stress marks of learners' texts (молоко́) are left out, as running text and Wiktionary's page names do.
 *
 * Arabic (Ane, 8 Dec): a word is saved without its vowel marks (U+064B to U+0652), the superscript alef (U+0670) and
 * the tatweel (U+0640), as Wiktionary's page names and the tables of forms write it. Hamza forms (أ إ آ ؤ ئ) and
 * the alef variants (ا ى) are letters of their own and stay. The page keeps the printed text.
 *
 * KEY_VERSION goes up for a language whenever its rule changes in a way that can make two saved words one: the
 * saved words are then joined once (src/app/join-words.ts).
 *   1: apostrophes (7 Dec 2026).
 *   2: NFC, İ as i in languages other than Turkish, Arabic vowel marks, Russian stress marks (8 Dec 2026).
 *   3: German and Luxembourgish dictionary forms in lower case (9 Dec 2026): Büffel and büffel are one word.
 *      Thai: sara am typed in two parts is the one letter ำ (9 Dec 2026): ทํา and ทำ are one word.
 *   4: every language, with no change of rule (25 Dec 2026): from the 9th on, a word's page in Vocabulary could save the
 *      word again as the dictionary writes it (German Schwester beside schwester, Arabic with its vowel marks).
 */
import { straightApostrophes } from './apostrophes';
import { ARABIC_MARKS } from './arabic-marks';

export { ARABIC_MARKS };

interface KeyRule {
  /** The locale whose lower case the key takes; the language itself when absent. */
  caseLocale?: string;
  /** Marks left out of the key. */
  marks?: RegExp;
}


/**
 * The stress marks of Russian and Ukrainian learners' texts and dictionaries (молоко́, кни́га), combining acute and grave. Taken off with
 * the word decomposed, so that ѐ and ѝ lose theirs too; й, ї and ё keep their own marks.
 */
const STRESS_MARKS = /[\u0300\u0301]/gu;

/** Per language (primary subtag): how its key differs from the common rule. */
const RULES: Readonly<Record<string, KeyRule>> = {
  tr: { caseLocale: 'tr' },
  az: { caseLocale: 'az' },
  ar: { marks: ARABIC_MARKS },
  ru: { marks: STRESS_MARKS },
  uk: { marks: STRESS_MARKS },
};

/** The version of the key rule of every language (see above). */
const KEY_VERSION = 4;

/** Languages that write every noun with a capital: a noun's dictionary form is saved in lower case, as its key. */
const CAPITALISED_NOUNS = new Set(['de', 'lb']);

/** Whether the language writes every noun with a capital (German, Luxembourgish). */
export function capitalisesNouns(language: string): boolean {
  return CAPITALISED_NOUNS.has(primaryLanguage(language));
}

/**
 * Latin letters that have no accent to take off, being letters of their own in Unicode, written as a reader without
 * them on the keyboard types them: Polish ł, Danish and Norwegian ø and æ, German ß, Vietnamese đ.
 */
const PLAIN_LETTERS: Readonly<Record<string, string>> = { ł: 'l', Ł: 'L', ø: 'o', Ø: 'O', æ: 'ae', Æ: 'AE', œ: 'oe', Œ: 'OE', ß: 'ss', ẞ: 'SS', đ: 'd', Đ: 'D' };

/** Each language tag's primary subtag, kept: it is asked for once and more for every word shown. */
const primaryLanguages = new Map<string, string>();

/** The language's primary subtag, lower case: "pt-BR" → "pt". Every rule kept by language is looked up by this. */
export function primaryLanguage(language: string): string {
  let primary = primaryLanguages.get(language);
  if (primary === undefined) primaryLanguages.set(language, (primary = language.toLowerCase().split(/[-_]/)[0] ?? ''));
  return primary;
}

const ruleOf = (language: string): KeyRule => RULES[primaryLanguage(language)] ?? {};

/** The version of the key rule: a language's saved words are joined again when it goes up. */
export const keyVersion = (): number => KEY_VERSION;

const letterPatterns = new Map<Readonly<Record<string, string>>, RegExp>();
function replaceLetters(text: string, letters: Readonly<Record<string, string>>): string {
  let pattern = letterPatterns.get(letters);
  if (!pattern) letterPatterns.set(letters, (pattern = new RegExp(`[${Object.keys(letters).join('')}]`, 'gu')));
  return text.replace(pattern, (letter) => letters[letter] ?? letter);
}

/** Lower case by the locale, or by no language's rules when the tag is not one. */
function lowerCase(text: string, locale: string): string {
  try {
    return text.toLocaleLowerCase(locale);
  } catch {
    return text.toLocaleLowerCase('und');
  }
}

/** The text without the marks the language's key leaves out (taken off decomposed, see RUSSIAN_STRESS). */
function withoutKeyMarks(text: string, language: string): string {
  const { marks } = ruleOf(language);
  return marks ? text.normalize('NFD').replace(marks, '').normalize('NFC') : text;
}

/**
 * The name of the word's page on Wiktionary, from the word as a dictionary prints it: without the marks Wiktionary
 * leaves out of its page names that the language's key leaves out too (Russian stress, Arabic vowels and tatweel:
 * утиха́ть is on утихать, دُسْتُورِيّ on دستوري), case kept.
 */
export function pageNameOf(word: string, language: string): string {
  return withoutKeyMarks(composed(word, language), language);
}

/** The word's spelling as its key writes it, case kept (see above): NFC, apostrophes, the language's marks. */
export function spellingKeyOf(word: string, language: string): string {
  if (capitalisesNouns(language)) return wordKeyOf(word, language);
  return withoutKeyMarks(straightApostrophes(composed(word, language).trim()), language);
}

/** Lower-cased without Turkish rules, İ is i and a combining dot above (U+0307). */
const I_WITH_DOT = /i\u0307/gu;

/**
 * Thai sara am (ำ) typed as its two parts, nikhahit and sara aa (ํา), as text copied from a PDF often has it, with a
 * tone mark between them or not (ทํา, น้ํา). Unicode's NFC does not join them; Wiktionary and the word list write ำ.
 */
const THAI_AM_IN_PARTS = /\u0E4D([\u0E48-\u0E4B]?)\u0E32/gu;

/** The word in Unicode's composed form (NFC), with the language's own spellings of one letter made one (Thai ำ). */
function composed(word: string, language: string): string {
  const nfc = word.normalize('NFC');
  return primaryLanguage(language) === 'th' ? nfc.replace(THAI_AM_IN_PARTS, '$1\u0E33') : nfc;
}

/** The key with the marks the language's key leaves out kept (Arabic vowels): how a saved word is shown (src/vocab/shown-forms.ts). */
export function wordKeyWithMarks(word: string, language: string): string {
  const rule = ruleOf(language);
  const lower = lowerCase(composed(word, language), rule.caseLocale ?? language);
  return straightApostrophes((rule.caseLocale ? lower : lower.replace(I_WITH_DOT, 'i')).trim());
}

/** The key a word is saved and compared under in the language (see above). */
export function wordKeyOf(word: string, language: string): string {
  return withoutKeyMarks(wordKeyWithMarks(word, language), language);
}

/** A letter with the marks that follow it (or marks with no letter before them). */
const CLUSTER = /\P{M}\p{M}*|\p{M}+/gu;

/**
 * Where `wanted` is written in `text`, matched by key (case, apostrophes and the language's marks set aside: Turkish
 * İnek in "İnek geldi" for inek, Arabic كتب in vowelled text), as offsets in `text`; null when it is not there.
 */
export function findByKey(text: string, wanted: string, language: string): { start: number; end: number } | null {
  const target = wordKeyOf(wanted, language);
  if (!target) return null;
  let folded = '';
  const starts: number[] = [];
  const ends: number[] = [];
  for (const match of text.matchAll(CLUSTER)) {
    const piece = /^\s$/u.test(match[0]) ? ' ' : wordKeyOf(match[0], language);
    folded += piece;
    for (let i = 0; i < piece.length; i++) {
      starts.push(match.index);
      ends.push(match.index + match[0].length);
    }
  }
  const at = folded.indexOf(target);
  return at < 0 ? null : { start: starts[at]!, end: ends[at + target.length - 1]! };
}

/** Whether two spellings are the same word in the language. */
export function sameWord(a: string, b: string, language: string): boolean {
  return a === b || wordKeyOf(a, language) === wordKeyOf(b, language);
}

/** Text without the accents on its Latin letters (é → e, ç → c, å → a, ł → l, ø → o, ß → ss); other scripts are left whole. */
export function withoutAccents(text: string): string {
  return replaceLetters(
    text
      .normalize('NFD')
      .replace(/(\p{Script=Latin})\p{M}+/gu, '$1')
      .normalize('NFC'),
    PLAIN_LETTERS,
  );
}

/** The looser fold for search: the key, without accents on Latin letters and with ł, ø, æ, ß written plain. */
export function searchFold(text: string, language: string): string {
  return withoutAccents(wordKeyOf(text, language));
}

/** Text with every mark taken off (accents in any script, Arabic vowels): for matching a link to its page name. */
export function withoutMarks(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').normalize('NFC');
}
