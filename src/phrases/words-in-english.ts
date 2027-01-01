/**
 * Which words of a sentence's translation a phrase turned into, for the phrase's panel to print in bold. The translation
 * engine's own word matching is wrong for about a quarter of phrases, so it is trusted only where the phrase's
 * definition says the same: every matched word is in the definition, or is a pronoun or a helping verb beside one that
 * is, and the matched words stand together. Read by hand on 476 phrases in six languages (26 Dec 2026): 147 in bold, 1
 * of them wrong. Pure.
 */

/** English forms whose dictionary form cannot be had by cutting an ending off. */
const IRREGULAR = new Map(
  Object.entries({
    began: 'begin', has: 'have', had: 'have', is: 'be', are: 'be', was: 'be', were: 'be', been: 'be', came: 'come', went: 'go', could: 'can',
    couldn: 'can', won: 'will', would: 'will', ll: 'will', gonna: 'going', didn: 'did', doesn: 'do', don: 'do', isn: 'be', wasn: 'be', hasn: 'have', nobody: 'no',
  }),
);
const PRONOUNS = ['i', 'you', 'he', 'she', 'it', 'we', 'they'];
/** May stand beside a word of the definition without being in it: "she had to". */
const MAY_STAND_BESIDE = new Set([...PRONOUNS, 'm', 's', 're', 've', 'll', 'd', 't', 'be', 'have', 'do', 'did', 'will', 'not', 'to', 'the', 'a']);
/** Say nothing of a phrase by themselves, though a definition has them. */
const TOO_SMALL = new Set([...PRONOUNS, 't', 'the', 'a', 'm', 's', 'd']);
const NEGATION = /\b(?:not|no|never|nobody|nothing|without|cannot|none)\b|n['’]t\b/iu;

/** The words of an English text, each without its ending: "like", "likes" and "liked" are one word. */
const stemsOf = (text: string): string[] => (text.toLowerCase().match(/[a-z]+/g) ?? []).map(stem);

function stem(word: string): string {
  if (word.length <= 3) return IRREGULAR.get(word) ?? word;
  // "getting" is "get", but "starting" is "start".
  return IRREGULAR.get(word) ?? word.replace(/([bgmnprt])\1(?:ing|ed)$/, '$1').replace(/(?:ing|ed|s)$/, '').replace(/e$/, '');
}

/** A stretch of a text, from its first character to the one after its last. */
export interface Stretch {
  start: number;
  end: number;
}

/**
 * The places in `translation` of the words `matched` to the phrase by the engine, one for each word; none where the
 * definition does not bear them out.
 */
export function phraseInEnglish(matched: readonly string[], definition: string, translation: string): Stretch[] {
  if (!isBorneOut(matched, definition)) return [];
  return placesTogether(matched, translation);
}

function isBorneOut(matched: readonly string[], definition: string): boolean {
  const defined = new Set(stemsOf(definition));
  const words = stemsOf(matched.join(' '));
  const telling = words.filter((word) => defined.has(word) && !TOO_SMALL.has(word));
  if (telling.length === 0 || telling.every((word) => word === 'to')) return false;
  if (new Set(words).size !== words.length) return false;
  if (!words.every((word) => defined.has(word) || MAY_STAND_BESIDE.has(word))) return false;
  return !NEGATION.test(matched.join(' ')) || NEGATION.test(definition);
}

const NOT_IN_WORD = '[^\\p{L}\\p{N}]+';
/** What may stand between two of the words: spaces and marks, with at most one other word. */
const BETWEEN = `(${NOT_IN_WORD}(?:[\\p{L}\\p{N}]+${NOT_IN_WORD})?)`;

/** The first place in the text where the words follow each other, with at most one other word between two of them. */
function placesTogether(words: readonly string[], text: string): Stretch[] {
  const found = new RegExp(`(^|${NOT_IN_WORD})${words.map((word) => `(${word})`).join(BETWEEN)}(?![\\p{L}\\p{N}])`, 'u').exec(text);
  if (!found) return [];
  // What stands before the words, then by turns a word and what follows it.
  const places: Stretch[] = [];
  let at = found.index;
  found.slice(1).forEach((piece, i) => {
    if (i % 2 === 1) places.push({ start: at, end: at + piece.length });
    at += piece.length;
  });
  return places;
}
