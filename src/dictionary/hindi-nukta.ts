/**
 * Hindi news is often printed without the nukta (रकम, फीसदी, मुकाबले), where Wiktionary files the word under its
 * spelling with one (रक़म "amount", फ़ीसदी "percent", मुक़ाबले "compared to"). Seven words on 14 Dec 2026's held-out
 * Hindi text showed nothing for this alone. A word that has no entry is looked up in Wiktionary's spelling, from a list
 * of the spellings Wiktionary gives with a nukta whose spelling without it is no word of its own there
 * (tools/build-hindi-nukta.py), loaded the first time a Hindi word is missed. A second list, written by hand, has other
 * common misspellings (तुम्हे for तुम्हें "you", मदत for मदद "help"; 29 Dec 2026).
 */
import { wordLists } from '../text/word-lists';

const NUKTA = /़/gu;

/** The lists' spellings by how they are printed instead, written plainly: as the line says after a tab, or else the usual one itself. */
export function parseUsualSpellings(text: string): ReadonlyMap<string, string> {
  const byPrinted = new Map<string, string>();
  for (const line of text.normalize('NFC').split('\n').filter((line) => line && !line.startsWith('#'))) {
    const [usual, ...printed] = line.trim().split('\t') as [string, ...string[]];
    for (const spelling of printed.length > 0 ? printed : [usual]) byPrinted.set(plainly(spelling), usual);
  }
  return byPrinted;
}

const files = wordLists(import.meta.glob('./hindi-spellings/*.txt', { query: '?raw', import: 'default' }), parseUsualSpellings, { hi: ['nukta-hi', 'misspelt-hi'] });

/** As news often prints it: without the nukta, and with a dot for ँ (आंखें). */
function plainly(word: string): string {
  return word.normalize('NFD').replace(NUKTA, '').replace(/ँ/gu, 'ं').normalize('NFC');
}

/** The usual spelling of a Hindi word printed without its nukta or misspelt, or null. Never rejects. */
export const usualHindiSpelling = async (word: string): Promise<string | null> => (await files.load('hi'))?.get(plainly(word)) ?? null;
