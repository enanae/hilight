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
import { NOT_A_VERB, classAfterArticleOrPronoun, classFromWordBefore, usualClass } from '../text/degree-words';
import { QUESTION_WORD, isQuestionWord } from '../text/question-words';
import { isBeforeHindiSecondVerb, isHindiSecondVerb } from '../text/hindi-second-verb';
import { surely } from '../text/sure-class';
import { classByNeighbours, classByOwnRules } from '../text/verb-or-noun';
import { wordClassInSentence } from '../text/english-word-class';
import { grammarLists } from '../text/grammar-lists';
import { grammarWords } from '../phrases/grammar-words';
import { grammarSensesOf } from '../dictionary/grammar-senses';
import { targetLanguage } from '../translate/translator';
import { ADJECTIVE_OF_ITS_NOUN } from '../text/degree-words';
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
/**
 * A word with the article right after a noun that has it too, or after a plural with a pronoun (تصميماتهم), or after غير
 * "not": it describes that noun. القبعات غير العملية is "impractical hats", where عملية alone is "process", and الحافة
 * العريضة "the wide edge", where عريضة is "petition". In 1,997 sentences of news, 1,741 of the 3,127 words that stand so
 * are listed as adjectives (25 Dec 2026).
 */
const ARABIC_AFTER_ITS_NOUN = /(?:(?<![\p{L}\p{M}])[وف]?(?:[بك]?ال|لل)[\p{L}\p{M}]{2,}|ات(?:ه|ها|هم|هن|هما|ك|كم|نا|ي)|(?<![\p{L}\p{M}])[وف]?[بل]?غير)\s$/u;
/** Whether the words before end in a noun that a following word with the article describes: not in "who" or "now", which carry none. */
const followsItsNoun = (before: string): boolean =>
  ARABIC_AFTER_ITS_NOUN.test(before) && !ARABIC_NOT_ARTICLE.has(/[\p{L}\p{M}]+(?=\s$)/u.exec(before)?.[0] ?? '');
/** An Arabic word printed with a tanween (شعورًا, معلمةٌ): only nouns, adjectives and adverbs take one, never a verb. */
const ARABIC_TANWEEN = /[\u064B-\u064D]\u0651?ا?$|\u064B\u0651?ى$/u;
/**
 * Prepositions, "all" and "some": the word after one is a noun, an adjective or a name, never a verb. من أثر الكوارث is
 * "from the effect of the disasters", where أثر alone was "to influence" (25 Dec 2026).
 */
const ARABIC_BEFORE_A_NOUN = /(?<![\p{L}\p{M}])[وف]?(?:من|في|على|إلى|عن|مع|بين|بعد|قبل|خلال|منذ|حول|ضد|نحو|دون|بدون|عند|لدى|تحت|فوق|عبر|كل|بعض)\s$/u;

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
  if (primaryLanguage(lang) === 'hi') {
    if (isHindiSecondVerb(before, word)) return surely('helping verb');
    if (isBeforeHindiSecondVerb(word, after)) return 'verb';
  }
  if (isQuestionWord(before, lang, word, after)) return QUESTION_WORD;
  const isGrammarWord = grammarWords(lang);
  const grammarWord = isGrammarWord(lower);
  if (primaryLanguage(lang) === 'ar' && !grammarWord && ARABIC_ARTICLE.test(lower) && !ARABIC_NOT_ARTICLE.has(lower)) return lower.startsWith('ال') && followsItsNoun(before) ? ADJECTIVE_OF_ITS_NOUN : NOUN_OR_ADJECTIVE;
  if (primaryLanguage(lang) === 'ar' && !grammarWord && (ARABIC_TANWEEN.test(word) || ARABIC_BEFORE_A_NOUN.test(before))) return NOT_A_VERB;
  // A grammar word too: "a close friend" is the adjective, not the preposition of "close to". Not one with HiLight's
  // own short definitions, which are in the order they are most often meant ("a story about": "on the subject of").
  const own = classByOwnRules(before, lang, word, after);
  if (own) return own;
  const read = grammarWord && grammarSensesOf(lang, word) ? undefined : wordClassInSentence(before, lang, word, after);
  if (read) return read;
  const placed = classFromWordBefore(before, lang, grammarWord, lower, after);
  if (placed) return placed;
  if (grammarWord) return classByNeighbours(before, lang, word, after, true);
  // Not a name ("la Unión Europea"), whose class the dictionary's own names are no help with.
  const afterArticle = /^\p{Lu}/u.test(word) ? undefined : classAfterArticleOrPronoun(before, lang, lower, after, isGrammarWord);
  return afterArticle ?? classByNeighbours(before, lang, word, after, false) ?? (untranslated(lang) ? usualClassHere(before, lang, lower) : undefined);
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
