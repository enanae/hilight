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

import { MOST_WORDS } from './word-by-translation';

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
 * The index of the first meaning that says all of `named`, one short sense in another dictionary ("can", "(bound form)
 * time"): every word of it outside brackets is among the meaning's own words. -1 when none does, or when `named` has
 * no word outside brackets. English only.
 */
export function meaningNaming(meanings: readonly string[], named: string): number {
  const wanted = meaningWords(named, true);
  if (wanted.length === 0) return -1;
  return meanings.findIndex((meaning) => {
    const own = meaningWords(meaning, true);
    return wanted.every((w) => own.some((o) => same(o, w)));
  });
}

/**
 * Word classes whose words often turn into no word of their own in a translation: they mark how other words relate
 * (的, の, 了, -님, a case ending), count (三頭: 頭) or point (the). As Wiktionary names its sections.
 */
const GRAMMAR_CLASSES = new Set(['particle', 'postposition', 'article', 'classifier', 'counter', 'suffix', 'affix', 'clitic', 'auxiliary', 'determiner', 'conjunction', 'preposition']);

/** A sense as the dictionary gives it: its definition and the word class of the section it is in ('' when unknown). */
export interface SenseLine {
  text: string;
  partOfSpeech: string;
  /** Set when the sense says what the word does instead of giving words for it (Definition.describes). */
  describes?: true;
}

/** The translation of a word's sentence, and the words the word itself turned into. */
export interface SentenceTranslations {
  whole: string;
  /**
   * The word's own words in the translation: by the engine's word alignment, else the words a translation without
   * the word lacks. [] when it turned into no word of its own; null when this device cannot tell.
   */
  own: string[] | null;
  /** The language the translation is in. */
  to: string;
}

/** The Wiktionary sections (lower case) each word class an analyser gives (Token.wordClass) is found under. */
const SECTIONS_OF_CLASS: Record<string, readonly string[]> = {
  noun: ['noun', 'proper noun'],
  pronoun: ['pronoun'],
  numeral: ['numeral', 'number'],
  verb: ['verb'],
  adjective: ['adjective', 'adjectival noun'],
  adverb: ['adverb'],
  determiner: ['determiner', 'adnominal', 'prenoun'],
  particle: ['particle', 'postposition'],
  auxiliary: ['auxiliary', 'suffix', 'copula'],
  // Korean 그리고 (a conjunctive adverb, MAJ) is under either.
  conjunction: ['conjunction', 'adverb'],
  interjection: ['interjection'],
  prefix: ['prefix'],
  suffix: ['suffix'],
};

/** The places of the senses in the word's class; null when the class is unknown or no sense is in it, so all count. */
function placesInClass(senses: readonly SenseLine[], wordClass: string | null | undefined): number[] | null {
  const sections = wordClass ? SECTIONS_OF_CLASS[wordClass.toLowerCase()] : undefined;
  if (!sections) return null;
  const places = senses.flatMap((sense, i) => (sections.includes(sense.partOfSpeech.toLowerCase()) ? [i] : []));
  return places.length > 0 ? places : null;
}

/**
 * The sense that fits the word in its sentence; -1 when nothing tells.
 * When the language's analyser gave the word's class in this sentence (`wordClass`, see Token.wordClass), only the
 * senses of that class are weighed, and the first of them is taken when the translation tells no more: Korean 이
 * before a noun is the determiner "this", not the noun "tooth". Then, read off the translation (when there is one):
 * 1. The word's own words in the translation choose: húmedo is "damp", era is "was" (ser, "to be").
 * 2. A word that turned into no word of its own (or only into "the", "of") does a grammar job: its first grammar
 *    sense (的 in 美味的野草: the particle, not the adjective "bright; clear").
 * 3. Only when the word's own words are not known: the whole translation, the sense sharing most words with it (F1).
 */
export function fittingSense(senses: readonly SenseLine[], translations: SentenceTranslations | null, wordClass?: string | null): number {
  const inClass = placesInClass(senses, wordClass);
  const places = inClass ?? senses.map((_, i) => i);
  const fit = translations ? senseReadOffTranslation(places.map((i) => senses[i]!), translations) : -1;
  if (fit >= 0) return places[fit]!;
  return inClass ? inClass[0]! : -1;
}

/** Word classes of words that carry meaning of their own, which a grammar word (en, för, kan) is seldom used as. */
const CONTENT_CLASSES = new Set([
  'noun', 'proper noun', 'adjective', 'adverb', 'numeral', 'number', 'abbreviation', 'initialism', 'acronym', 'letter', 'symbol', 'interjection',
]);

/**
 * For a grammar word of the language (grammar-words.ts) when nothing else tells: its first sense outside the classes
 * of content words, as the word is far more often used as the grammar word. Dutch kan is "can", not the noun "jug";
 * Swedish min is "my", not the abbreviation "minute"; för is "for", not the adverb "too"; Portuguese um is "a", not
 * the numeral "one". -1 when the first sense is already one, or when every sense is a content word's.
 */
export function grammarWordSense(senses: readonly SenseLine[]): number {
  const at = senses.findIndex((sense) => !CONTENT_CLASSES.has(sense.partOfSpeech.toLowerCase()));
  return at > 0 ? at : -1;
}

/** Of the senses, the one the translation fits (steps 1 to 3 of fittingSense); -1 when none does. */
function senseReadOffTranslation(senses: readonly SenseLine[], translations: SentenceTranslations): number {
  if (senses.length === 0) return -1;
  const { whole, own, to } = translations;
  const meanings = senses.map((sense) => sense.text);
  const telling = own?.filter((w) => to !== 'en' || !FILLER.has(w.toLowerCase())) ?? null;
  if (own && telling && telling.length > 0 && own.length <= MOST_WORDS) {
    const fit = senseFittingTranslation(meanings, own.join(' '), to);
    if (fit >= 0) return fit;
  }
  if (telling && telling.length === 0) return senses.findIndex(grammarSense);
  // Only when the word's own words are not known: the sentence's other words then choose, as best they can.
  return own === null ? senseFittingTranslation(meanings, whole, to) : -1;
}

/**
 * A sense that says what a word does rather than what it means: one in a grammar word class, one that gives no
 * English word, only a description in brackets (CC-CEDICT's "(used before a verb to indicate an action in progress)"),
 * or Wiktionary's description in place of a gloss (地: "Particle indicating the preceding word is used as an adverb").
 */
function grammarSense(sense: SenseLine): boolean {
  return GRAMMAR_CLASSES.has(sense.partOfSpeech.toLowerCase()) || /^\([^()]*\)$/.test(sense.text.trim()) || sense.describes === true;
}

/** The word's own words in its sentence's translation, as a stand-in definition when the dictionary has none; null when unknown. */
export function ownWords(translations: SentenceTranslations | null): string | null {
  const own = translations?.own;
  return own && own.length > 0 && own.length <= MOST_WORDS ? own.join(' ') : null;
}
