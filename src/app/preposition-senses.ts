/**
 * A preposition's meaning comes from the words around it (Ane, 11 Dec: "på" is "on", "at", "in" or "for" by the verb
 * or adjective before it). So outside a fixed expression, and when the sentence translation does not say which sense
 * is meant, the panel shows the preposition's usual senses side by side ("on, at, in") instead of one of them as if it
 * were certain. Which words are prepositions comes from the language's counted grammar lists (build-grammar-words),
 * else from the dictionary naming every sense a preposition.
 */
import { grammarLists } from '../text/grammar-lists';
import { modernForm } from '../forms/registry';

interface SenseLike {
  text: string;
  partOfSpeech: string;
}

/** The most senses named side by side. */
const MOST = 4;

const PREPOSITION = /^prep/i;

/** Whether the word is a preposition in this language. */
export function isPreposition(language: string, word: string, senses: readonly SenseLike[]): boolean {
  if (grammarLists(language).has('prepositions', modernForm(language, word.toLocaleLowerCase()))) return true;
  return senses.length > 0 && senses.every((sense) => PREPOSITION.test(sense.partOfSpeech));
}

/**
 * The preposition's usual senses side by side, each by its head word: "on, at, in" from "on", "on, against, touching;
 * hanging from…", "at (some abstract concepts)", "in (a language or dialect)". Null when that would be one sense only.
 */
export function prepositionRange(senses: readonly SenseLike[]): string | null {
  const own = senses.filter((sense) => PREPOSITION.test(sense.partOfSpeech));
  const heads: string[] = [];
  for (const sense of own.length > 0 ? own : senses) {
    const head = headWord(sense.text);
    if (head && !heads.includes(head)) heads.push(head);
    if (heads.length === MOST) break;
  }
  return heads.length > 1 ? heads.join(', ') : null;
}

/** A sense's first gloss, without what explains it: up to a bracket, a comma or a semicolon. */
function headWord(text: string): string {
  const head = text.split(/[(;,]/)[0]!.trim();
  return head.length > 0 && head.split(/\s+/).length <= 3 ? head : '';
}
