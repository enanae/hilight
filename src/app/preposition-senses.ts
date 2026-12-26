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
  /** HiLight's own short definition of a common grammar word (Definition.ownSense). */
  ownSense?: true;
}

/** The most senses named side by side. */
const MOST = 4;

const PREPOSITION = /^prep/i;

/**
 * Whether the word is a preposition in this language. Not a Japanese or Korean particle, though the counted lists have
 * them together (の, は, が; 의, 는): it marks what the word before it does, so the translation has no word for it, only
 * its neighbours'. Of 35 particles opened in modern sentences, five showed one, such as の "immediate" (24 Dec 2026).
 */
export function isPreposition(language: string, word: string, senses: readonly SenseLike[]): boolean {
  const own = senses.filter((sense) => sense.ownSense);
  if (own.some((sense) => sense.partOfSpeech === 'Particle') && !own.some((sense) => PREPOSITION.test(sense.partOfSpeech))) return false;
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

/**
 * Words that say in English how one thing stands to another: its prepositions, and what a preposition of another
 * language often becomes ("including" for blant, "while" for pendant, "instead" for statt, its "of" left off).
 */
const LINKING_WORDS = new Set(
  (
    // The main word of an English phrase that does the same: "in order to" (Swedish för att), "in the event of" (vid).
    'order event case addition basis view respect result midst benefit contrary opposite compared relative related notwithstanding using ex ' +
    'therefore however so though unless where mainly primarily lower upper bottom ' +
    'of in for on with at from by about after than into over off around through between under against during without per within upon among amongst across near behind except via toward towards beyond despite throughout onto besides ' +
    'before above below beneath underneath inside outside along alongside amid beside until till since past up down out as like unlike versus regarding concerning including excluding following ' +
    'while when whether if then later although because instead according accordance due depending thanks together'
  ).split(' '),
);

/**
 * Whether the sentence translation's words for a preposition can be its meaning there: one of them links two things.
 * When a preposition turned into no word of its own, the translation gave a word beside it: German aus "consisted",
 * Spanish de "rebounding". In 20,691 sentences of 20 languages this changes 409 prepositions: the translation's word
 * was right for 32 of them, one of the usual senses is for 367, and no language has fewer right (24 Dec 2026). Only
 * English is known; in another language the usual senses stand.
 */
export function saysPreposition(fromSentence: string | null, to: string): boolean {
  return to === 'en' && fromSentence !== null && fromSentence.toLowerCase().split(/\s+/).some((word) => LINKING_WORDS.has(word));
}
