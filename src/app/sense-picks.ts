/**
 * The meaning the reader picked for a word in the panel's Meanings tab (story
 * R6, follow-up F1): Here shows that meaning from then on. Kept per language
 * and word in localStorage, as the meaning's text, so that a dictionary that
 * reorders its senses does not move the pick to another one.
 */
import { signal } from '@preact/signals';
import { readStored, writeStored } from '../storage';

export const SENSE_PICKS_KEY = 'hilight-sense-picks';

type Picks = Record<string, string>;

function read(): Picks {
  try {
    const parsed: unknown = JSON.parse(readStored(SENSE_PICKS_KEY) ?? '{}');
    return parsed && typeof parsed === 'object' ? (parsed as Picks) : {};
  } catch {
    return {};
  }
}

const picks = signal<Picks>(read());

const keyOf = (language: string, word: string) => `${language}\u0000${word}`;

/** The meaning picked for the word, as its text, or null. */
export function pickedSense(language: string, word: string): string | null {
  return picks.value[keyOf(language, word)] ?? null;
}

/** Remember the meaning picked for the word. */
export function pickSense(language: string, word: string, sense: string): void {
  // Read again first: another tab may have picked a meaning for another word since this one read the list (B3).
  picks.value = { ...read(), [keyOf(language, word)]: sense };
  writeStored(SENSE_PICKS_KEY, JSON.stringify(picks.value));
}

/** Picks from a backup: each "language\u0000word" key with a meaning's text; undefined when none is left. */
export function cleanSensePicks(value: unknown): Picks | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const kept = Object.entries(value).filter((e): e is [string, string] => e[0].includes('\u0000') && typeof e[1] === 'string' && e[1] !== '');
  return kept.length > 0 ? Object.fromEntries(kept) : undefined;
}

/** Restored picks replace this device's for the same word; the device's other picks stay. */
export function mergeSensePicks(restored: Picks): void {
  picks.value = { ...read(), ...restored };
  writeStored(SENSE_PICKS_KEY, JSON.stringify(picks.value));
}

/** Forget the meaning picked for the word: the dictionary's order, fitted to the sentence, holds again. */
export function forgetPick(language: string, word: string): void {
  const { [keyOf(language, word)]: _, ...rest } = read();
  picks.value = rest;
  writeStored(SENSE_PICKS_KEY, JSON.stringify(picks.value));
}
