/**
 * Which of a word's meanings fits its sentence, read off the sentence's
 * translation (follow-up F1): the meaning whose words the translation uses.
 * "La señora Potter era hermana…" → "Mrs Potter was the sister…": "was" is a
 * form of "be", so "to be" fits and "era, age" does not.
 *
 * Words are compared by their base form: for English, the irregular forms of
 * common verbs and the usual endings (-s, -es, -ies, -ed, -ing) are taken off;
 * for other languages the words are compared as they are, in lower case.
 */

import { MOST_WORDS, wordsAdded } from './word-by-translation';

/** English words that say nothing about which meaning fits. */
const FILLER = new Set(
  'a an the to of in on at by for with from as or and but not no be is it its this that these those one someone something sb sth etc'.split(' '),
);

/** Irregular English forms and their base form. */
const IRREGULAR: Record<string, string> = {
  was: 'be', were: 'be', is: 'be', are: 'be', am: 'be', been: 'be', being: 'be', "'s": 'be', "'re": 'be', "'m": 'be',
  had: 'have', has: 'have', having: 'have',
  did: 'do', does: 'do', done: 'do',
  went: 'go', gone: 'go', goes: 'go',
  saw: 'see', seen: 'see', made: 'make', said: 'say', took: 'take', taken: 'take', came: 'come', gave: 'give', given: 'give',
  knew: 'know', known: 'know', thought: 'think', told: 'tell', found: 'find', felt: 'feel', left: 'leave', kept: 'keep',
  began: 'begin', begun: 'begin', brought: 'bring', held: 'hold', stood: 'stand', heard: 'hear', meant: 'mean', met: 'meet',
  ran: 'run', sat: 'sit', spoke: 'speak', spoken: 'speak', wrote: 'write', written: 'write', got: 'get', gotten: 'get',
  became: 'become', fell: 'fall', fallen: 'fall', lay: 'lie', lain: 'lie', slept: 'sleep', woke: 'wake', woken: 'wake',
  could: 'can', would: 'will', should: 'shall', might: 'may', men: 'man', women: 'woman', children: 'child', feet: 'foot', teeth: 'tooth',
};

/** The base form of an English word, as near as its spelling shows. */
export function englishBase(word: string): string {
  const w = word.toLowerCase();
  if (IRREGULAR[w]) return IRREGULAR[w];
  if (w.length > 4 && w.endsWith('ies')) return `${w.slice(0, -3)}y`;
  if (w.length > 4 && w.endsWith('ied')) return `${w.slice(0, -3)}y`;
  if (w.length > 5 && w.endsWith('ing')) return undouble(w.slice(0, -3));
  if (w.length > 4 && w.endsWith('ed')) return undouble(w.slice(0, -2));
  if (w.length > 4 && /(?:ch|sh|ss|x|z)es$/.test(w)) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) return w.slice(0, -1);
  return w;
}

/** "stopp" → "stop"; "liv" stays (the -e taken off with -ed is matched by `same`). */
const undouble = (stem: string) => (/([b-df-hj-np-tv-z])\1$/.test(stem) && !/(?:ll|ss|ff|zz)$/.test(stem) ? stem.slice(0, -1) : stem);

/** Two base forms that are the same word: "liv" (from "lived") and "live". */
const same = (a: string, b: string) => a === b || `${a}e` === b || `${b}e` === a;

/** An English contraction's second part, a word of its own: "it's" is "it" and "'s" (is), "they're" "they" and "'re". */
const CONTRACTED = /^(\p{L}+)('(?:s|re|m|ve|ll|d))$/u;

function words(text: string): string[] {
  return (text.toLowerCase().replace(/’/g, "'").match(/[\p{L}']+/gu) ?? []).flatMap((w) => {
    const parts = w.match(CONTRACTED);
    return parts ? [parts[1]!, parts[2]!] : [w];
  });
}

/** The words of a meaning that can be matched: what is outside brackets, without filler unless it is all filler, as base forms. */
function meaningWords(meaning: string, english: boolean): string[] {
  const outside = words(meaning.replace(/\([^)]*\)/g, ' '));
  const telling = outside.filter((w) => !english || !FILLER.has(w) || w === 'be');
  // A meaning made only of such words is matched by them: the article ein is "a, an", der is "the" (first-page check of 8 Dec).
  return (telling.length > 0 ? telling : outside).map((w) => (english ? englishBase(w) : w));
}

/**
 * The index of the meaning the translation fits best: the one with most of its words in the translation; the
 * dictionary's order breaks a tie. -1 when no meaning shares a word with it. `target`: the translation's language.
 */
export function senseFittingTranslation(meanings: readonly string[], translation: string, target: string): number {
  const english = target === 'en';
  const said = words(translation).map((w) => (english ? englishBase(w) : w));
  let best = -1;
  let bestScore = 0;
  meanings.forEach((meaning, i) => {
    const own = new Set(meaningWords(meaning, english));
    let score = 0;
    for (const w of own) if (said.some((s) => same(s, w))) score++;
    if (score > bestScore) {
      best = i;
      bestScore = score;
    }
  });
  return best;
}

/**
 * A meaning that describes what a word does in the grammar rather than what it names: 的 "genitive case marker",
 * Japanese の "possessive particle", "used after a verb to …".
 */
const GRAMMAR_MEANING =
  /\b(?:particle|marker|suffix|prefix|nominali[sz]er|possessive|genitive|attributive|auxiliary|classifier|measure word|used (?:to|after|before|in|as|for|with|between|at|when)|indicat(?:es|ing))\b/i;

/** Whether a meaning describes a word's grammar job (a particle, a marker) rather than a thing or an act. */
export function grammarMeaning(meaning: string): boolean {
  return GRAMMAR_MEANING.test(meaning);
}

/** The translations of a word's sentence: with the word, and, when this device made it, without the word. */
export interface SentenceTranslations {
  whole: string;
  without: string | null;
  /** The language both are in. */
  to: string;
}

/**
 * The meaning that fits the word in its sentence, read off the sentence's translation; -1 when none does.
 * 1. The words the word itself adds to the translation ("Nadaban en el estanque" against "Nadaban en el": "pond").
 * 2. Else the whole translation, as before (F1).
 * 3. Else, when taking the word out adds or loses no telling word, the word does a grammar job: its first meaning
 *    that says so (的 in 美味的野草, "genitive case marker", not "bright; clear").
 */
export function fittingSense(meanings: readonly string[], translations: SentenceTranslations): number {
  if (meanings.length === 0) return -1;
  const { whole, without, to } = translations;
  const added = without === null ? null : wordsAdded(whole, without);
  if (added && added.length > 0 && added.length <= MOST_WORDS) {
    const own = senseFittingTranslation(meanings, added.join(' '), to);
    if (own >= 0) return own;
  }
  const inWhole = senseFittingTranslation(meanings, whole, to);
  if (inWhole >= 0) return inWhole;
  const english = to === 'en';
  const nothingAdded = added !== null && added.every((w) => english && FILLER.has(w.toLowerCase()));
  return nothingAdded ? meanings.findIndex(grammarMeaning) : -1;
}
