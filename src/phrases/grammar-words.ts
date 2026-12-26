/**
 * Grammar words and the commonest words, for recognising a saved expression
 * in another shape (partial matches and variants, chunks.ts). A grammar word
 * may stand between the words of an expression and never counts as one of
 * its words; an expression found only through the commonest words is not
 * offered.
 *
 * Where the language's analyser marks grammar words (Japanese particles and
 * auxiliaries: a span's data-grammar, see highlighter.ts) that mark is used
 * as well. For the other languages there is no such data in the app (the
 * tables of forms give no word frequencies), so the grammar words are short
 * hand-written lists of articles, pronouns, prepositions, conjunctions,
 * auxiliaries and the most frequent adverbs (`phrases.grammarWords` in
 * src/languages/); any word of one letter counts
 * as one too. A language without a list takes every word of one or two
 * letters as a grammar word, Chinese, Japanese and Korean excepted (their
 * words are often one or two characters long): those take only their counted
 * list (12 Dec 2026, from Universal Dependencies treebanks).
 *
 * Since 11 Dec 2026 every language also has lists counted in real text
 * (src/text/grammar-lists.ts: its closed-class words, commonest adverbs and
 * commonest dictionary forms), so that what the hand-written lists did for a
 * few languages holds in all. The hand-written lists stay as additions: they
 * hold words the counted text lacks (Nynorsk forms, literary words).
 */
import { grammarLists } from '../text/grammar-lists';
import { primaryLanguage } from '../text/word-key';
import { readingDescriptionOf } from '../languages/reading/all';
import { known } from '../languages/shape';

/** Whether a word, or the dictionary form it follows, is a grammar word of the language. */
export function grammarWords(language: string): (word: string, form?: string) => boolean {
  const code = primaryLanguage(language);
  const counted = grammarLists(code);
  // No length rule: a one-character word is as often a content word (人, 水) as a grammar word (的, 了).
  if (readingDescriptionOf(code)?.phrases?.manyShortWords === 'yes') return (word, form) => counted.has('grammar', word) || (form !== undefined && counted.has('grammar', form));
  const typed = known(readingDescriptionOf(code)?.phrases?.grammarWords);
  const listed = (word: string) => typed?.has(word) === true || counted.has('grammar', word);
  if (!typed && !counted.any('grammar')) return (word) => [...word].length <= 2;
  return (word, form) => [...word].length === 1 || listed(word.toLowerCase()) || (form !== undefined && listed(form.toLowerCase()));
}

/**
 * The same, but only of words that a list names: where the language has no list, a word of two letters is most often
 * an ordinary one. Vietnamese cá "fish" was "euphemistic form of k (thousand)" and vị "taste" was "for the sake of",
 * because their grammar sense was taken over their first (found on 25 Dec 2026).
 */
export function listedGrammarWords(language: string): (word: string) => boolean {
  const code = primaryLanguage(language);
  return known(readingDescriptionOf(code)?.phrases?.grammarWords) || grammarLists(code).any('grammar') ? grammarWords(language) : () => false;
}

/** Whether a dictionary form is among the language's commonest words (or a grammar word). */
export function commonWords(language: string): (form: string) => boolean {
  const code = primaryLanguage(language);
  const list = known(readingDescriptionOf(code)?.phrases?.commonestWords);
  const counted = grammarLists(code);
  const grammar = grammarWords(language);
  return (form) => grammar(form) || (list?.has(form) ?? false) || (list?.has(form.toLowerCase()) ?? false) || counted.has('common', form.toLowerCase());
}
