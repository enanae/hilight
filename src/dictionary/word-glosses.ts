/**
 * The app's own English definitions of common words English Wiktionary has no entry for: for Norwegian, about 3,000
 * of the 50,000 most used spellings (nødt, dit, tvert, samvittighet, km), written from Bokmålsordboka's explanations
 * (12 Dec 2026; tools/build-word-glosses.mjs); for Korean, adjectives said twice (크디크다 "to be very big", 14 Dec 2026) and the words the Korean Learners' Dictionary
 * has that Wiktionary does not (고스란히, 능청스럽다; Ane, 14 Dec 2026: their definitions had been read off the sentence's translation as "caught" and "and"),
 * and, from Kengdic, words neither has (천운, 부지하다; Ane, 15 Dec 2026); for Danish, about 2,500 words DanNet links to
 * English ones (stråle "ray, beam", kampagne; 18 Dec 2026). A word Wiktionary does not have, in any form, is found here by itself
 * or by its dictionary form in the table of forms (avgifter: avgift). Kept with the app, so they are there offline too.
 */
import type { Definition, DictionaryEntry } from '../types';
import { primary } from '../forms/table';

/** The languages with a file of definitions, each loaded only when one of its words is missing. */
const FILES: Readonly<Record<string, () => Promise<string>>> = {
  nb: async () => (await import('./glosses/glosses-nb.txt?raw')).default,
  // Danish words English Wiktionary has no entry for (stråle, kampagne, program), from DanNet's English equivalents
  // (tools/build-danish-dannet.py, 18 Dec 2026).
  // Then about 1,000 common words neither defines (pressemeddelelse, fremover, iflg), written from DanNet's Danish
  // definitions (tools/build-word-glosses.mjs, 20 Dec 2026), first, so a word in both shows these first.
  da: async () => {
    const files = await Promise.all([import('./glosses/glosses-da-own.txt?raw'), import('./glosses/glosses-da.txt?raw')]);
    return files.map((file) => file.default).join('\n');
  },
  // Korean adjectives said twice (크디크다 "to be very big"), from tools/build-korean-headwords.ts; and about 25,000
  // words from the Korean Learners' Dictionary (고스란히 "just as it is"), from tools/build-korean-learner-glosses.mjs;
  // then about 5,400 words neither has, from Kengdic (천운 "destiny, fortune", 부지하다 "to endure"; Ane, 15 Dec 2026),
  // from tools/build-korean-kengdic-glosses.mjs; and common four-character idioms none of them has (주객전도), in our own
  // words (glosses-ko-idioms.txt, 17 Dec 2026).
  ko: async () => {
    const files = await Promise.all([
      import('./glosses/glosses-ko.txt?raw'),
      import('./glosses/glosses-ko-learners.txt?raw'),
      import('./glosses/glosses-ko-kengdic.txt?raw'),
      import('./glosses/glosses-ko-idioms.txt?raw'),
    ]);
    return files.map((file) => file.default).join('\n');
  },
};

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

const loaded = new Map<string, Promise<ReadonlyMap<string, Definition[]> | null>>();

/** A language's definitions, read once; null for a language without a file, or when it cannot be read. */
function glossesOf(language: string): Promise<ReadonlyMap<string, Definition[]> | null> {
  const key = primary(language);
  const file = FILES[key];
  if (!file) return Promise.resolve(null);
  let glosses = loaded.get(key);
  if (!glosses) {
    glosses = file().then(parseGlosses, () => {
      loaded.delete(key);
      return null;
    });
    loaded.set(key, glosses);
  }
  return glosses;
}

/** Whether a language has definitions of its own. */
export const hasWordGlosses = (language: string): boolean => primary(language) in FILES;

/**
 * The entry of a word from the language's own definitions: the word itself, else the first of `dictionaryForms` (its
 * dictionary forms, usual one first) that has some, with that dictionary form as the entry's word. Null when none has.
 */
export async function glossEntry(language: string, word: string, dictionaryForms: readonly string[] = []): Promise<DictionaryEntry | null> {
  const glosses = await glossesOf(language);
  if (!glosses) return null;
  for (const form of [word, ...dictionaryForms]) {
    const definitions = glosses.get(form.toLowerCase());
    if (definitions) return { word: form, phonetic: '', definitions: definitions.map((d) => ({ ...d })) };
  }
  return null;
}
