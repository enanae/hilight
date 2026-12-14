/**
 * The sense of a Korean noun spelled like another, picked by the verb after it (see tools/build-korean-usual-senses.mjs):
 * 벌 is 罰 "punishment" before 주다 or 받다 (벌을 줄 "will punish"), and "bee" before 쏘이다 (Ane, 14 Dec 2026: 벌을 줄
 * showed "bee"). The Korean Learners' Dictionary gives each sense short examples (벌을 주다.), and a verb found with
 * one sense only tells it from the others.
 */
import listed from './korean-collocations.txt?raw';
import type { UsualSense } from './korean-usual-senses';

let table: Map<string, UsualSense> | null = null;

function collocations(): Map<string, UsualSense> {
  if (table) return table;
  table = new Map();
  for (const line of listed.split('\n')) {
    if (!line || line.startsWith('#')) continue;
    const [word, wordClass, hanja, english, verbs] = line.split('\t');
    if (!word || !wordClass || !english || !verbs) continue;
    for (const verb of verbs.split(' ')) table.set(`${word}\t${wordClass}\t${verb}`, hanja ? { english, hanja } : { english });
  }
  return table;
}

/** The sense of the word in this class that goes with the verb (its dictionary form), or undefined when none does. */
export function senseBeforeVerb(word: string, wordClass: string | undefined, verb: string): UsualSense | undefined {
  return wordClass ? collocations().get(`${word}\t${wordClass}\t${verb}`) : undefined;
}
