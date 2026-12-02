/**
 * The three meanings a Recognise card offers (story P1): the right one and
 * two meanings of the reader's other saved words, in an order that stays the
 * same for a word and differs between words.
 *
 * Pure.
 */
import type { DictionaryEntry } from '../types';

/** The longest meaning a choice shows; a longer one is cut at a word. */
export const MEANING_MAX = 80;

/** A short meaning from an entry: its first sense (or its dictionary form's), up to the first semicolon; null when it has none. */
export function shortMeaning(entry: DictionaryEntry): string | null {
  const sense = entry.definitions.find((d) => !d.formOf) ?? entry.lemmaDefinitions?.find((d) => !d.formOf);
  if (!sense) return null;
  const first = sense.text.split(';')[0]!.trim();
  if (first.length <= MEANING_MAX) return first || null;
  const cut = first.slice(0, MEANING_MAX);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), MEANING_MAX / 2)).trim()}…`;
}

/** A number from a text, the same each time: picks and orders choices without chance. */
function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/**
 * The three choices for an item: `right` and two others from `pool` that differ from it and from each other
 * (case aside), placed by `seed`. Null when the pool has fewer than two such meanings.
 */
export function threeChoices(right: string, pool: readonly string[], seed: string): string[] | null {
  const seen = new Set([right.toLowerCase()]);
  const others: string[] = [];
  for (const meaning of [...pool].sort((a, b) => hash(seed + a) - hash(seed + b))) {
    const key = meaning.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    others.push(meaning);
    if (others.length === 2) break;
  }
  if (others.length < 2) return null;
  const at = hash(seed) % 3;
  const choices = [...others];
  choices.splice(at, 0, right);
  return choices;
}
