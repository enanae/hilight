/**
 * Older Norwegian spellings (12 Dec): books printed before the spelling reforms of 1907, 1917 and 1938, and Riksmål
 * books after them, spell many words the Danish way: gaa (gå), efter (etter), Gaden (gaten), kjøbte (kjøpte), mig
 * (meg), Mand (mann), gik (gikk), høi (høy). A word the form table does not know is tried in the modern spelling the
 * reforms gave it, change by change, and the first spelling the table knows is the word's.
 *
 * The changes are the reforms' own rules, each tried at each place it fits, up to three in one word; the fewest
 * changes win. Nothing is changed in a word the table knows (kald stays kald, not kall), and a change is only kept
 * when it ends in a word the table knows, so a name or a foreign word stays as it is.
 *
 * Older Danish (17 Dec): books printed before the reform of 1948 write å as aa (paa, Haaret, saa) and, as Norwegian
 * did, some verbs' past with -lde (skulde, vilde). Only those changes are Danish: the Norwegian ones above (efter,
 * mig, af) are today's Danish. The judges' missed Danish phrases in older novels were a fifth in these spellings.
 */

import { descriptionOf } from '../languages/all';
import type { OlderSpellings, SpellingChange } from '../languages/shape';

const VOWELS = 'aeiouyæøå';

/** The language's older spellings, or undefined where its description has none. */
function olderSpellings(language: string): OlderSpellings | undefined {
  const older = descriptionOf(language)?.dictionaryForm?.olderSpellings;
  return typeof older === 'object' ? older : undefined;
}

/** Whether the language's books may be in an older spelling. */
export const hasOlderSpellings = (language: string): boolean => olderSpellings(language) !== undefined;

/** The older words a language reads as their modern ones first (Norwegian "mig": meg), or none. */
export function olderFirst(language: string): Readonly<Record<string, string>> {
  return olderSpellings(language)?.first ?? {};
}

/** Hallmarks per 1,000 words from which a book is in older spelling: about 50 in Hamsun's Markens grøde, under 1 in modern novels. */
const HALLMARKS_PER_1000 = 5;

/** Whether a book's words (lower case) are in an older spelling: enough of them are words only it has. */
export function inOlderSpelling(words: readonly string[], language = 'nb'): boolean {
  const hallmarks = olderSpellings(language)?.hallmarks;
  if (words.length === 0 || !hallmarks) return false;
  const found = words.filter((word) => hallmarks.has(word)).length;
  return (1000 * found) / words.length >= HALLMARKS_PER_1000;
}

const MAX_CHANGES = 3;
const MAX_LENGTH = 24;

/**
 * The modern spelling of an older one, by the reforms' changes: the first spelling `known` accepts, with the fewest
 * changes; null when none is known (or the word is known as it is). `rules` false: only the words read as their modern ones first,
 * for a book in today's spelling (see inOlderSpelling), where the changes read English words and names as Norwegian
 * ("the" as te, "Rakel" as rakkel) far more often than they find an older spelling.
 */
export function modernSpelling(word: string, known: (spelling: string) => boolean, rules = true, language = 'nb'): string | null {
  const older = olderSpellings(language);
  if (!older) return null;
  const first = older.first[word];
  if (first && known(first) && (rules || !older.commonToday?.has(word))) return first;
  if (!rules || word.length > MAX_LENGTH || known(word)) return null;
  let level = [word];
  const seen = new Set(level);
  for (let n = 0; n < MAX_CHANGES; n++) {
    const next: string[] = [];
    for (const spelling of level) {
      for (const changed of changesOf(spelling, older.changes)) {
        if (seen.has(changed)) continue;
        seen.add(changed);
        if (known(changed)) return changed;
        next.push(changed);
      }
    }
    level = next;
  }
  return null;
}

/** Every spelling one change away. */
function changesOf(word: string, changes: readonly SpellingChange[]): string[] {
  const out: string[] = [];
  for (const change of changes) {
    let at = word.indexOf(change.from);
    while (at >= 0) {
      const end = at + change.from.length;
      if (fits(change, word, at, end)) out.push(word.slice(0, at) + change.to + word.slice(end));
      at = word.indexOf(change.from, at + 1);
    }
  }
  return out;
}

function fits(change: SpellingChange, word: string, at: number, end: number): boolean {
  const afterVowel = at > 0 && VOWELS.includes(word[at - 1]!);
  const atEnd = end === word.length;
  switch (change.where) {
    case 'after-vowel':
      return afterVowel;
    case 'end':
      return atEnd && at > 0;
    case 'after-vowel-end':
      // Doubled at the end, or before an ending (gikk, katten): never a vowel's own end.
      return afterVowel && (atEnd || !VOWELS.includes(word[end] ?? '') || word.slice(end).length <= 3);
    default:
      return true;
  }
}
