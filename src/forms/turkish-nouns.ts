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
/** A word's last vowel, where two consonants end it because an ending with a vowel follows (hacmini: hacim). */
const BEFORE_LOST_VOWEL = /([aeıioöuü])[^aeıioöuü][^aeıioöuü]$/u;
const ROUNDED = /[oöuü]/u;
const FRONT = /^[eiöü]/u;

/** The vowel a word lost before an ending, by Turkish harmony: front as the ending is (hacmi: i), rounded as the word is (boynu: u). */
function lostVowel(vowelBefore: string, endings: string): string {
  if (FRONT.test(endings)) return ROUNDED.test(vowelBefore) ? 'ü' : 'i';
  return ROUNDED.test(vowelBefore) ? 'u' : 'ı';
}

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

/** The stem with the vowel it lost before an ending with a vowel, or none. */
function withLostVowel(printed: string, endings: string): string[] {
  const vowelBefore = STARTS_WITH_VOWEL.test(endings) ? BEFORE_LOST_VOWEL.exec(printed)?.[1] : undefined;
  return vowelBefore ? [`${printed.slice(0, -1)}${lostVowel(vowelBefore, endings)}${printed.slice(-1)}`] : [];
}

/** Who it is about, after "is", "was" and "if" (müdürdük: we were). */
const PERSON = `(?:l${A}r|y?${V}m|m|n|k|y?${V}z|n${V}z|s${V}n(?:${V}z)?)?`;
/**
 * What is written onto a word that has its other endings already: "is", "was" and "if" (altındaydı: altında + was),
 * "while" (yaşındayken: yaşında + while), "the one" (gelecekteki: gelecekte + the one) and "with" (yoluyla: yolu + with, aslanla: aslan "lion" + with).
 */
const LAST_PART = new RegExp(`^(?:ki|yken|y?l${A}|(?:[dt]${V}r|y?d${V}|t${V}|ys${A})${PERSON})$`, 'u');
/** "Is", and "was" without its y: a verb can end so too (kaldır "lift", gelişti "developed"). */
const LIKE_A_VERB = new RegExp(`^(?:([dt]${V}r)|[dt]${V})${PERSON}$`, 'u');
/** "With" (kalemle, arabayla). */
const WITH = new RegExp(`^y?l${A}$`, 'u');
/** An end that is "in", "to" or "the" where it is written onto a word (ajanda "planner", also ajan "spy" + in). */
const LIKE_A_CASE = /(?:[ae]|y[ıiuü])$/u;
/** The plural (toplar: top "ball"). */
const SEVERAL = /l[ae]r$/u;
const PAST = /[dt][ıiuü]$/u;
const ENDS_IN_VOWEL = /[aeıioöuü]$/u;
/** The fewest letters before the last part, and before a -di ("saldı" is let go, not sal "raft" + was). */
const SHORTEST_BEFORE_LAST_PART = 3;
const SHORTEST_BEFORE_DI = 5;

const INFINITIVE = /m[ae]k$/u;
/**
 * The dictionary word of a spelling, from the words the table lists it under, or null. A word that is also another
 * word with one letter written onto it is itself: deve is "camel", rather than dev "giant" + to. With a longer ending
 * it is the shorter word: parası is para "money" + its, though the table lists it as a word too.
 */
export function wordListedFor(spelling: string, listed: readonly string[] | null, isWord: boolean): string | null {
  const first = listed?.[0];
  if (first === undefined) return isWord ? spelling : null;
  const isFormOfFirst = INFINITIVE.test(first) || (spelling.startsWith(first) && spelling.length > first.length + 1);
  return isWord && !isFormOfFirst ? spelling : first;
}

/** What the language knows: the dictionary word of a spelling it lists, whether one is such a word, or the stem of a verb. */
interface KnownWords {
  isWord(spelling: string): boolean;
  wordOf(spelling: string): string | null;
  isVerbStem(stem: string): boolean;
}

/**
 * The dictionary word of the spelling before the last part. Only a noun takes "with", and never after another case, so
 * a word that only looks like one is itself there: ajandayla is "with a planner", no form of ajan "spy".
 */
function wordBefore(before: string, part: string, known: KnownWords): string | null {
  const word = known.wordOf(before);
  if (word === null || !WITH.test(part)) return word;
  if (INFINITIVE.test(word)) return nounOfPlural(before, known) ?? word;
  return LIKE_A_CASE.test(before) && known.isWord(before) ? before : word;
}

/** The noun whose plural this is, or null: toplar is "balls" in toplarla, though it is also "he gathers". */
function nounOfPlural(spelling: string, { isWord, wordOf }: KnownWords): string | null {
  const one = spelling.replace(SEVERAL, '');
  if (one === spelling || !isWord(one)) return null;
  const word = wordOf(one);
  return word === null || INFINITIVE.test(word) ? one : word;
}

/** Whether the last part can stand after this spelling, and is no ending of a verb. */
function takesLastPart(before: string, part: string, { isWord, isVerbStem }: KnownWords): boolean {
  const likeAVerb = LIKE_A_VERB.exec(part);
  // Piştiyse is pişti "it cooked" + if: a verb's past, though pişti is a card game too. Kartıysa is kart "card" + its.
  if (part.startsWith('ys') && PAST.test(before) && isVerbStem(before.slice(0, -2)) && !isWord(before.slice(0, -1))) return false;
  // Hazırla is hazırla- "to prepare", though hazır is "ready"; kurmayla is kurma "setting up" + with, no kurmay "staff officer".
  if (part.startsWith('l')) {
    const isNounOfVerb = /m[ae]y$/u.test(before) && isVerbStem(before.slice(0, -3));
    const isOnlyAStem = isVerbStem(before) && !isWord(before);
    return !ENDS_IN_VOWEL.test(before) && !isVerbStem(before + part) && !isNounOfVerb && !isOnlyAStem;
  }
  // Olayla is olay "event" + with, kolaydı kolay "easy" + was: the y is the word's own.
  if (!likeAVerb) return part === 'ki' || (ENDS_IN_VOWEL.test(before) && !(part.startsWith('y') && isWord(`${before}y`)));
  const is = likeAVerb[1];
  // Hatırlatır "reminds" is hatırlat- with a verb's ending, no hatırla- "to remember" + is.
  if (is) return !isVerbStem(before + is) && !(is.startsWith('t') && isVerbStem(`${before}t`));
  // The t may be the word's own: kortu is kort "court" + its, yırtık yırt "tear" + a verb's ending.
  if (part.startsWith('t') && (isWord(`${before}t`) || isVerbStem(`${before}t`))) return false;
  return !ENDS_IN_VOWEL.test(before) && (part.startsWith('t') || before.length >= SHORTEST_BEFORE_DI) && !isVerbStem(before);
}

/**
 * The dictionary word of a spelling the table lists with one more part written onto it, or null. The table lists the
 * shorter spelling, so its answer is better than one read from every ending: dolardır is dolar "dollar", no form of
 * dolmak "to fill up".
 */
export function turkishWordBeforeLastPart(spelling: string, known: KnownWords): string | null {
  for (let end = spelling.length - 1; end >= SHORTEST_BEFORE_LAST_PART; end--) {
    const before = spelling.slice(0, end);
    const part = spelling.slice(end);
    if (!LAST_PART.test(part) || !takesLastPart(before, part, known)) continue;
    const word = wordBefore(before, part, known);
    if (word) return word;
  }
  return null;
}

/**
 * The dictionary word a Turkish spelling is a form of, read from its endings, or null. `isWord` says whether a
 * spelling is a dictionary word the language knows (the table of forms lists it as its own dictionary form). The
 * longest stem wins, so the fewest endings are read off. `lostVowels`: whether a vowel the word lost is put back
 * (hacmini: hacim), which version 2.5.0 did not do.
 */
export function turkishNoun(spelling: string, isWord: (word: string) => boolean, { lostVowels = true } = {}): string | null {
  return longestStem(spelling, stemsOf, isWord) ?? (lostVowels ? longestStem(spelling, withLostVowel, isWord) : null);
}

/** The longest word with nothing but endings after it, each stem read as `stemsOf` writes it. */
function longestStem(spelling: string, stemsOf: (printed: string, endings: string) => string[], isWord: (word: string) => boolean): string | null {
  for (let end = spelling.length - 1; end >= SHORTEST_STEM; end--) {
    const endings = spelling.slice(end);
    if (!NOUN_ENDINGS.test(endings)) continue;
    if (end <= SHORT_STEM && STARTS_WITH_VOWEL.test(endings)) continue;
    const word = stemsOf(spelling.slice(0, end), endings).find(isWord);
    if (word) return word;
  }
  return null;
}
