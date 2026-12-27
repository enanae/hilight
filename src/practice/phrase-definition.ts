/**
 * A saved phrase's definition as Practice shows it: without its worked examples (break test, 18 Dec 2026).
 *
 * Grammar patterns and some set phrases are defined with an example in the language being learned: "poder +
 * infinitive" is "can, be able to (puedo nadar: I can swim)", 〜でありながら is "although it is …: 奴隷の身でありながら
 * though she was a slave". At Produce that definition is the question, and the example shows the very words to be
 * produced; at Recognise the sentence's marked words stand in the right option's example, so it gives itself away.
 * Practice leaves such examples out; the definition is shown whole everywhere else.
 *
 * Pure.
 */
import { definitionText } from '../phrases/definition';
import type { SavedPhrase } from '../phrases/store';
import { firstGloss } from './choices';
import { primaryLanguage } from '../text/word-key';

/** What tells an example from a description: the phrase's own words, and the dictionary form of a printed word. */
export interface OwnWords {
  /** The language being learned. */
  language: string;
  words: readonly string[];
  formOf(word: string): string;
}

/**
 * Words only an English description uses, before the colon of a bracket ("(with the verbs at the end: …)",
 * "(literally: …)"). In any language but English, a bracket with a colon and none of them holds an example
 * ("(puedo nadar: I can swim)"), even when its words are forms this device has not met yet.
 */
const DESCRIBES = /\b(the|with|after|before|and|see|literally|slang|colloquial|abbreviation|formal|written|politely|especially)\b/iu;

/** The languages written in Latin letters, whose examples look like an English description but for their words. */
const LATIN_SCRIPT: ReadonlySet<string> = new Set(['da', 'de', 'en', 'es', 'fi', 'fr', 'id', 'it', 'nb', 'nl', 'pl', 'pt', 'sv', 'tr', 'vi']);

/** A letter of a script other than Latin: in an English definition, only an example's or a reference's words use one. */
const OTHER_SCRIPT = /[^\P{L}\p{Script=Latin}]/u;

/**
 * `definition` without the examples that show the phrase's own words: a part in brackets, or the text after a colon,
 * that holds one of them (in any form) or any word not written in Latin letters. A bracket that describes before its
 * colon keeps the description ("(says how something is done: 跑得很快 runs fast)" is "(says how something is done)").
 * A definition that is nothing but an example is kept whole, as a card needs something to ask by.
 */
export function withoutExamples(definition: string, own: OwnWords): string {
  const isExample = exampleTest(own);
  const base = primaryLanguage(own.language);
  // In English the example's words read as a description, and a language of another script shows its examples by it.
  const latin = LATIN_SCRIPT.has(base) && base !== 'en';
  const describes = (before: string) => !latin || DESCRIBES.test(before);
  // In a language of Latin letters what follows a bracket's colon is its example ("(the passive: foi construído, was built)").
  const inBracket = (inner: string) => (latin && inner.includes(':')) || isExample(inner);
  const kept = cutTail(withoutBracketExamples(definition, inBracket, describes), isExample)
    .replace(/\s+([,;.])/gu, '$1')
    .replace(/[\s,;:]+$/u, '')
    .replace(/\s{2,}/gu, ' ')
    .trim();
  return /\p{L}/u.test(kept) ? kept : definition;
}

/** Whether a piece of a definition shows the phrase in use: one of its own words, or a word in another script. */
function exampleTest(own: OwnWords): (text: string) => boolean {
  const words = new Set(own.words.map(bareWord).filter((word) => word.length > 0));
  const spaced = [...words].filter((word) => !OTHER_SCRIPT.test(word));
  return (text) => {
    if (OTHER_SCRIPT.test(text)) return true;
    const printed = text.toLowerCase().match(/[\p{L}\p{M}'’-]+/gu) ?? [];
    return printed.some((word) => spaced.includes(word) || words.has(own.formOf(word).toLowerCase()));
  };
}

/** A saved word without its pattern marks: "-고" is "고", "〜ので" is "ので", "ge-" is "ge"; "…" is nothing. */
function bareWord(word: string): string {
  return word
    .replace(/^[-〜～]+|[-〜～]+$/gu, '')
    .replace(/…/gu, '')
    .toLowerCase();
}

/** Each top-level bracket that is an example taken out; one that describes before its colon keeps the description. */
function withoutBracketExamples(definition: string, isExample: (text: string) => boolean, describes: (before: string) => boolean): string {
  let out = '';
  let depth = 0;
  let start = -1;
  for (let i = 0; i < definition.length; i++) {
    const c = definition[i]!;
    if (c === '(') {
      if (depth === 0) start = i;
      depth++;
      continue;
    }
    if (c === ')' && depth > 0) {
      depth--;
      if (depth === 0) out += bracketKept(definition.slice(start + 1, i), isExample, describes);
      continue;
    }
    if (depth === 0) out += c;
  }
  // An unclosed bracket is kept as it was.
  return depth > 0 ? out + definition.slice(start) : out;
}

/**
 * A bracket as Practice keeps it: whole when it only describes; its description alone when an example follows the
 * colon; nothing when it is an example ("(puedo nadar: I can swim)").
 */
function bracketKept(inner: string, isExample: (text: string) => boolean, describes: (before: string) => boolean): string {
  const colon = inner.indexOf(':');
  const before = colon > 0 ? inner.slice(0, colon).trim() : '';
  const exampleFirst = colon > 0 && !describes(before);
  if (!exampleFirst && !isExample(inner)) return `(${inner})`;
  return before && !exampleFirst && !isExample(before) ? `(${before})` : '';
}

/** The text after a top-level colon taken out when it is an example ("although it is …: 奴隷の身でありながら …"). */
function cutTail(definition: string, isExample: (text: string) => boolean): string {
  const colon = topLevelColon(definition);
  return colon > 0 && isExample(definition.slice(colon + 1)) ? definition.slice(0, colon) : definition;
}

/** The place of the first colon outside brackets, or -1. */
function topLevelColon(text: string): number {
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '(') depth++;
    else if (c === ')') depth = Math.max(0, depth - 1);
    else if (c === ':' && depth === 0) return i;
  }
  return -1;
}

/** A saved phrase as its Practice definition needs it. */
type PhraseRow = Pick<SavedPhrase, 'language' | 'words' | 'definition' | 'translation'>;

/** The saved phrase's definition as Practice asks by it (Produce, Remember): without examples; null with none. */
export function practiceDefinition(row: PhraseRow | null | undefined, formOf: (word: string) => string): string | null {
  const text = definitionText(row);
  // A row kept before phrases had their words may have none: its examples are then told by their script alone.
  return row && text ? withoutExamples(text, { language: row.language, words: Array.isArray(row.words) ? row.words : [], formOf }) : null;
}

/**
 * The saved phrase's meaning as a Recognise choice: its Practice definition up to the first semicolon, as a word's is
 * (shortMeaning), so that the right one is not the one long choice, nor shows a form of its words ("with había, had done").
 */
export function practiceGloss(row: PhraseRow | null | undefined, formOf: (word: string) => string): string | null {
  const text = practiceDefinition(row, formOf);
  return text ? firstGloss(text) : null;
}
