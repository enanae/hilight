/**
 * Which words share a level, where the tables of forms (made from Wiktionary) do not settle it, and which have one each.
 *
 * All forms of one word have one level, in every language (Ane, 28 Dec 2026): "best" that of good, Swedish "skrivet"
 * and "skrivna" (written) that of skriva, Russian "мне" (me) that of я, Spanish "gran" that of grande. The tables did
 * it for some forms and not for others: a participle was a form of its verb, and the participle's own forms were not.
 *
 * So have two words for a man and a woman that differ only in the ending: Spanish "niño" and "niña", French "ami" and
 * "amie", Ukrainian "студент" and "студентка". A reader who knows one, and how the endings work, can work out the other.
 *
 * Different words have a level each:
 * - two for a man and a woman that share no stem, Hindi भाई "brother" and बहन "sister", and likewise "boar" and "sow"
 *   or, with another word at the end, "Geschäftsmann" and "Geschäftsfrau";
 * - a word made from another one, "develop" and "developer", and so an adjective that began as a participle and has a
 *   definition of its own: German "bekannt" (known; bekennen is to confess), French "étonnant" (surprising). The tables
 *   have a noun under its verb where Wiktionary calls it "agent noun of" or "verbal noun of" the verb: "drawer" under
 *   draw, German "Fahrer" (driver) under fahren, "Anzug" (suit) under anziehen;
 * - pronouns for different persons, and "his", "her", "their". In a language whose nouns have no cases, "me" and "I" too.
 *
 * The lists in src/forms/pairs/ name the words, one on each line:
 *
 *   niña niño    niña has the level of niño, and so have the forms of niña
 *   बहन          बहन is a word of its own
 *
 * They were made from what Wiktionary says of each word, and gone through by hand. A word that usually has another
 * definition than its partner is not on them: "música" is music, not a woman musician. A few other words that a table
 * saves under an unrelated one stand alone there too: Hindi धरती "earth" was a form of धरना "to place". A list that is
 * changed gets a new number, as a list of usual words does (usual-lists.ts), so that the levels a reader has given stay
 * as they are.
 */
import { wordLists } from '../text/word-lists';
import type { FormTable } from './table';

export interface WordPairs {
  /** A word to the partner whose level it has. The words asked for are in lower case, as word keys are; German nouns are named with their capital. */
  partners: ReadonlyMap<string, string>;
  /** Words that have a level of their own, by their spelling in lower case: those written alone in the list, and the partners of the others. */
  own: ReadonlyMap<string, string>;
}

export const NO_PAIRS: WordPairs = { partners: new Map(), own: new Map() };

export function parseWordPairs(text: string): WordPairs {
  const partners = new Map<string, string>();
  const own = new Map<string, string>();
  for (const line of text.split('\n')) {
    const [word, partner] = line.trim().split(' ');
    if (!word) continue;
    if (partner) partners.set(word.toLowerCase(), partner);
    const itself = partner ?? word;
    own.set(itself.toLowerCase(), itself);
  }
  return { partners, own };
}

const files = wordLists(import.meta.glob('./pairs/*.txt', { query: '?raw', import: 'default' }), parseWordPairs);

/** The language's pairs, or none. Never rejects. */
export const loadWordPairs = async (language: string): Promise<WordPairs> => (await files.load(language)) ?? NO_PAIRS;

/** Whether the language's list is there, so that the table in use follows it. */
export const wordPairsRead = (language: string): boolean => files.settled(language);

/** Whether a word has the level of `other` by the language's list, whatever else it means: "niña" that of niño. False until the list is read. */
export function hasLevelOf(language: string, word: string, other: string): boolean {
  return files.now(language)?.partners.get(word.toLowerCase())?.toLowerCase() === other.toLowerCase();
}

/** The table with each pair's words leading to one word, or to a word each. */
export function withWordPairs(table: FormTable, { partners, own }: WordPairs): FormTable {
  if (own.size === 0) return table;
  const formsWithLevelOf = new Map<string, string[]>();
  for (const [word, partner] of partners) formsWithLevelOf.set(partner, [...(formsWithLevelOf.get(partner) ?? []), word]);
  const first = (word: string, found: readonly string[]) => [word, ...found.filter((form) => form !== word)];
  /** The word the lists give a word the level of: by its own line, or by that of the word it usually is ("skrivet": skriven, so skriva). */
  const listed = (key: string, found: readonly string[] | null) => own.get(key) ?? partners.get(key) ?? partners.get(found?.[0]?.toLowerCase() ?? key);
  return {
    ...table,
    isPaired: (key) => listed(key, table.candidates(key)) !== undefined,
    candidates(key) {
      const found = table.candidates(key);
      const word = listed(key, found);
      if (word === undefined) return found;
      // A word with no other dictionary form, or that the table lacks, stays one of its own: a level saved under it is kept.
      return first(word, found?.length ? found : [key]);
    },
    formsOf(lemma) {
      const forms = table.formsOf(lemma);
      const words = formsWithLevelOf.get(lemma);
      return words ? [...new Set([...forms, ...words.flatMap((word) => [word, ...table.formsOf(word)])])].filter((form) => form !== lemma) : forms;
    },
  };
}
