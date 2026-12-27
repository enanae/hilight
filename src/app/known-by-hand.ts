/** The words marked Known one by one in this visit, by language: many of them show that the reader knows some of it. */
import { onLevelSet } from './level-source';
import { levels } from './state';

/** This many show it. */
export const KNOWN_BY_HAND = 5;

const known = new Map<string, Set<string>>();

export function watchKnownByHand(): () => void {
  return onLevelSet(({ level, change }) => {
    const words = known.get(change.language) ?? new Set<string>();
    known.set(change.language, words);
    const word = change.entries[0]!.word;
    if (level === levels.peek().at(-1)?.id) words.add(word);
    else words.delete(word);
  });
}

export function knowsMany(lang: string): boolean {
  return (known.get(lang)?.size ?? 0) >= KNOWN_BY_HAND;
}
