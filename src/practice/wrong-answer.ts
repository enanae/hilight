/**
 * What the line over Practice's answers says of a wrong one that was picked: the word or phrase it belongs to, and
 * its definition (“pocket” is bolsillo; cama is “bed”; vivía is a form of vivir, “to live”).
 *
 * Pure.
 */
import type { DictionaryEntry } from '../types';
import { PATTERN_CLASS, shownSense, type ClassedOption, type WordClass } from './word-class';

/** A word or phrase and its definition: what stands behind an answer to pick from. */
export interface WordBehind {
  /** The word or phrase, as it is shown. */
  word: string;
  /** The dictionary form, where the word is another form of it (vivía: vivir). */
  formOf?: string;
  /** It is a grammar pattern, whose name has places for other words. */
  pattern?: true;
  /** Its definition as the line quotes it (firstListed, phraseQuoted), or null when none is known on this device. */
  definition: string | null;
}

/** A definition to pick, and what stands behind it. */
export interface DefinitionOption extends ClassedOption {
  behind: WordBehind;
}

/** What stands behind each choice, by the choice as shown. */
export type BehindChoices = ReadonlyMap<string, WordBehind>;

/**
 * The word that the definition a card shows from `entry` belongs to: `asked` itself, the fixed expression or the printed
 * form the definition is for, or the dictionary form it was found under.
 */
export function wordDefined(entry: DictionaryEntry, asked: string): string {
  const sense = shownSense(entry);
  const named = sense?.expression ?? sense?.printed;
  if (named) return named;
  if (!sense || entry.definitions.includes(sense)) return asked;
  return sense.of ?? entry.lemma ?? entry.seeAlso ?? asked;
}

/**
 * The first thing a definition lists, with a bracket that belongs to it: "kitchen, cooking" is "kitchen", and
 * "damn (rude), blast" is "damn (rude)". A definition for learners can be a sentence, which is not divided: "If something
 * flows, it moves".
 */
export function firstListed(definition: string): string {
  if (/^(?:If|When) /u.test(definition)) return definition;
  let depth = 0;
  const end = [...definition].findIndex((c, i, all) => {
    if (c === '(') depth++;
    if (c === ')') depth--;
    // "10,000" is one number: a comma in a list has a space after it.
    return depth <= 0 && (c === ';' || (c === ',' && all[i + 1] === ' '));
  });
  return end < 0 ? definition.trim() : [...definition].slice(0, end).join('').trim();
}

/** A phrase's definition as a sentence quotes it: without the full stop, or the place for other words, at its ends ("while …" is "while"). */
export function phraseQuoted(definition: string): string {
  return definition.replace(/^[\s…]+|[\s….]+$/gu, '');
}

/** The bracket at the end of a definition, which explains it, also with another bracket inside. */
const LAST_BRACKET = /(?<=\S)\s*\((?:[^()]|\([^()]*\))*\)$/u;

/**
 * A definition of more than `most` letters as the first thing it lists, without the bracket at its end; one still too
 * long ends after a whole word, with "…".
 */
export function shortened(definition: string, most: number): string {
  if (definition.length <= most) return definition;
  const first = phraseQuoted(firstListed(definition));
  if (first.length <= most) return first;
  const bare = first.replace(LAST_BRACKET, '');
  if (bare.length <= most) return bare;
  return `${bare.slice(0, most + 1).replace(/[\s,;.(…]+\S*$/u, '')}…`;
}

/** What stands behind a phrase's or a grammar pattern's definition: its name, and the definition as the line quotes it. */
export function phraseBehind(name: string, definition: string | null, wordClass: WordClass): WordBehind {
  return { word: name, definition: definition && phraseQuoted(definition), ...(wordClass === PATTERN_CLASS && { pattern: true }) };
}
