/**
 * Turkish nouns, adjectives and postpositions take chains of endings too: plural, "my/your/its", case, "the one
 * in", and "is/was" (karşısına: karşı + its + to; duvardaki: duvar + in + the one; gibiydi: gibi + was). Turkish's
 * table of forms keeps only spellings ranked in wordfreq (tools/build-forms.py), so on text never used for a check a
 * fifth of Turkish words showed no definition, most of them such forms of a word the table holds (sprint 2, 15 Dec
 * 2026). A spelling the table does not know is read as such a form where a dictionary word the table holds starts it
 * and the rest is a chain of these endings. A verb with verb endings to the end of the word is read first
 * (turkish-verbs.ts): "aldı" is "took", not "was red".
 */

const V = '[ıiuü]';
const A = '[ae]';
/** Plural -ler/-lar. */
const PLURAL = `(?:l${A}r)?`;
/** "My, your, his, our, your, their" (-im, -in, -(s)i, -imiz, -iniz, -leri), after a vowel without its own vowel. */
const POSSESSIVE = `(?:${V}?m${V}z|${V}?n${V}z|${V}?m|${V}?n|s?${V}|l${A}r${V})?`;
/** Case: at -de, from -den, to -(y)e, the -(y)i, of -(n)in, with -(y)le, as -ce or -çe, with the buffer n after "its". */
const CASE = `(?:n?[dt]${A}n|n?[dt]${A}|y?l${A}|n?[cç]${A}|[yn]?${V}n|[yn]?${A}|[yn]?${V})?`;
/** "The one in, the one of" -ki, after a place or a time. */
const ONE_OF = '(?:ki)?';
/** "Is, was, if, it seems" (-dir, -(y)di, -(y)se, -(y)miş), with a person after it (-(y)im, -sin, -(y)iz, -ler). */
const COPULA = `(?:y?[dt]${V}r|y?d${V}|y?s${A}|y?m${V}ş)?(?:y?${V}m|s${V}n${V}z|s${V}n|y?${V}z|l${A}r)?`;
/** A whole chain of them, which may be empty. A verb made into a noun takes the same (turkish-verbs.ts). */
export const NOUN_ENDING_CHAIN = `${PLURAL}${POSSESSIVE}${CASE}${ONE_OF}${COPULA}`;
const NOUN_ENDINGS = new RegExp(`^${NOUN_ENDING_CHAIN}$`, 'u');

/** The fewest letters of a stem; shorter stems are too often part of another word (ev "house" is in evet). */
const SHORTEST_STEM = 3;
/**
 * A stem this short is read off only before an ending that starts with a consonant (göz + leriyle): before a vowel
 * the vowel was most often the end of a longer word (çaputa is no çap + uta, sırıta no sır + ıta, rafine no raf).
 */
const SHORT_STEM = 3;
const STARTS_WITH_VOWEL = /^[aeıioöuü]/u;

/**
 * The stem as the dictionary writes it: a vowel ending turns a final ç, k, p, t into c, ğ, b, d (yargıcı: yargıç,
 * kitabı: kitap), and a b or c could also be written as printed.
 */
function stemsOf(printed: string): string[] {
  const last = printed.at(-1);
  const hard: Record<string, string> = { c: 'ç', ğ: 'k', b: 'p', d: 't', g: 'k' };
  const dictionary = last && hard[last] ? `${printed.slice(0, -1)}${hard[last]}` : null;
  return dictionary ? [printed, dictionary] : [printed];
}

/**
 * The dictionary word a Turkish spelling is a form of, read from its endings, or null. `isWord` says whether a
 * spelling is a dictionary word the language knows (the table of forms lists it as its own dictionary form). The
 * longest stem wins, so the fewest endings are read off.
 */
export function turkishNoun(spelling: string, isWord: (word: string) => boolean): string | null {
  for (let end = spelling.length - 1; end >= SHORTEST_STEM; end--) {
    const endings = spelling.slice(end);
    if (!NOUN_ENDINGS.test(endings)) continue;
    if (end <= SHORT_STEM && STARTS_WITH_VOWEL.test(endings)) continue;
    for (const stem of stemsOf(spelling.slice(0, end))) {
      if (isWord(stem)) return stem;
    }
  }
  return null;
}
