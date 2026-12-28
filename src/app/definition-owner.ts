/**
 * Which dictionary word a definition in an entry belongs to. One spelling can be several words: Italian porta is the noun
 * "door" and a form of portare, "to carry, to wear", and its entry has the definitions of both.
 */
import { spellingKeyOf } from '../text/word-key';
import type { Definition, DictionaryEntry } from '../types';

interface Owned {
  text: string;
  owner: string;
}

/** The entry's definitions, each with its dictionary word; one that both words have is the entry's own. */
function ownedDefinitions(entry: DictionaryEntry): Owned[] {
  const owned = (definitions: readonly Definition[], word: string) => definitions.filter((d) => !d.formOf).map((d) => ({ text: d.text, owner: d.of ?? word }));
  return [...owned(entry.definitions, entry.word), ...owned(entry.lemmaDefinitions ?? [], entry.lemma ?? entry.word)];
}

/** The dictionary word the definition belongs to; the entry's own word for one the entry does not have. */
export const ownerOf = (entry: DictionaryEntry, text: string): string => ownedDefinitions(entry).find((one) => one.text === text)?.owner ?? entry.word;

/** Every definition the entry has of the dictionary word. */
export const definitionsOfOwner = (entry: DictionaryEntry, owner: string): string[] => ownedDefinitions(entry).filter((one) => one.owner === owner).map((one) => one.text);

/** Every definition the entry has of the dictionary word, spelled as word keys are; one that two words have is each one's. */
export const definitionsOfKey = (language: string, entry: DictionaryEntry, key: string): string[] =>
  ownedDefinitions(entry)
    .filter((one) => spellingKeyOf(one.owner, language) === key)
    .map((one) => one.text);

/** Whether the definition stands under a heading of the entry that also says the word is a form of `key`, or made from it. */
export function isUnderFormOf(language: string, entry: DictionaryEntry, text: string, key: string): boolean {
  const headings = new Set(entry.definitions.filter((d) => d.formOf && d.lemma && spellingKeyOf(d.lemma, language) === key).map((d) => d.group));
  return entry.definitions.some((d) => !d.formOf && d.text === text && d.group !== undefined && headings.has(d.group));
}
