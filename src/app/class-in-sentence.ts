/**
 * A word's class in its sentence, for the languages whose words no analyser classes: read off the word before it
 * (classFromWordBefore), else, where no sentence translation can choose among the word's senses, the class the word
 * is used as nearly always (usualClass). An English book read in English has no translation, so Wiktionary's first
 * sense, often its oldest, was all a reader saw: "This dress is long" showed the verb "to prepare oneself", "busy
 * playing" the noun "an occasion on which a song is played" (round 18, 15 Dec 2026). Where a translation exists, it
 * chooses, and a word's usual class would only hide the sense the sentence needs.
 */
import { classFromWordBefore, usualClass } from '../text/degree-words';
import { grammarLists } from '../text/grammar-lists';
import { grammarWords } from '../phrases/grammar-words';
import { targetLanguage } from '../translate/translator';

/** Whether a book in the language is read with no sentence translation: the reader's own language is the book's. */
function untranslated(lang: string): boolean {
  return targetLanguage(lang) === lang.toLowerCase().split('-')[0];
}

/** The class of `word` (as printed) after `before` (the sentence's text before it), when the words tell; else undefined. */
export function classInSentence(before: string, lang: string, word: string): string | undefined {
  const lower = word.toLowerCase();
  const grammarWord = grammarWords(lang)(lower);
  return classFromWordBefore(before, lang, grammarWord, lower) ?? (!grammarWord && untranslated(lang) ? usualClassHere(before, lang, lower) : undefined);
}

/**
 * The word's usual class, where its place leaves that class likely. Not for the end of a joined word ("native-like":
 * the whole word has a class of its own), nor a verb's class after a preposition, where a noun or adjective starts
 * ("levels of use", "of continued practice").
 */
function usualClassHere(before: string, lang: string, word: string): string | undefined {
  if (/-$/u.test(before)) return undefined;
  const usual = usualClass(word, lang);
  const last = before.toLowerCase().match(/\p{L}+(?=\s+$)/u)?.[0];
  return usual === 'verb' && last !== undefined && grammarLists(lang).has('prepositions', last) ? undefined : usual;
}
