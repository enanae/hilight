/** What Practice asks, as items: a saved word as it is, or a saved phrase. In a file that imports nothing, since the start page counts them too. */

/** A card's item is a saved word, or a saved phrase as this prefix and its id (no word holds a line break). */
const PHRASE_ITEM = 'phrase\n';
export const phraseItem = (id: string): string => PHRASE_ITEM + id;
export const phraseIdOf = (item: string): string | null => (item.startsWith(PHRASE_ITEM) ? item.slice(PHRASE_ITEM.length) : null);

/** Words and phrases in turn (a word, then a phrase) until one runs out, then the rest. */
export function inTurn<T>(words: readonly T[], phrases: readonly T[]): T[] {
  const out: T[] = [];
  for (let i = 0; i < Math.max(words.length, phrases.length); i++) {
    if (i < words.length) out.push(words[i]!);
    if (i < phrases.length) out.push(phrases[i]!);
  }
  return out;
}
