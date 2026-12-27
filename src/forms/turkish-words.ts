/**
 * The dictionary word of a Turkish spelling the table of forms does not list, by the endings it has: a word the table
 * lists with one more part written onto it (altındaydı: altında + was), a verb whose every ending is a verb's
 * (edilmiştir), a noun with its endings (karşısına), and last a verb with an ending these lists lack.
 */
import type { FormTable } from './table';
import { turkishNoun, turkishWordBeforeLastPart, wordListedFor } from './turkish-nouns';
import { turkishInfinitive, turkishVerb } from './turkish-verbs';

/** The dictionary word, or null. `piece`: the spelling is part of a longer word, which has no endings of its own. */
export function turkishWord(table: FormTable, spelling: string, piece: boolean): string | null {
  // A word the table holds both as its own and as another's form counts ("deve" camel, also dev + to; getirmek
  // "to bring", which Wiktionary also lists as gelmek's causative, so that getirip is getirmek).
  const isWord = (word: string) => {
    const listed = table.candidates(word);
    return listed !== null && (listed.length === 0 || listed.includes(word));
  };
  const wordOf = (shorter: string) => table.usualWord?.(shorter) ?? wordListedFor(shorter, table.candidates(shorter), isWord(shorter));
  const isVerbStem = (stem: string) => table.candidates(turkishInfinitive(stem)) !== null;
  const asIn2_5 = table.beforeLastParts === true;
  const lastPart = piece || asIn2_5 ? null : turkishWordBeforeLastPart(spelling, { wordOf, isWord, isVerbStem });
  return (
    lastPart ??
    turkishVerb(spelling, isWord, { toTheEnd: true, asIn2_5 }) ??
    (piece ? null : turkishNoun(spelling, isWord, { lostVowels: !asIn2_5 })) ??
    turkishVerb(spelling, isWord, { asIn2_5 })
  );
}
