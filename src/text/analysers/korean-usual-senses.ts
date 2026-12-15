/**
 * The usual sense of a Korean word spelled like another, by its class (see tools/build-korean-usual-senses.mjs): 면 as a
 * noun is 面 "side; face" before 綿 "cotton"; 쓰다 as a verb is "to write; to wear; to use", none claimed as the one
 * meant. The analyser gives it as the word's gloss, which the word panel shows first until the sentence's
 * translation picks a sense.
 */
import listed from './korean-usual-senses.txt?raw';

export interface UsualSense {
  english: string;
  /** The hanja of the sense, when it is one word met before the others (面); absent when several are shown. */
  hanja?: string;
}

let table: Map<string, UsualSense> | null = null;

function usualSenses(): Map<string, UsualSense> {
  if (table) return table;
  table = new Map();
  for (const line of listed.split('\n')) {
    if (!line || line.startsWith('#')) continue;
    const [word, wordClass, hanja, english] = line.split('\t');
    if (word && wordClass && english) table.set(`${word}\t${wordClass}`, hanja ? { english, hanja } : { english });
  }
  return table;
}

/** The usual sense of the word in this class ('Noun', 'Verb'...), or undefined when it has no look-alike. */
export function usualSense(word: string, wordClass: string | undefined): UsualSense | undefined {
  return wordClass ? usualSenses().get(`${word}\t${wordClass}`) : undefined;
}
