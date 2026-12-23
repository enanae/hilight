/**
 * Hindi news is often printed without the nukta (रकम, फीसदी, मुकाबले), where Wiktionary files the word under its
 * spelling with one (रक़म "amount", फ़ीसदी "percent", मुक़ाबले "compared to"). Seven words on 14 Dec 2026's held-out
 * Hindi text showed nothing for this alone. A word that has no entry is looked up in Wiktionary's spelling, from a list
 * of the spellings Wiktionary gives with a nukta whose spelling without it is no word of its own there
 * (tools/build-hindi-nukta.py), loaded the first time a Hindi word is missed.
 */
import { wordLists } from '../text/word-lists';

const NUKTA = /़/gu;

/** The list's spellings by their spelling without the nukta. */
export function parseNuktaSpellings(text: string): ReadonlyMap<string, string> {
  const byBare = new Map<string, string>();
  for (const line of text.split('\n')) {
    const spelled = line.trim().normalize('NFC');
    if (spelled) byBare.set(withoutNukta(spelled), spelled);
  }
  return byBare;
}

const files = wordLists(import.meta.glob('./hindi-nukta.txt', { query: '?raw', import: 'default' }), parseNuktaSpellings, { hi: ['hindi-nukta'] });

function withoutNukta(word: string): string {
  return word.normalize('NFD').replace(NUKTA, '').normalize('NFC');
}

/** Wiktionary's spelling with a nukta of a Hindi word printed without it, or null. Never rejects. */
export async function nuktaSpelling(word: string): Promise<string | null> {
  const printed = word.normalize('NFC');
  if (withoutNukta(printed) !== printed) return null;
  return (await files.load('hi'))?.get(printed) ?? null;
}
