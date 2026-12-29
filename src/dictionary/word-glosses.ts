/**
 * The app's own English definitions of common words English Wiktionary has no entry for: for Norwegian, about 3,000
 * of the 50,000 most used spellings (nødt, dit, tvert, samvittighet, km), written from Bokmålsordboka's explanations
 * (12 Dec 2026; tools/build-word-glosses.mjs); for Korean, adjectives said twice (크디크다 "to be very big", 14 Dec 2026) and the words the Korean Learners' Dictionary
 * has that Wiktionary does not (고스란히, 능청스럽다; Ane, 14 Dec 2026: their definitions had been read off the sentence's translation as "caught" and "and"),
 * and, from Kengdic, words neither has (천운, 부지하다; Ane, 15 Dec 2026); for Danish, about 2,500 words DanNet links to
 * English ones (stråle "ray, beam", kampagne; 18 Dec 2026). A word without a page of its own is found here by its dictionary
 * form in the table of forms (avgifter: avgift) before Wiktionary is asked for a shorter word (lookup.ts). Kept with the app, so they are there offline too.
 */
import { missingFromTable } from '../languages/words';
import type { Definition, DictionaryEntry } from '../types';
import { wordLists } from '../text/word-lists';
import { turkishStems } from './turkish-endings';

/** A file's lines: word to its definitions, most useful first. */
export function parseGlosses(text: string): ReadonlyMap<string, Definition[]> {
  const found = new Map<string, Definition[]>();
  for (const line of text.split('\n')) {
    const [word, partOfSpeech = '', ...glosses] = line.split('\t');
    if (!word || glosses.length === 0) continue;
    const definitions = found.get(word) ?? [];
    for (const text of glosses) definitions.push({ partOfSpeech, text });
    found.set(word, definitions);
  }
  return found;
}

/**
 * Each language's definitions; a word in two files shows those of the first one first.
 * - Arabic: about 100 words that modern articles use and Wiktionary lacks (إخباري "news", حوكمة "governance"), in our
 *   own words (23 Dec 2026).
 * - Danish: about 1,000 common words neither Wiktionary nor DanNet's equivalents define (pressemeddelelse, fremover,
 *   iflg), written from DanNet's Danish definitions (tools/build-word-glosses.mjs, 20 Dec 2026); then DanNet's English
 *   equivalents (stråle, kampagne, program; tools/build-danish-dannet.py, 18 Dec 2026).
 * - Korean: adjectives said twice (tools/build-korean-headwords.ts); about 25,000 words from the Korean Learners'
 *   Dictionary (tools/build-korean-learner-glosses.mjs); about 5,400 from Kengdic
 *   (tools/build-korean-kengdic-glosses.mjs); and four-character idioms none of them has (주객전도), in our own words.
 * - Thai: about 1,300 common words Wiktionary lacks (ส่วนใหญ่ "most of", ลดลง "to fall, to decrease"), in our own words
 *   (24 Dec 2026).
 * - Indonesian: about 1,500 common words Wiktionary lacks, most of them verbs built with me-, ber- and -kan
 *   (menentukan "to decide"), in our own words (24 Dec 2026).
 * - Ukrainian: about 1,600 common words and names Wiktionary lacks (поєдинок "match", завантаження "download"), in our own words, with
 *   their forms in tools/own-forms-uk.txt (24 Dec 2026).
 * - Russian: the opening of a fairy tale (жила-была "once upon a time there lived"), in our own words (27 Dec 2026).
 * - Hindi: about 1,800 common words and names Wiktionary lacks, many of them taken from English (संचालन "management",
 *   कॉलेज "college"), in our own words (25 and 29 Dec 2026).
 * - Turkish: about 150 common words Wiktionary lacks, many of them borrowed (forvet "forward", yaklaşım "approach"), in
 *   our own words (25 Dec 2026).
 * - Vietnamese: abbreviations and borrowed words of news (km, TP HCM, virus), in our own words (25 Dec 2026).
 * - German: a few abbreviations Wiktionary has only with their full stop (bzw, usw), in our own words (24 Dec 2026).
 * - Swedish: spoken forms, abbreviations and other common words Wiktionary lacks (nån, imorgon, osv), in our own words
 *   (24 Dec 2026).
 */
const files = wordLists(import.meta.glob('./glosses/*.txt', { query: '?raw', import: 'default' }), parseGlosses, {
  da: ['glosses-da-own', 'glosses-da'],
  ko: ['glosses-ko', 'glosses-ko-learners', 'glosses-ko-kengdic', 'glosses-ko-idioms', 'glosses-ko-more'],
});

/** Whether a language has definitions of its own. */
export const hasWordGlosses = files.has;

/**
 * The entry of a word from the language's own definitions: the word itself, else the first of `dictionaryForms` (its
 * dictionary forms, usual one first) that has some, with that dictionary form as the entry's word. Null when none has.
 */
export async function glossEntry(language: string, word: string, dictionaryForms: readonly string[] = []): Promise<DictionaryEntry | null> {
  const glosses = await files.load(language);
  if (!glosses) return null;
  // No table of forms has the words of these files: a Turkish one is found by what it is built on (forvetler: forvet).
  const stems = missingFromTable(language) === 'words with several endings' ? turkishStems(word) : [];
  for (const form of [word, ...dictionaryForms, ...stems]) {
    const definitions = glosses.get(form.toLowerCase());
    if (definitions) return { word: form, phonetic: '', definitions: definitions.map((d) => ({ ...d })) };
  }
  return null;
}
