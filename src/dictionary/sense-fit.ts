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

import { englishBase, englishBases, sameBase as same } from './english-forms';
import { MOST_WORDS, farApart } from './word-by-translation';
import { ADJECTIVE_OF_ITS_NOUN, ADJECTIVE_BEFORE_VERB, BEFORE_NOUN } from '../text/degree-words';
import { NO_MEASURE_WORD } from '../text/chinese-class-in-context';
import { QUESTION_WORD } from '../text/question-words';
import { HELPER_NOT_ENDING } from '../text/analysers/japanese-word-class';
import { sureClass } from '../text/sure-class';
import { ANY_BUT_VERB, OBJECT_PRONOUN } from '../text/verb-or-noun';
import { isMadeFrom } from './arabic-word-class';
import { isProperNoun } from './head-facts';
import { isLetterName } from './letter-names';
import type { Definition } from '../types';

export { englishBase } from './english-forms';

/** English words that say nothing about which meaning fits. */
const FILLER = new Set(
  'a an the to of in on at by for with from as or and but not no be is it its this that these those one someone something sb sth etc'.split(' '),
);

/** An English contraction's second part, a word of its own: "it's" is "it" and "'s" (is), "they're" "they" and "'re". */
const CONTRACTED = /^(\p{L}+)('(?:s|re|m|ve|ll|d))$/u;

function words(text: string): string[] {
  return (text.toLowerCase().replace(/’/g, "'").match(/[\p{L}']+/gu) ?? []).flatMap((w) => {
    const parts = w.match(CONTRACTED);
    return parts ? [parts[1]!, parts[2]!] : [w];
  });
}

/** Whether one of a meaning's glosses, between commas and semicolons, is "be" alone: "to be (as a result of something)". */
function beAlone(meaning: string): boolean {
  return outsideNotes(meaning)
    .split(/[,;]/)
    .some((gloss) => {
      const said = words(gloss);
      return said.includes('be') && said.every((w) => FILLER.has(w) || w === 'there');
    });
}

/** The words of a meaning that can be matched: what is outside brackets, without filler unless it is all filler. */
function tellingWords(meaning: string, english: boolean): string[] {
  // A definition's 's is a possessive ("to pull someone's leg"), never "is": it would match "was" in the translation.
  const outside = words(outsideNotes(meaning)).filter((w) => !w.startsWith("'"));
  const telling = outside.filter((w) => !english || !FILLER.has(w) || w === 'be');
  // A meaning made only of such words is matched by them: the article ein is "a, an", der is "the" (first-page check of 8 Dec).
  return telling.length > 0 ? telling : outside;
}

/** The words of a meaning that can be matched (see tellingWords), as base forms. */
const meaningWords = (meaning: string, english: boolean): string[] => tellingWords(meaning, english).map((w) => (english ? englishBase(w) : w));

/**
 * The words of a meaning by their base form, each word once: "fire; the act of firing" says fire once, and does not fit
 * "Fire!" better than "fire" does (25 Dec 2026). The value says whether the meaning has the word only with -ing.
 */
function wordsOnce(meaning: string, english: boolean): Map<string, boolean> {
  const once = new Map<string, boolean>();
  for (const word of tellingWords(meaning, english)) {
    const base = english ? englishBase(word) : word;
    const known = [...once.keys()].find((other) => same(other, base)) ?? base;
    once.set(known, (once.get(known) ?? true) && isIngForm(word, english));
  }
  return once;
}

/** Whether an English word is an -ing form: "burning", not "thing". */
const isIngForm = (word: string, english: boolean) => english && word.endsWith('ing') && !same(word, englishBase(word));

/** Whether a meaning is a verb's: "to burn". */
const isVerbMeaning = (meaning: string) => /^to\s/iu.test(outsideNotes(meaning).trimStart());

/** The share of a gloss's telling words that the translation must have for the gloss to be what it says. */
const ENOUGH = 0.5;

/**
 * The glosses of an English meaning, between commas and semicolons, that the translation says: not one of which it only
 * has a word: "his life was hard" does not say "to be ashamed", nor "she gave it to her" "additional money given to the
 * employees" (Arabic starter book, 27 Dec 2026). Words that say nothing alone ("have", "he") count only in a gloss
 * made of nothing else: "to be", "will".
 */
function glossesSaid(meaning: string, said: readonly { base: string }[]): string[] {
  const glosses = withoutBrackets(meaning).replace(ABOUT_THE_WORD, ',').split(/[,;/]/u);
  const saysBe = said.some((one) => one.base === 'be');
  return glosses.filter(
    (gloss) =>
      (saysBe && beAlone(gloss)) ||
      shareSaid(gloss, said) >= ENOUGH ||
      // Of "to be convinced or certain or sure" each wording counts, when the translation has all of it.
      gloss.split(/\bor\b/u).some((wording) => shareSaid(wording, said) === 1),
  );
}

/** The share of a gloss's telling words that the translation has. */
function shareSaid(gloss: string, said: readonly { base: string }[]): number {
  // The word itself may stand in it, in its own letters (цепочка: "diminutive of цепь chain").
  const all = tellingWords(gloss, true).filter((w) => /^[a-z']/u.test(w));
  const telling = all.filter((w) => !SAYS_NOTHING.has(englishBase(w)));
  const counted = telling.length > 0 ? telling : all;
  const matched = counted.filter((w) => said.some((one) => same(one.base, englishBase(w))));
  return counted.length > 0 ? matched.length / counted.length : 0;
}

/** What a definition says about a word or name, not what the word means: only the name after it counts. */
const ABOUT_THE_WORD =
  /\b(?:a transliteration of(?: the English(?: (?:male|female|given|name|surname|and|or))*)?|equivalent to English|diminutive of|clipping of|short for)\b/giu;

/**
 * A meaning without its notes in brackets, brackets within brackets too. Square ones are notes as well: "to eat
 * [auxiliary avere]" says "eat" alone, else Italian mangiare was "to gnaw, to nibble, to eat away at" wherever the
 * translation had "eat" (Italian starter book, 28 Dec 2026).
 */
function outsideNotes(meaning: string): string {
  let outside = meaning;
  for (let before = ''; before !== outside; ) {
    before = outside;
    outside = outside.replace(/\([^()]*\)|\[[^[\]]*\]/g, ' ');
  }
  return outside;
}

/** The same, but the whole of a meaning that is all notes. */
function withoutBrackets(meaning: string): string {
  const outside = outsideNotes(meaning);
  return outside.trim() === '' ? meaning : outside;
}

/**
 * The index of the meaning the translation fits best: the one with most of its words in the translation; the
 * dictionary's order breaks a tie. -1 when no meaning shares a word with it. `target`: the translation's language.
 * `nounsForActs`: see SentenceTranslations.
 */
export function senseFittingTranslation(meanings: readonly string[], translation: string, target: string, helperBe = 0.5, nounsForActs = false): number {
  const english = target === 'en';
  const said = words(translation).flatMap((w) => (english ? englishBases(w) : [w]).map((base) => ({ base, ing: isIngForm(w, english) })));
  let best = -1;
  let bestScore = 0;
  // Whether the best meaning has its word only with -ing, where the translation has it otherwise.
  let bestIngOnly = false;
  meanings.forEach((meaning, i) => {
    // Only what the translation says of it counts: "is always busy working" is not "to work properly, to operate; to be
    // effective" because of its "is" (28 Dec 2026).
    const counted = english ? glossesSaid(meaning, said).flatMap(words).map(englishBase) : null;
    let score = 0;
    let ingOnly = false;
    // "be" beside other words is mostly a helper ("to be called", "to be different", "to be reprimanded") and matched
    // every "is" or "are": "Wat ben jij aan het doen?" ("What are you doing?") showed doen as "to be different" (first-
    // page check of 14 Dec). It counts half there, so that any word of the word's own wins; alone it still chooses
    // (stava in "stava facendo", "was doing": "to be doing something"; era: "to exist, there be").
    const helper = english && !beAlone(meaning) ? helperBe : 1;
    for (const [w, onlyIng] of wordsOnce(meaning, english)) {
      if (counted && !counted.some((other) => same(other, w))) continue;
      const matching = said.filter((s) => same(s.base, w));
      if (matching.length === 0) continue;
      score += w === 'be' ? helper : 1;
      if (onlyIng && !matching.some((s) => s.ing)) ingOnly = true;
    }
    // "El fuego quema", "Fire burns": to burn, not the noun "burning", listed first (25 Dec 2026).
    const verbForNoun = score === bestScore && bestIngOnly && !ingOnly && !nounsForActs && isVerbMeaning(meaning);
    if (score > bestScore || verbForNoun) {
      best = i;
      bestScore = score;
      bestIngOnly = ingOnly;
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
  /** Set when the sense is an editor's note on the word's use (Definition.note): a sentence never picks it. */
  note?: true;
  /** Set on HiLight's own short definition of a common grammar word (Definition.ownSense, grammar-senses.ts). */
  ownSense?: true;
  /** Set on a definition in simple words (Definition.simple, simple-english.ts). */
  simple?: true;
  /** Set on the sense the language's analyser gave the word in its sentence (Token.gloss), which names no class. */
  fromAnalyser?: true;
  /** The dictionary form whose sense this is, where it is not the word's own (Definition.of). */
  of?: string;
  /** Set on a sense of the word that this one is only made from ("verbal noun of"), not a form of (senses.ts). */
  ofItsRoot?: true;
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
  /**
   * Set for a language that says with a noun what English says with a verb: Arabic سماعه, "hearing it", is "to hear it" in
   * the translation and still the noun.
   */
  nounsForActs?: true;
  /**
   * The word's own words in a translation of its clause alone (the words between the punctuation marks around it),
   * when the clause is not the whole sentence: a second reading, which comes first (see fittingSense). Absent when
   * there is no such clause, or it is not translated yet.
   */
  clause?: string[] | null;
  /**
   * Set when the engine's mark around the word came back empty but the word adds words to the translation, which
   * are then `own`: the word is read by them first, and as a grammar word when they fit no sense.
   */
  emptyMark?: true;
  /**
   * Where each word of `own` stands in the sentence, when they were read off a translation without the word. Words far
   * apart may still fit a sense, but together they are no definition.
   */
  places?: number[];
}

/** The Wiktionary sections (lower case) each word class an analyser gives (Token.wordClass) is found under. */
const SECTIONS_OF_CLASS: Record<string, readonly string[]> = {
  noun: ['noun', 'proper noun'],
  // After a preposition or "the" (NOUN_OR_NUMBER, degree-words.ts).
  'noun or number': ['noun', 'proper noun', 'numeral', 'number'],
  'proper noun': ['proper noun', 'noun'],
  pronoun: ['pronoun'],
  [OBJECT_PRONOUN]: ['pronoun'],
  numeral: ['numeral', 'number'],
  verb: ['verb'],
  adjective: ['adjective', 'adjectival noun'],
  adverb: ['adverb'],
  // An Arabic word with the article al- (class-in-sentence.ts).
  'noun or adjective': ['noun', 'proper noun', 'adjective', 'adjectival noun'],
  // An Arabic word printed with a tanween (class-in-sentence.ts).
  'noun, adjective or adverb': ['noun', 'proper noun', 'adjective', 'adjectival noun', 'adverb'],
  // After a word such as muy or très (degree-words.ts).
  'adjective or adverb': ['adjective', 'adverb', 'adjectival noun'],
  article: ['article', 'determiner'],
  determiner: ['determiner', 'adnominal', 'prenoun'],
  particle: ['particle', 'postposition'],
  auxiliary: ['auxiliary', 'suffix', 'copula'],
  [HELPER_NOT_ENDING]: ['auxiliary'],
  // Korean 그리고 (a conjunctive adverb, MAJ) is under either.
  conjunction: ['conjunction', 'adverb'],
  interjection: ['interjection'],
  // Thai ให้ "to (somebody)" and ยัง "to, towards" (thai-class-in-context.ts), the only words given this class.
  preposition: ['preposition'],
  // A Korean counter after a number (19일, 29도; korean-kiwi.ts).
  counter: ['counter', 'classifier'],
  // A Chinese measure word after a number (chinese-class-in-context.ts).
  classifier: ['classifier', 'counter'],
  prefix: ['prefix'],
  suffix: ['suffix'],
};

/** The classes that say an Arabic word is no verb by the way it is written. */
const WRITTEN_AS_NO_VERB = new Set(['noun or adjective', 'noun, adjective or adverb']);

/**
 * For an Arabic word written as no verb, the senses that are the word's own, where it has any: those of the word it is
 * made from share its root, and the translation chose them by that word's other meanings. التعقيد "complexity" showed
 * عقد "making of magic knots" for a sentence with "making", and شعورًا "feeling" شعر "to sense" (24 Dec 2026). None where the only senses left say "verbal noun of" its verb: the
 * verb's meaning tells more (في جعل "in making", 25 Dec 2026).
 */
function ownPlaces(senses: readonly SenseLine[], places: number[], wordClass: string | null | undefined): number[] {
  if (!wordClass || !WRITTEN_AS_NO_VERB.has(wordClass)) return places;
  const own = places.filter((i) => !senses[i]!.ofItsRoot && !isMadeFrom(senses[i]!));
  if (own.length > 0) return own;
  return places.every((i) => isMadeFrom(senses[i]!)) ? [] : places;
}

/** The places of the senses in the word's class; null when the class is unknown or no sense is in it, so all count. */
function placesInClass(senses: readonly SenseLine[], wordClass: string | null | undefined): number[] | null {
  if (wordClass === BEFORE_NOUN) return placesInClass(senses, 'adjective') ?? placesInClass(senses, 'numeral') ?? placesInClass(senses, 'noun');
  if (wordClass === ADJECTIVE_OF_ITS_NOUN) return placesInClass(senses, 'adjective') ?? placesInClass(senses, 'noun or adjective');
  if (wordClass === ADJECTIVE_BEFORE_VERB) return orNull([...(placesInClass(senses, 'adjective') ?? []), ...(placesInClass(senses, 'verb') ?? [])]);
  if (wordClass === ANY_BUT_VERB) return orNull(senses.flatMap((sense, i) => (VERB_SECTIONS.has(sense.partOfSpeech.toLowerCase()) ? [] : [i])));
  if (wordClass === QUESTION_WORD) return orNull(senses.flatMap((sense, i) => (sense.ownSense && ASKS.test(sense.text) ? [i] : [])));
  const sure = sureClass(wordClass);
  const sections = sure ? [sure] : wordClass ? SECTIONS_OF_CLASS[wordClass.toLowerCase()] : undefined;
  if (!sections) return null;
  // The analyser's own sense was picked for the word as that class (Korean 창 "window", not the noun "spear").
  const places = senses.flatMap((sense, i) => (sense.fromAnalyser || sections.includes(sense.partOfSpeech.toLowerCase()) ? [i] : []));
  const own = ownPlaces(senses, places, wordClass);
  return orNull(own);
}

const VERB_SECTIONS: ReadonlySet<string> = new Set(['verb', 'auxiliary']);
/** HiLight's own "what", "how", "why", "(with) what", "which, what kind of" and "who (in a question)". */
const ASKS = /^(?:\(?with\)? )?(?:what|how|why|which, what kind|who \(in a question)\b/u;
const orNull = (places: number[]): number[] | null => (places.length > 0 ? places : null);

/** Whether a sense is a name's while the word is printed with a small letter: Russian "в первом томе" is "volume", not Tom (29 Dec 2026). */
export const isNameInSmallLetters = (sense: Pick<SenseLine, 'partOfSpeech'>, printed: string | undefined): boolean =>
  /^\p{Ll}/u.test(printed ?? '') && isProperNoun(sense.partOfSpeech);

/**
 * The sense that fits the word in its sentence; -1 when nothing tells.
 * When the language's analyser gave the word's class in this sentence (`wordClass`, see Token.wordClass), only the
 * senses of that class are weighed, and the first of them is taken when the translation tells no more: Korean 이
 * before a noun is the determiner "this", not the noun "tooth". Then, read off the translation (when there is one):
 * 1. The word's own words in the translation choose: húmedo is "damp", era is "was" (ser, "to be"). Its words in
 *    the translation of its clause alone, when they say something, come before its words in the whole sentence's:
 *    a small translation model reads a word in a long sentence wrongly more often than in its own clause ("Ni que iba
 *    a pasar las próximas semanas…" came back "it was going to happen the next few weeks", its clause "he was going
 *    to spend the next few weeks", check of 10 Dec 2026).
 * 2. A word that turned into no word of its own (or only into "the", "of") does a grammar job: its first grammar
 *    sense (的 in 美味的野草: the particle, not the adjective "bright; clear"). So does one whose empty mark was
 *    checked against the translation without it, when the words it adds there fit no sense.
 * 3. Only when the word's own words are not known: the whole translation, the sense sharing most words with it (F1).
 */
export function fittingSense(senses: readonly SenseLine[], translations: SentenceTranslations | null, wordClass?: string | null, printed?: string): number {
  // A letter's name is never the sense a sentence picks while there is another (letter-names.ts).
  // Nor is an editor's note on the word's use, when its words happen to be the translation's.
  const usable = senses.flatMap((sense, i) => (isLetterName(sense.text) || sense.note || isNameInSmallLetters(sense, printed) ? [] : [i]));
  // A grammar word with HiLight's own short definitions is read by them alone: the translation or the word's class
  // choose among them, never a dictionary sense over them. Hindi का was "made of" (the translation's "of"), Danish i a
  // time sense, English to "towards" (round 8, 14 Dec 2026).
  // Not a counter spelled like a grammar word (Korean 29도 "29 degrees", where 도 alone is "also").
  // Nor a sense as a noun where the analyser reads a particle: the の of 羽根の色 "the colour of the feather" was "one, the
  // one", its use as a noun (赤いの "the red one"), as soon as the translation held a "one" (24 Dec 2026).
  const particle = wordClass === 'Particle' && usable.some((i) => senses[i]!.ownSense && senses[i]!.partOfSpeech === 'Particle');
  const ownSenses = wordClass === 'Counter' ? [] : usable.filter((i) => senses[i]!.ownSense && !(particle && senses[i]!.partOfSpeech === 'Noun'));
  const own = wordClass === NO_MEASURE_WORD ? orAll(ownSenses, (i) => senses[i]!.partOfSpeech !== 'Classifier') : ownSenses;
  const words = own.length > 0 ? own : usable;
  const inClass = placesInClass(senses, wordClass)?.filter((i) => words.includes(i)) ?? null;
  const sureOfClass = (CLASSES_SURE.has(wordClass ?? '') || sureClass(wordClass)) && inClass?.some((i) => senses[i]!.ownSense);
  const named = translations ? ownSenseNamed(senses, sureOfClass ? inClass! : words, translations) : -1;
  if (named >= 0) return named;
  const places = inClass && inClass.length > 0 ? inClass : words.length > 0 ? words : senses.map((_, i) => i);
  const fit = translations ? senseReadOffTranslation(places.map((i) => senses[i]!), translations) : -1;
  if (fit >= 0) return places[fit]!;
  const outside = inClass && places === inClass && translations ? senseOfAnotherClass(senses, words, inClass, wordClass, translations) : -1;
  if (outside >= 0) return outside;
  // A form's own rare verb is not in simple words, the verb it is a form of is: "spoke" is speak, not "to furnish with
  // spokes", and "drove" is drive, not "to herd cattle" (English round 2, 23 Dec 2026).
  // Nor is a class the word is rarely used in: "these words reveal a shift", read as a noun, is still "to make known".
  const likely = wordClass === 'proper noun' ? inClass : [...(inClass ?? []), ...words];
  if (inClass && inClass.length > 0) return likely?.find((i) => senses[i]!.simple) ?? inClass[0]!;
  return own.length > 0 ? own[0]! : -1;
}

/**
 * The classes that only rules right 19 times in 20 give (text/verb-or-noun.ts): the translation chooses among the word's
 * own senses of that class alone. Italian "lo guardò" was "the", "le nostre vite" "to her", and Swedish "sex vårtsvin",
 * six warthogs, "sex", because some other word of the translation named that sense; and the そう of 降るそうだ, "they say
 * it will rain", was "looks". Not the other classes: where the rule guesses, as for Scandinavian som, the translation
 * is right more often (news in 21 languages, 28 Dec 2026).
 */
const CLASSES_SURE: ReadonlySet<string> = new Set(['article', 'numeral', OBJECT_PRONOUN, HELPER_NOT_ENDING]);

/** The classes of words with a meaning of their own, which a table or a neighbouring word can give wrongly. */
const CLASSES_IN_DOUBT = new Set(['noun', 'noun or number', 'verb', 'adjective', 'adverb', 'adjective or adverb']);

/**
 * The sense of another class that the word's own words in the translation name, where no sense of its class does: -1 when
 * none does. The translation has read the word in its sentence too: Italian presto, "soon", taken for a verb was "to
 * lend", and Portuguese livro, "book", "to save" (starter books, 28 Dec 2026).
 */
function senseOfAnotherClass(senses: readonly SenseLine[], places: readonly number[], inClass: readonly number[], wordClass: string | null | undefined, translations: SentenceTranslations): number {
  if (!wordClass || !CLASSES_IN_DOUBT.has(wordClass.toLowerCase()) || translations.emptyMark || senses.some((sense) => sense.fromAnalyser)) return -1;
  const own = translations.own?.filter((word) => !SAYS_NOTHING.has(word.toLowerCase())) ?? [];
  if (own.length === 0 || translations.own!.length > MOST_WORDS) return -1;
  const fit = senseFittingTranslation(places.map((i) => senses[i]!.text), own.join(' '), translations.to);
  // Only a sense the dictionary gives before those of the class: a later one is the rarer use of the word.
  return fit >= 0 && places[fit]! < inClass[0]! ? places[fit]! : -1;
}

/** Those that pass the test, or all of them where none does. */
function orAll(places: readonly number[], passes: (place: number) => boolean): number[] {
  const passing = places.filter(passes);
  return passing.length > 0 ? passing : [...places];
}

/**
 * The first of the app's own grammar-word senses (grammar-senses.ts) that gives one of the word's own words in the
 * translation, as it gives it: -1 when none does. The words that say nothing about a content word's sense ("by",
 * "to", "of", "I") are exactly what a grammar word turns into, and its own senses are short lists of them, so Swedish
 * av is "by" in a passive sentence and att "to (before a verb)" before an infinitive, where the dictionary order gave
 * "of" and "that" (held-out check, 14 Dec 2026). Before the analyser's word class: Chinese 我 tagged as a noun was
 * "a surname". Only a short reading counts, as in step 1.
 */
function ownSenseNamed(senses: readonly SenseLine[], places: readonly number[], translations: SentenceTranslations): number {
  const readings = [translations.clause, translations.own].filter((own): own is string[] => !!own && own.length > 0 && own.length <= MOST_WORDS);
  for (const reading of readings) {
    const said = new Set(reading.map((word) => word.toLowerCase()));
    for (const i of places) {
      const sense = senses[i]!;
      if (!sense.ownSense) continue;
      const given = senseWords(sense);
      if (given.some((word) => word && said.has(word))) return i;
    }
  }
  return -1;
}

/**
 * The words one of the app's own senses gives for the word: without its notes, and without the "to" of a verb. That "to"
 * is only how a verb is written: Chinese 上, "to" in the translation, was "to go up" and not "on" (25 Dec 2026).
 */
function senseWords(sense: SenseLine): string[] {
  const plain = sense.text.replace(/\([^)]*\)/gu, ' ').toLowerCase();
  return (sense.partOfSpeech === 'Verb' ? plain.replace(/(^|[,;])\s*to\s+/gu, '$1') : plain).split(/[\s,;/]+/u);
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
 * `follows`: the word whose level the word shows (its usual dictionary form), where the table of forms knows it. Only
 * the word's own senses and that word's count: the grammar word is that word, never another word it is also a form
 * of. Else another word spelled the same won with a verb's sense, the first outside the content classes: French plus
 * showed plaire "to please", Swedish här the rare verb hä (round 7 check, 14 Dec 2026). A verb sense of the word's
 * own after a content sense is not taken either: English why showed "to ask (someone) the question why", well "to
 * issue forth, as water".
 */
export function grammarWordSense(senses: readonly SenseLine[], follows?: string): number {
  const followed = follows?.toLowerCase();
  // The word's own senses always count (Norwegian dens: its own line "it; that", though its level word is den).
  const ofFollowed = (sense: SenseLine) => followed === undefined || sense.of === undefined || sense.of.toLowerCase() === followed;
  // A verb sense of the word's own, listed after its content senses, is a rare use made from it ("to why", "to
  // well up"), not its grammar job; a verb's sense counts when the word is a form of that verb (kan: kunnen).
  const rareOwnVerb = (sense: SenseLine) => sense.of === undefined && sense.partOfSpeech.toLowerCase() === 'verb';
  const content = (sense: SenseLine) => CONTENT_CLASSES.has(sense.partOfSpeech.toLowerCase());
  if (senses[0] && !content(senses[0])) return -1;
  const at = senses.findIndex((sense) => ofFollowed(sense) && !rareOwnVerb(sense) && !content(sense));
  return at > 0 ? at : -1;
}

/**
 * Words that, alone, say nothing about a word's sense: a clause translated alone often gains a subject or a helping
 * verb ("tocó" alone is "he touched", "passait sur la route" "was on the road"), and those must not choose.
 */
const SAYS_NOTHING = new Set([
  ...FILLER,
  ...'i you he she we they me him her us them my your his our their was were are been have has had do did will would can could shall should may might must'.split(' '),
]);

/** Whether the word turned into nothing but words that say nothing alone: "had to", "was", "you". */
const onlyHelpers = (own: readonly string[], to: string): boolean => to === 'en' && own.flatMap(words).every((word) => word.startsWith("'") || SAYS_NOTHING.has(word));

/**
 * Whether each gloss of a verb's meaning is made of such words: "to be", "to have to". They fit such a translation; "to have,
 * to eat" does not, which Korean 하다 "to do" was wherever the translation held "had to" (starter book, 27 Dec 2026).
 * A gloss that only says what the verb helps with counts for nothing: haber, "to have; forms the perfect aspect".
 */
const isHelper = (meaning: string): boolean =>
  withoutBrackets(meaning)
    .split(/[,;/]/u)
    .filter((gloss, i) => i === 0 || !/^\s*forms\b/u.test(gloss))
    .every((gloss) => words(gloss).every((word) => SAYS_NOTHING.has(word) || word === 'there' || word === 'able'));

/** Whether the word turned into "do", and a gloss of the verb's meaning is that alone: "You did that" is German machen, "to do, perform". */
const doIsMeant = (meaning: string, own: readonly string[]): boolean =>
  own.flatMap(words).some((word) => englishBase(word) === 'do') &&
  withoutBrackets(meaning)
    .split(/[,;/]/u)
    .some((gloss) => words(gloss).join(' ') === 'to do');

/** Of the senses, the one the translation fits (steps 1 to 3 of fittingSense); -1 when none does. */
function senseReadOffTranslation(senses: readonly SenseLine[], translations: SentenceTranslations): number {
  if (senses.length === 0) return -1;
  const { whole, own, to, clause, nounsForActs } = translations;
  // A description of the word's use is matched by no words while a sense gives words for it: krijgen's "Used to form a
  // passive sentence with…" and não's "used to emphasise…" shared words with any sentence (first-page check, 14 Dec).
  // It is still the grammar sense of step 2.
  const glossed = senses.some((sense) => !sense.describes);
  const meanings = senses.map((sense) => (glossed && sense.describes ? '' : sense.text));
  // The analyser has read the word in its sentence, so a helper "be" says nothing against it: Korean 갔었다 "went" was "to
  // be knocked out", and 됐을 "became" was "to be permissible", when the translation held "was" (25 Dec 2026).
  const helperBe = senses.some((sense) => sense.fromAnalyser) ? 0 : undefined;
  if (clause && clause.length <= MOST_WORDS && clause.some((w) => !SAYS_NOTHING.has(w.toLowerCase()))) {
    const fit = senseFittingTranslation(meanings, clause.join(' '), to, helperBe, nounsForActs);
    if (fit >= 0) return fit;
  }
  const telling = own?.filter((w) => to !== 'en' || !FILLER.has(w.toLowerCase())) ?? null;
  if (own && telling && telling.length > 0 && own.length <= MOST_WORDS) {
    // The analyser's own sense stays in the choice: Korean 있어요 "to be; to stay" is what "are" says.
    const counts = (meaning: string, i: number) => !isVerbMeaning(meaning) || isHelper(meaning) || doIsMeant(meaning, own) || senses[i]!.fromAnalyser;
    const weighed = onlyHelpers(own, to) ? meanings.map((meaning, i) => (counts(meaning, i) ? meaning : '')) : meanings;
    const fit = senseFittingTranslation(weighed, own.join(' '), to, helperBe, nounsForActs);
    if (fit >= 0) return fit;
  }
  // The analyser has read the word in its sentence: Korean 한 before a noun is "one", which "An elephant" says too, not
  // the first other sense of a determiner, "about, around" (Korean starter book, 27 Dec 2026).
  if ((telling && telling.length === 0) || translations.emptyMark) return senses.findIndex((sense) => sense.fromAnalyser || grammarSense(sense));
  // Only when the word's own words are not known: the sentence's other words then choose, as best they can.
  // There a helper "be" counts for nothing: it is most often another clause's ("She went to the big chair… and said:
  // 'This chair is not comfortable'" chose aller's "to be going (to)" over "to go"; re-measure of 14 Dec).
  return own === null ? senseFittingTranslation(meanings, whole, to, 0, nounsForActs) : -1;
}

/** Labels of a sense the language hardly uses now. */
const RARE = /^(?:uncommon|rare|obsolete|archaic|dated|nonstandard)$/i;

/** Whether every one of the meanings is marked as hardly used now: "(uncommon) bend, turn", all través has alone. */
export function onlyRareSenses(definitions: readonly Definition[]): boolean {
  const meanings = definitions.filter((d) => !d.formOf);
  const rare = (d: Definition) => (d.labels ?? []).some((label) => RARE.test(label.trim())) || /^\((?:uncommon|rare|obsolete|archaic|dated)\b/i.test(d.text);
  return meanings.length > 0 && meanings.every(rare);
}

/**
 * Whether the word's own words in its sentence's translation fit none of its senses, where they say something: the
 * translation then stands in for a definition that cannot be the one meant (see onlyRareSenses for when). Words that
 * stand far apart, those that say nothing counted too, are too uncertain to overrule the dictionary (Danish "end",
 * than, showed "protesters’", 23 Dec 2026).
 */
export function translationFitsNoSense(senses: readonly SenseLine[], translations: SentenceTranslations | null): boolean {
  if (!translations || senses.length === 0 || translations.emptyMark) return false;
  const { own, clause, to } = translations;
  const telling = own?.filter((w) => !SAYS_NOTHING.has(w.toLowerCase())) ?? [];
  if (!own || telling.length === 0 || own.length > MOST_WORDS || farApart(translations.places ?? [])) return false;
  const meanings = senses.map((sense) => sense.text);
  if (senseFittingTranslation(meanings, own.join(' '), to) >= 0) return false;
  return !(clause && clause.length <= MOST_WORDS && senseFittingTranslation(meanings, clause.join(' '), to) >= 0);
}

/**
 * Whether the sentence's translation reads the word as a name: it keeps the word as printed, capital and all, and
 * none of the dictionary's senses fits it there (round 9 of the root-cause check, 14 Dec: Spanish "Baba" in "Baba
 * tiene hambre" is "Baba is hungry", not "drool"). The word's own words in the translation say it where this device
 * has them; else the whole translation, where any sense found in it keeps the dictionary's reading ("il Nord": "the
 * North" fits "north"). Never for a word printed without a capital, or in capitals throughout (an abbreviation).
 */
export function translationKeepsName(printed: string, senses: readonly SenseLine[], translations: SentenceTranslations | null): boolean {
  if (senses.length === 0 || !translationKeepsWord(printed, translations)) return false;
  const { whole, own, to } = translations!;
  const meanings = senses.map((sense) => sense.text);
  if (own && own.length > 0) return own.includes(printed) && senseFittingTranslation(meanings, own.join(' '), to) < 0;
  return senseFittingTranslation(meanings, whole, to) < 0;
}

/**
 * Whether the sentence's translation keeps the word as printed, capital and all, whatever the dictionary says of it.
 * Never for a word printed without a capital, or in capitals throughout (an abbreviation).
 */
export function translationKeepsWord(printed: string, translations: SentenceTranslations | null): boolean {
  if (!translations || translations.emptyMark) return false;
  const first = [...printed][0] ?? '';
  if (first === first.toLowerCase() || !/\p{Ll}/u.test(printed)) return false;
  return new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])${printed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{M}\\p{N}])`, 'u').test(translations.whole);
}

/**
 * A sense that says what a word does rather than what it means: one in a grammar word class, one that gives no
 * English word, only a description in brackets (CC-CEDICT's "(used before a verb to indicate an action in progress)"),
 * or Wiktionary's description in place of a gloss (地: "Particle indicating the preceding word is used as an adverb").
 */
function grammarSense(sense: SenseLine): boolean {
  return GRAMMAR_CLASSES.has(sense.partOfSpeech.toLowerCase()) || /^\([^()]*\)$/.test(sense.text.trim()) || sense.describes === true;
}

/**
 * The word's own words in its sentence's translation, as a stand-in definition when the dictionary has none; null when
 * unknown. Words that say nothing at either end are a slip of the alignment, not part of the word (Ane, 14 Dec: 콧등
 * "bridge of the nose" showed "nose and", 주르르 "with"): they are left off, and when nothing else is left the
 * translation stands in for nothing, since no definition is better than a wrong one. Nor do words that stand far apart
 * in the sentence: of the 543 such readings found in 20 languages, about 200 were read by hand, and almost none was a
 * definition as it stood (23 Dec 2026).
 */
export function ownWords(translations: SentenceTranslations | null): string | null {
  const own = translations?.own;
  if (!own || own.length === 0 || own.length > MOST_WORDS) return null;
  const says = (word: string) => !SAYS_NOTHING.has(word.toLowerCase());
  const first = own.findIndex(says);
  if (first < 0) return null;
  const last = own.length - 1 - [...own].reverse().findIndex(says);
  // Measured between the words that say something: "the diving expedition, which was" is "diving expedition".
  if (farApart(translations.places?.slice(first, last + 1) ?? [])) return null;
  return own.slice(first, last + 1).join(' ');
}
