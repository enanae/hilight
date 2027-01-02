/**
 * Names of people, places and firms that a reader meets in books of any language, with HiLight's own definitions. A book
 * shows by its capitals which words are its own names (text/book-names.ts), but only when it prints them twice or more: a
 * name met once was read as the word its letters spell. Of 414 names inside a sentence, 550 definitions in 15 languages
 * were of such a word: Potter was "a pot" in Swedish, Kent "to know" in Dutch, Texas "a cabin deck" in English (29 Dec
 * 2026). The dictionary's own lines for a name are not all of use either: James was "the twentieth book of the New
 * Testament", Boston a town in Lincolnshire.
 */
import type { Definition } from '../types';
import { primaryLanguage } from '../text/word-key';
import listed from './well-known-names.txt?raw';

interface Name {
  what: string;
  /** The languages in which a word printed with this capital is as often another word. */
  notIn: ReadonlySet<string>;
}

const NAMES: ReadonlyMap<string, Name> = new Map(
  listed
    .split('\n')
    .filter((line) => line && !line.startsWith('#'))
    .flatMap((line) => {
      const [what = '', names = ''] = line.split('\t');
      return names.split(' ').map((entry): [string, Name] => {
        const [name = '', languages = ''] = entry.split('-');
        return [name, { what, notIn: new Set(languages.split(',')) }];
      });
    }),
);

/** The definition of a word printed with a capital that is a well-known name: "Potter (a surname)" for Potter; null for any other word. */
export function wellKnownName(language: string, printed: string): Definition | null {
  const key = printed.toLowerCase();
  const name = key === printed || printed === printed.toUpperCase() ? undefined : NAMES.get(key);
  return name && !name.notIn.has(primaryLanguage(language)) ? { partOfSpeech: 'Proper noun', text: `${printed} (${name.what})`, ownSense: true } : null;
}
