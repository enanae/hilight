/**
 * The dictionary word of a Turkish spelling the table of forms does not list, by the endings it has: a word the table
 * lists with one more part written onto it (altındaydı: altında + was), a verb whose every ending is a verb's
 * (edilmiştir), a noun with its endings (karşısına), and last a verb with an ending these lists lack.
 */
import type { FormTable } from './table';
import { NOUN_ENDING_CHAIN, turkishNoun, turkishWordBeforeLastPart, wordListedFor } from './turkish-nouns';
import { turkishInfinitive, turkishVerb, WORD_MAKING } from './turkish-verbs';

/** A noun or adjective, what makes another word of it, and that word's own endings. */
const MADE_FROM_NOUN = new RegExp(`^(?:${WORD_MAKING}+${NOUN_ENDING_CHAIN}|[ıiuü]n[ıiuü]n)$`, 'u');
const SHORTEST_NOUN = 3;
/** "Not doing" is made of a verb, though the infinitive in it is a word too (olmaksızın "without being"). */
const NOT_DOING = /m[ae]ks[ıi]z[ıi]n$/u;

/**
 * Whether the spelling is a word made from a noun or adjective, such as one with "-ness", "with" or "without":
 * kararlılık "determination" is made from karar "decision", and is no form of karmak "to mix".
 */
function isMadeFromNoun(spelling: string, isWord: (word: string) => boolean): boolean {
  if (NOT_DOING.test(spelling)) return false;
  for (let end = spelling.length - 2; end >= SHORTEST_NOUN; end--) {
    if (isWord(spelling.slice(0, end)) && MADE_FROM_NOUN.test(spelling.slice(end))) return true;
  }
  return false;
}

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
  // What stands before an apostrophe is a name or a title, never a verb: Almanya'da "in Germany" is no form of almak "to take".
  if (!asIn2_5 && /['’]/u.test(spelling)) return null;
  const rarerVerb = () => (!asIn2_5 && isMadeFromNoun(spelling, isWord) ? null : turkishVerb(spelling, isWord, { asIn2_5 }));
  const lastPart = piece || asIn2_5 ? null : turkishWordBeforeLastPart(spelling, { wordOf, isWord, isVerbStem });
  return (
    lastPart ??
    turkishVerb(spelling, isWord, { toTheEnd: true, asIn2_5 }) ??
    (piece ? null : turkishNoun(spelling, isWord, { lostVowels: !asIn2_5 })) ??
    rarerVerb()
  );
}
