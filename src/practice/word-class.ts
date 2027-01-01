/**
 * What kind of word a definition belongs to, as Practice's wrong options need it (Ane, 10 Dec: Choose offered "andar"
 * and "poder" beside the numeral "diez", and Recognise offered "I know that" and "maybe, perhaps" beside the noun
 * "alacena"). Every wrong option, at Recognise and at Choose, is of the answer's own kind: one rule for both steps.
 *
 * Pure.
 */
import type { Definition, DictionaryEntry } from '../types';

/** A class shared by every dictionary's way of naming it: "verb", "noun", "numeral"…; a phrase's translation is "phrase". */
export type WordClass = string;

/** The kind of a phrase's translation: only another phrase's stands beside it. */
export const PHRASE_CLASS: WordClass = 'phrase';

/**
 * The kind of a grammar pattern's definition: only another pattern's stands beside it. "want to (do)" between "to hug"
 * and "every time that" is seen to be the pattern's, whatever the pattern means.
 */
export const PATTERN_CLASS: WordClass = 'pattern';

const SAME: readonly (readonly [test: RegExp, key: WordClass])[] = [
  [/proper/u, 'proper noun'],
  [/adverb/u, 'adverb'],
  [/participle/u, 'adjective'],
  [/verb/u, 'verb'],
  [/pronoun/u, 'pronoun'],
  [/noun/u, 'noun'],
  [/adjective/u, 'adjective'],
  [/num(eral|ber)?\b|cardinal|ordinal/u, 'numeral'],
  [/prep|postp/u, 'preposition'],
  [/conj/u, 'conjunction'],
  [/interj|intj/u, 'interjection'],
  [/det|article/u, 'determiner'],
];

/** The class a dictionary's word-class label names ("Verb", "Proper noun", "num"); null when it names none. */
export function classKey(label: string | null | undefined): WordClass | null {
  const name = (label ?? '').trim().toLowerCase();
  if (!name) return null;
  return SAME.find(([test]) => test.test(name))?.[1] ?? name;
}

/** The sense a card shows from an entry (as shortMeaning picks it): its own first, else its dictionary form's. */
export function shownSense(entry: DictionaryEntry): Definition | null {
  return entry.definitions.find((d) => !d.formOf) ?? entry.lemmaDefinitions?.find((d) => !d.formOf) ?? null;
}

/**
 * The class of a sense: a fixed expression's is a phrase's. The dictionary says no class for a Chinese character: it is a verb where it
 * means "to …", else a noun, since usual-senses/zh.txt names the class of the others (高 "tall" is an adjective).
 */
export function senseClass(sense: Definition | undefined): WordClass | null {
  if (!sense) return null;
  if (sense.expression) return PHRASE_CLASS;
  const key = classKey(sense.partOfSpeech);
  if (key !== 'han character') return key;
  return /^to \p{Ll}/u.test(sense.text) ? 'verb' : 'noun';
}

/** The class of the sense a card shows from an entry; null when the dictionary names none. */
export function entryClass(entry: DictionaryEntry | null | undefined): WordClass | null {
  return entry ? senseClass(shownSense(entry) ?? entry.definitions[0]) : null;
}

/** The class of the word itself, also where the card shows it as part of a fixed expression: suerte is a noun in "mala suerte". */
export function ownClass(entry: DictionaryEntry | null | undefined): WordClass | null {
  return entry ? senseClass(entry.definitions.find((sense) => !sense.expression)) : null;
}

/** A wrong option and its class (null: not known). */
export interface ClassedOption {
  text: string;
  wordClass: WordClass | null;
}

/**
 * A gloss that names a letter, a symbol or an abbreviation rather than a meaning ("The name of the Latin script letter
 * D/d."), or explains the word by another word of its language ("synonym of anteeksi", "honorific of 있다 (itda)"):
 * never a wrong option, as it stands out from any real definition (Ane, 10 Dec).
 */
export function namesNoWord(gloss: string): boolean {
  return (
    /\bname of the\b.*\b(letter|character|symbol|digit)\b/iu.test(gloss) ||
    /\b(abbreviation|initialism|acronym|symbol|contraction) (of|for)\b/iu.test(gloss) ||
    /\bletter \p{Lu}\b/u.test(gloss) ||
    /^(?:synonym|diminutive|augmentative|honorific|abstract noun|compound (?=of .+ with)|(?!an? )\S+ (?:form|spelling)) ?of\b/iu.test(gloss) ||
    /[^\P{L}\p{Script=Latin}]/u.test(gloss)
  );
}

/** Small words a definition shares with any other: they say nothing about whether two meanings are alike. */
const FILLER = new Set(['to', 'a', 'an', 'of', 'in', 'on', 'at', 'by', 'or', 'as', 'is', 'be', 'it', 'up', 'the', 'and', 'for', 'with', 'that', 'this', 'from', 'into', 'onto', 'its', 'one', 'someone', 'something', 'someone\'s', 'oneself', 'used', 'very', 'not', 'out', 'off', 'about', 'other', 'being', 'have', 'has', 'had', 'make', 'get', 'take', 'give']);

function meaningWords(gloss: string): string[] {
  return (gloss.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter((w) => w.length >= 2 && !FILLER.has(w));
}

/** Every word of a definition, filler words too, in order: "in, at" is in and at. */
function allWords(gloss: string): string {
  return (gloss.toLowerCase().match(/[\p{L}\p{N}']+/gu) ?? []).join(' ');
}

/**
 * Two definitions that mean nearly the same, so that both would be right: every meaning word of the shorter one is in
 * the other, or starts the same way ("to hear" and "I heard it"; "cupboard" and "small cupboard"). "a large house" and
 * "a large dog" share a word but not their meaning. Filler words (to, the, of…) are left out, unless a definition is
 * made of nothing else: then it is the meaning of a grammar word, and only the same words mean the same ("in" and "in",
 * "the" and "the"; break test, 18 Dec 2026: Japanese に "in, at, on" and で "in, at" were each other's wrong option).
 */
export function nearlySame(a: string, b: string): boolean {
  const [shorter, longer] = [meaningWords(a), meaningWords(b)].sort((x, y) => x.length - y.length) as [string[], string[]];
  if (shorter.length === 0) return allWords(a) !== '' && allWords(a) === allWords(b);
  const stem = (w: string) => w.slice(0, Math.max(4, Math.min(w.length, 5)));
  const alike = (x: string, y: string) => x === y || (x.length >= 4 && y.length >= 4 && (stem(x) === stem(y) || x.startsWith(y) || y.startsWith(x)));
  return shorter.every((x) => longer.some((y) => alike(x, y)));
}

/**
 * The separate meanings a definition lists: "to pass, to hand, to slip" is three, and "to slip (to give discreetly)"
 * is "to slip" and "to give discreetly". Split at commas, semicolons, slashes, brackets and colons ("I: first-person
 * pronoun", "(softens: isn't it)"). A meaning of small words only ("in", "the") is one too: it is what a grammar word
 * means.
 */
export function meaningsIn(gloss: string): string[] {
  return gloss
    .split(/[,;:/()[\]]+/u)
    .map((part) => part.trim())
    .filter((part) => allWords(part) !== '');
}

/**
 * Two definitions a reader could both take as right (Ane, 10 Dec: "to pass, to hand, to slip" was a wrong option
 * beside "to slip (to give discreetly)"): the whole of them nearly the same, or any meaning one lists nearly the same
 * as any the other lists.
 */
export function sharesMeaning(a: string, b: string): boolean {
  if (nearlySame(a, b)) return true;
  const theirs = meaningsIn(b);
  return meaningsIn(a).some((mine) => theirs.some((other) => nearlySame(mine, other)));
}

/**
 * The wrong options that may stand beside `answer`, a definition of class `wanted` (Recognise; Choose checks the words'
 * definitions the same way): only those of the same class, none that means nearly the same as the answer, and none
 * that names a letter, a symbol or an abbreviation. `answer` may list the word's other senses too: none of them may share
 * a meaning with an option. An option whose class is not known is left out when the answer's is
 * known, as fewer options are better than a mixed one; when the answer's class is not known either, the options whose
 * class is not known are all there is to go on, and they are kept.
 */
export function ofClass(wanted: WordClass | null, options: readonly ClassedOption[], answer?: string | readonly string[]): string[] {
  // The answer, and the word's other senses when given: an option that shares a meaning with any of them is right too.
  const senses = answer === undefined ? [] : typeof answer === 'string' ? [answer] : answer;
  return options
    .filter((o) => o.wordClass === wanted && !namesNoWord(o.text) && !senses.some((sense) => sharesMeaning(sense, o.text)))
    .map((o) => o.text);
}

/**
 * A definition that is only the word itself: Norwegian "for" is "for", Dutch "was" is "was" (break test, 18 Dec 2026).
 * Asked by it, a card shows its own answer (Produce, Choose), or its right choice is the word on the card (Recognise).
 */
export function echoesWord(meaning: string, word: string): boolean {
  const bare = (text: string) =>
    text
      .toLowerCase()
      .replace(/^to\s+/u, '')
      .replace(/[\s.,;:!?]+$/u, '')
      .trim();
  return bare(meaning) === bare(word);
}
