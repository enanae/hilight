/**
 * Levels that an earlier version moved to the wrong word, given back (Ane, 4 Dec 2026). While the table of word
 * forms was still loading, a saved word's dictionary form was a guess from an earlier lookup ("los" → "el", "una" →
 * "un", "lo" → "él"), and the word's level was moved to that guess. Once the table was in use it said "los" is a
 * dictionary form of its own, so "los" showed no level, and a level given to it again was moved again at the next
 * start. See vocabulary.ts (consolidate) and forms/registry.ts (formTableSettled) for the fix itself.
 *
 * A word is given a level back when, with the table in use:
 * - it has no level of its own and is its own dictionary form (its level is shown on itself), and
 * - another dictionary form it could have (the table's, or an earlier lookup's) has a level: where the level went.
 * The level given is the one the word last had in the reader's records (the diary, or the rows kept before levels
 * first followed dictionary forms), else the level of the form it went to (what the word showed before the table).
 */
import type { Level, WordLevel } from '../types';

export interface MovedLevelsInput {
  /** The saved words of the language with their levels (rows, not what forms show). */
  saved: ReadonlyMap<string, Level>;
  /** Words the reader's records name, with the level each last had there. */
  recorded: ReadonlyMap<string, Level>;
  /** Words whose level is shown on themselves now (their dictionary form is themselves). */
  isOwnForm(word: string): boolean;
  /** The other dictionary forms a word could have: the table's and an earlier lookup's, without the word. */
  otherForms(word: string): string[];
  /** Words to consider: those the lookups gave a dictionary form, and those the records name. */
  words: Iterable<string>;
  /** A level's place in the reader's order (higher: further along). */
  rank(level: Level): number;
}

/** The levels to give back, one entry per word. */
export function movedLevels({ saved, recorded, isOwnForm, otherForms, words, rank }: MovedLevelsInput): WordLevel[] {
  const entries: WordLevel[] = [];
  const seen = new Set<string>();
  for (const word of words) {
    if (seen.has(word)) continue;
    seen.add(word);
    if (saved.has(word) || !isOwnForm(word)) continue;
    const wentTo = otherForms(word)
      .map((form) => saved.get(form))
      .filter((level): level is Level => level !== undefined);
    if (wentTo.length === 0) continue;
    const furthest = wentTo.reduce((a, b) => (rank(b) > rank(a) ? b : a));
    const level = recorded.has(word) ? recorded.get(word)! : furthest;
    if (level !== 0) entries.push({ word, level });
  }
  return entries;
}
