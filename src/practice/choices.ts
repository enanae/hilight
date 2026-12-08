/**
 * The three meanings a Recognise card offers (story P1): the right one and
 * two meanings of the reader's other saved words, in an order that differs
 * between words, and between one showing of a word and the next in a session
 * (fix story FS11).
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
  const first = firstGloss(sense.text);
  if (first.length <= MEANING_MAX) return first || null;
  const cut = first.slice(0, MEANING_MAX);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), MEANING_MAX / 2)).trim()}…`;
}

/**
 * A sense's first gloss: up to the first semicolon outside brackets ("bright; clear" is "bright", "time (progress;
 * duration)" stays whole). Labels such as "(chiefly Mandarin…)" are not in the sense: the dictionary reader keeps them
 * apart (Definition.labels).
 */
export function firstGloss(text: string): string {
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '(') depth++;
    else if (c === ')') depth = Math.max(0, depth - 1);
    else if (c === ';' && depth === 0) return text.slice(0, i).trim();
  }
  return text.trim();
}

/** A number from a text, the same each time: picks and orders choices without chance. */
function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/**
 * The three choices for an item: `right` and two others from `pool` that differ from it and from each other
 * (case aside). Meanings in `avoid` (those of the round's other cards) are taken only when the pool has too few
 * others, so a card can't be answered by elimination (FS11). `seed` places them; `shownBefore` (how often the
 * card was shown earlier in the session) moves the right one to a new place each time, and draws new wrong ones
 * when it can. Null when the pool has fewer than two such meanings.
 */
export function threeChoices(right: string, pool: readonly string[], seed: string, avoid: ReadonlySet<string> = new Set(), shownBefore = 0): string[] | null {
  const seen = new Set([right.toLowerCase()]);
  const others: string[] = [];
  const draw = `${seed}#${shownBefore}`;
  const order = (meaning: string) => (avoid.has(meaning) ? 1 : 0);
  for (const meaning of [...pool].sort((a, b) => order(a) - order(b) || hash(draw + a) - hash(draw + b))) {
    const key = meaning.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    others.push(meaning);
    if (others.length === 2) break;
  }
  if (others.length < 2) return null;
  return placeRight(right, others, seed, shownBefore);
}

/**
 * `right` placed among the two `others`: at a place `seed` sets, moved one or two places on each time the card comes
 * back (`shownBefore`), never zero, so that the right answer moves each time (Recognise, FS11; Choose, CH2).
 */
export function placeRight(right: string, others: readonly string[], seed: string, shownBefore = 0): string[] {
  const at = (hash(seed) + shownBefore * (1 + (hash(`${seed}/step`) % 2))) % 3;
  const choices = [...others];
  choices.splice(at, 0, right);
  return choices;
}
