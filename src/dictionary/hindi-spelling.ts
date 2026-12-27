/**
 * Hindi has two spellings for a nasal before a consonant and for some endings, and Wiktionary often files a word under
 * one alone: मन्दिर "temple" under मंदिर, केन्द्रीय "central" under केंद्रीय, but लगाई "attached" under the older लगायी. In 197,000
 * words of news and Wikipedia (25 Dec 2026), about a hundred common spellings showed no definition for this alone. Such a
 * word is looked up in the other spelling once it has no entry in its own.
 */

/** A nasal letter before a consonant said in the same place in the mouth: written as the dot ं in the newer spelling. */
const NASAL_BEFORE_ITS_CONSONANT = /ङ्(?=[क-घ])|ञ्(?=[च-झ])|ण्(?=[ट-ढ])|न्(?=[त-ध])|म्(?=[प-भ])/gu;

function newerSpelling(word: string): string {
  return word
    .replace(NASAL_BEFORE_ITS_CONSONANT, 'ं')
    .replace(/यी(ं?)$/u, 'ई$1')
    .replace(/ये(ं?)$/u, 'ए$1')
    .replace(/ॊ/gu, 'ो')
    .replace(/ॆ/gu, 'े');
}

/** The past of a verb in -ाना with a य: लगाए, लगाई are लगाये, लगायी. */
function olderSpelling(word: string): string {
  return word.replace(/ाई(ं?)$/u, 'ायी$1').replace(/ाए$/u, 'ाये');
}

/** The Hindi word as it may be spelled instead, the newer spelling first; empty when it has one spelling. */
export function otherHindiSpellings(word: string): string[] {
  const printed = word.normalize('NFC');
  return [newerSpelling(printed), olderSpelling(printed)].filter((spelling) => spelling !== printed);
}
