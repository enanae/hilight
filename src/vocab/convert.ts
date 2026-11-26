/** Moving saved words onto the keys the current tokenizer produces, after a word analyser came into use. */
import { tokenize, wordKey } from '../text/tokenizer';
import type { Level, WordLevel } from '../types';

/**
 * How saved words map onto the keys the current tokenizer produces: for each
 * saved word, tokenize it; when it comes out as exactly one word token whose
 * key differs, it moves to that key. A word that tokenizes into several words,
 * or into none, stays as it is.
 */
export function planConversion(saved: WordLevel[], language: string): { from: WordLevel; to: string }[] {
  const plan: { from: WordLevel; to: string }[] = [];
  for (const entry of saved) {
    const words = tokenize(entry.word, language).filter((token) => token.isWord);
    const only = words.length === 1 ? words[0] : undefined;
    if (!only) continue;
    const key = wordKey(only, language);
    if (key && key !== entry.word) plan.push({ from: entry, to: key });
  }
  return plan;
}

/**
 * The level changes that carry out a plan: each moved word is forgotten and
 * its target gets its level. When several words move to one key, or the key
 * is already saved, the level further along the reader's order wins: `rank`
 * gives a level's place in it (the default order, 0 1 2, when absent).
 */
export function conversionEntries(
  plan: { from: WordLevel; to: string }[],
  saved: WordLevel[],
  rank: (level: Level) => number = (level) => level,
): WordLevel[] {
  const before = new Map(saved.map((w) => [w.word, w.level]));
  const after = new Map<string, Level>(before);
  for (const { from } of plan) after.delete(from.word);
  for (const { from, to } of plan) {
    const current = after.get(to);
    if (current === undefined || rank(from.level) > rank(current)) after.set(to, from.level);
  }
  const entries: WordLevel[] = [];
  for (const word of before.keys()) if (!after.has(word)) entries.push({ word, level: 0 });
  for (const [word, level] of after) if (before.get(word) !== level) entries.push({ word, level });
  return entries;
}
