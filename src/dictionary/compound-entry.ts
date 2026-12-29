/**
 * A compound with no entry of its own, defined by its parts (Norwegian sprint N6, 12 Dec): "landsvei" is "country +
 * road". The word panel shows the parts themselves on its line ("land country + vei road"); every other screen that
 * shows a definition (Practice, the Vocabulary list, Sort) had nothing for such a word, so Practice never got past
 * Remember with it and the list showed it blank. This gives them one definition made of the parts' first glosses,
 * each without its explanation: "banana + leaf", not "banana (fruit or tree) + leaf".
 *
 * Pure.
 */
import type { DictionaryEntry, LookupResult } from '../types';
import { firstGlossOf } from '../practice/choices';
import { meaningParts } from './explanation';

/** A gloss's first sense before a comma ("swing, curve" is "swing"), so that the joined line stays short. */
function firstPiece(gloss: string): string {
  let depth = 0;
  for (let i = 0; i < gloss.length; i++) {
    const c = gloss[i];
    if (c === '(') depth++;
    else if (c === ')') depth = Math.max(0, depth - 1);
    else if (c === ',' && depth === 0) return gloss.slice(0, i).trim();
  }
  return gloss.trim();
}

/** The entry of `word` made of its parts' meanings, or null when a part has no meaning to give. */
export function compoundEntry(word: string, parts: readonly DictionaryEntry[]): DictionaryEntry | null {
  if (parts.length < 2) return null;
  const glosses = parts.map((part) => firstGlossOf(part));
  if (glosses.some((gloss) => !gloss)) return null;
  const head = parts.at(-1)!;
  const partOfSpeech = (head.definitions.find((d) => !d.formOf) ?? head.lemmaDefinitions?.[0])?.partOfSpeech ?? '';
  return { word, phonetic: '', definitions: [{ partOfSpeech, text: glosses.map((gloss) => meaningParts(firstPiece(gloss!)).gloss).join(' + ') }] };
}

/**
 * The result as a screen that shows one definition reads it: a compound found only as its parts becomes an entry
 * made of them (compoundEntry); every other result is as it was.
 */
export function withCompoundEntry(word: string, result: LookupResult): LookupResult {
  if (result.ok || !result.parts) return result;
  const entry = compoundEntry(word, result.parts);
  return entry ? { ok: true, entry } : result;
}
