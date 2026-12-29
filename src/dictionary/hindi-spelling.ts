/**
 * Hindi has two spellings for a nasal before a consonant and for some endings, and Wiktionary often files a word under
 * one alone: मन्दिर "temple" under मंदिर, केन्द्रीय "central" under केंद्रीय, but लगाई "attached" under the older लगायी. In 197,000
 * words of news and Wikipedia (25 Dec 2026), about a hundred common spellings showed no definition for this alone. Such a
 * word is looked up in the other spelling once it has no entry in its own.
 */

import { usualHindiSpelling } from './hindi-nukta';

/** A nasal letter before a consonant said in the same place in the mouth: written as the dot ं in the newer spelling. */
const NASAL_BEFORE_ITS_CONSONANT = /ङ्(?=[क-घ])|ञ्(?=[च-झ])|ण्(?=[ट-ढ])|न्(?=[त-ध])|म्(?=[प-भ])/gu;

/** Signs without a width that tell how letters are joined, which news leaves in some words (राज्‍य is राज्य). */
const JOINERS = /[\u200c\u200d]/gu;

function newerSpelling(word: string): string {
  return word
    .replace(JOINERS, '')
    .replace(NASAL_BEFORE_ITS_CONSONANT, 'ं')
    .replace(/यी(ं?)$/u, 'ई$1')
    .replace(/ये(ं?)$/u, 'ए$1')
    .replace(/ॊ/gu, 'ो')
    .replace(/ॆ/gu, 'े');
}

/**
 * With a य: the past of a verb in -ाना (लगाए, लगाई are लगाये, लगायी) and a polite request (सुनिए, जाइए are सुनिये, जाइये),
 * and what may or will be done (बताएं, आएँगे are बतायें, आयेंगे).
 */
function olderSpelling(word: string): string {
  return word.replace(/ाई(ं?)$/u, 'ायी$1').replace(/ाए$/u, 'ाये').replace(/([िइ])ए$/u, '$1ये').replace(/ए[ंँ](?=(?:ग[ेी])?$)/u, 'यें');
}

/** News prints a dot for the nasal sign ँ: आंखों is आँखों, झांसी is झाँसी. */
const withNasalSign = (word: string): string => word.replace('ं', 'ँ');

/** Often printed with a nasal dot too many, as the word before or after it has one: थें and जातें are थे and जाते. Not in -ों, which many words have. */
const withoutLastNasal = (word: string): string => word.replace(/(?<!ो)[ंँ]$/u, '');

/** The Hindi word as it may be spelled instead by the rules above, the newer spelling first and the misspelt one last; empty when it has one spelling. */
export function otherHindiSpellings(word: string): string[] {
  const printed = word.normalize('NFC');
  return [newerSpelling(printed), olderSpelling(printed), withNasalSign(printed), withoutLastNasal(printed)].filter((spelling) => spelling !== printed);
}

/** Every other spelling to look a Hindi word up by, the usual one of a word in the lists first (hindi-nukta.ts). */
export async function hindiSpellings(word: string): Promise<string[]> {
  const usual = await usualHindiSpelling(word);
  return [...(usual ? [usual] : []), ...otherHindiSpellings(word)];
}
