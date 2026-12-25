/**
 * A word's class in its sentence, for the languages whose words no analyser classes: read off the word before it
 * (classFromWordBefore), else, where no sentence translation can choose among the word's senses, the class the word
 * is used as nearly always (usualClass). An English book read in English has no translation, so Wiktionary's first
 * sense, often its oldest, was all a reader saw: "This dress is long" showed the verb "to prepare oneself", "busy
 * playing" the noun "an occasion on which a song is played" (round 18, 15 Dec 2026). Where a translation exists, it
 * chooses, and a word's usual class would only hide the sense the sentence needs.
 */
import { chineseClassInContext } from '../text/chinese-class-in-context';
import { thaiClassInContext } from '../text/thai-class-in-context';
import { vietnameseClassInContext } from '../text/vietnamese-class-in-context';
import { classFromWordBefore, usualClass } from '../text/degree-words';
import { wordClassInSentence } from '../text/english-word-class';
import { grammarLists } from '../text/grammar-lists';
import { grammarWords } from '../phrases/grammar-words';
import { grammarSensesOf } from '../dictionary/grammar-senses';
import { targetLanguage } from '../translate/translator';
import { primaryLanguage } from '../text/word-key';

/** Whether a book in the language is read with no sentence translation: the reader's own language is the book's. */
function untranslated(lang: string): boolean {
  return targetLanguage(lang) === primaryLanguage(lang);
}

/**
 * An Arabic word that carries the article al- (الـ, also after و, ف, ب, ك, ل, and لل) is a noun or an adjective: a
 * verb never takes the article. Written without vowels, الطلب "demand" showed the verb "to set out", الاكبر "the
 * largest" the verb "to grow" (sprint 2, 15 Dec 2026). In UD Arabic PADT train sentences 4001-4800 (never used for a
 * check before), 7,474 of 7,761 such words are nouns or adjectives, most of the rest names, 2 verbs (التزم).
 */
const ARABIC_ARTICLE = /^[وف]?[بكل]?(?:ال|لل)\p{L}{2}/u;
/** Words that start with ال but carry no article: "to", "except", "now", and the relative pronouns. */
const ARABIC_NOT_ARTICLE = new Set(['الى', 'إلى', 'الا', 'إلا', 'الآن', 'الان', 'الذي', 'التي', 'الذين', 'اللذان', 'اللتان', 'اللذين', 'اللتين', 'اللاتي', 'اللواتي', 'اللائي']);
export const NOUN_OR_ADJECTIVE = 'noun or adjective';
/** An Arabic word printed with a tanween (شعورًا, معلمةٌ): only nouns, adjectives and adverbs take one, never a verb. */
const ARABIC_TANWEEN = /[\u064B-\u064D]\u0651?ا?$|\u064B\u0651?ى$/u;
const NOT_A_VERB = 'noun, adjective or adverb';

/**
 * The class of `word` (as printed) after `before` (the sentence's text before it), and before `after` where known,
 * when the words tell; else undefined.
 */
export function classInSentence(before: string, lang: string, word: string, after = ''): string | undefined {
  if (primaryLanguage(lang) === 'zh') return chineseClassInContext(word, before, after);
  if (primaryLanguage(lang) === 'th') return thaiClassInContext(word, before, after);
  const lower = word.toLowerCase();
  const vietnamese = primaryLanguage(lang) === 'vi' ? vietnameseClassInContext(lower, before, after) : undefined;
  if (vietnamese) return vietnamese;
  const grammarWord = grammarWords(lang)(lower);
  if (primaryLanguage(lang) === 'ar' && !grammarWord && ARABIC_ARTICLE.test(lower) && !ARABIC_NOT_ARTICLE.has(lower)) return NOUN_OR_ADJECTIVE;
  if (primaryLanguage(lang) === 'ar' && !grammarWord && ARABIC_TANWEEN.test(word)) return NOT_A_VERB;
  // A grammar word too: "a close friend" is the adjective, not the preposition of "close to". Not one with HiLight's
  // own short definitions, which are in the order they are most often meant ("a story about": "on the subject of").
  const read = grammarWord && grammarSensesOf(lang, word) ? undefined : wordClassInSentence(before, lang, word, after);
  if (read) return read;
  return classFromWordBefore(before, lang, grammarWord, lower, after) ?? (!grammarWord && untranslated(lang) ? usualClassHere(before, lang, lower) : undefined);
}

/**
 * The word's usual class, where its place leaves that class likely. Not for the end of a joined word ("native-like":
 * the whole word has a class of its own), nor a verb's class after a preposition, where a noun or adjective starts
 * ("levels of use", "of continued practice").
 */
function usualClassHere(before: string, lang: string, word: string): string | undefined {
  if (/-$/u.test(before)) return undefined;
  // A word with HiLight's own senses in two classes (like: "similar to" and "enjoy") is read by those, not by the class
  // it is counted as most often: "like summer rain" showed "enjoy" (held-out novel, 17 Dec 2026).
  if (new Set(grammarSensesOf(lang, word)?.map((sense) => sense.partOfSpeech) ?? []).size > 1) return undefined;
  const usual = usualClass(word, lang);
  const last = before.toLowerCase().match(/\p{L}+(?=\s+$)/u)?.[0];
  return usual === 'verb' && last !== undefined && grammarLists(lang).has('prepositions', last) ? undefined : usual;
}
