/**
 * The meaning the reader picked for a word in the panel's Meanings tab (story
 * R6, follow-up F1): Here shows that meaning from then on. Kept per language
 * and word in localStorage, as the meaning's text, so that a dictionary that
 * reorders its senses does not move the pick to another one.
 */
import { keptSetting, onceChosen } from '../kept-setting';
import { readStored } from '../storage';
import { spellingKeyOf } from '../text/word-key';

export const SENSE_PICKS_KEY = 'hilight-sense-picks';

type Picks = Record<string, string>;

function picksIn(stored: string | null): Picks {
  try {
    const parsed: unknown = JSON.parse(stored ?? '{}');
    return parsed && typeof parsed === 'object' ? (parsed as Picks) : {};
  } catch {
    return {};
  }
}

/** What is stored now: a tab the browser has put to sleep hears of the other tabs' picks only once it is shown again. */
const read = (): Picks => picksIn(readStored(SENSE_PICKS_KEY));

const picks = keptSetting<Picks>(SENSE_PICKS_KEY, onceChosen({ read: picksIn, write: (all) => JSON.stringify(all) }));

const keyAsSpelled = (language: string, word: string) => `${language}\u0000${word}`;

/** By the spelling the word is saved in: Vocabulary's row asks for Haus, as it is written, while its page keeps the pick for haus. */
const keyOf = (language: string, word: string) => keyAsSpelled(language, spellingKeyOf(word, language));

/** The meaning picked for the word, as its text, or null. */
export function pickedSense(language: string, word: string): string | null {
  return picks.value[keyOf(language, word)] ?? null;
}

/** Remember the meaning picked for the word. */
export function pickSense(language: string, word: string, sense: string): void {
  // Read again first: another tab may have picked a meaning for another word since this one read the list (B3).
  picks.value = { ...read(), [keyOf(language, word)]: sense };
}

/** Picks from a backup: each "language\u0000word" key with a meaning's text; undefined when none is left. */
export function cleanSensePicks(value: unknown): Picks | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const kept = Object.entries(value).filter((e): e is [string, string] => e[0].includes('\u0000') && typeof e[1] === 'string' && e[1] !== '');
  return kept.length > 0 ? Object.fromEntries(kept) : undefined;
}

/** A stored key split into its language and word. */
const wordOfKey = (key: string): [language: string, word: string] => [key.slice(0, key.indexOf('\u0000')), key.slice(key.indexOf('\u0000') + 1)];

/** The words with a picked meaning, by language. */
export function pickedWords(): ReadonlyMap<string, readonly string[]> {
  const words = new Map<string, string[]>();
  for (const key of Object.keys(picks.value)) {
    const [language, word] = wordOfKey(key);
    const known = words.get(language);
    if (known) known.push(word);
    else words.set(language, [word]);
  }
  return words;
}

/** The picks, each under the spelling its word is saved in (word-key.ts). Of several for one word, the pick of a spelling in `first` stays, else that of the saved spelling. */
function keyed(all: Picks, first: ReadonlySet<string> = new Set()): Picks {
  const placed = Object.entries(all).map(([key, sense]) => {
    const [language, word] = wordOfKey(key);
    const to = keyOf(language, word);
    return { to, sense, rank: first.has(key) ? 2 : to === key ? 1 : 0 };
  });
  return Object.fromEntries(placed.sort((a, b) => a.rank - b.rank).map(({ to, sense }) => [to, sense]));
}

/** Put the language's picks under the spellings its words are saved in; `first`: the spellings whose level was kept. Returns the undo. */
export function keyPickedWords(language: string, first: Iterable<string>): () => void {
  const all = read();
  const before = Object.fromEntries(Object.entries(all).filter(([key]) => wordOfKey(key)[0] === language));
  const after = keyed(before, new Set([...first].map((word) => keyAsSpelled(language, word))));
  const changed = Object.keys({ ...before, ...after }).filter((key) => before[key] !== after[key]);
  const store = (from: Picks, keys: readonly string[]) => {
    const now = { ...read() };
    for (const key of keys) {
      if (from[key] === undefined) delete now[key];
      else now[key] = from[key];
    }
    picks.value = now;
  };
  if (changed.length === 0) return () => {};
  store(after, changed);
  // A definition the reader picked since stays.
  return () => store(before, changed.filter((key) => read()[key] === after[key]));
}

/** Restored picks replace this device's for the same word; the device's other picks stay. */
export function mergeSensePicks(restored: Picks): void {
  picks.value = { ...read(), ...keyed(restored) };
}

/** Forget the meaning picked for the word: the dictionary's order, fitted to the sentence, holds again. */
export function forgetPick(language: string, word: string): void {
  const { [keyOf(language, word)]: _, ...rest } = read();
  picks.value = rest;
}
