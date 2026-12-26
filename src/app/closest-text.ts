/** Which of several definitions says most what another text says: for a link between words, and a definition seen before. */

/** The English words of a definition worth comparing: lower case, without small words like "of" or "the". */
function contentWords(text: string): string[] {
  return (text.toLowerCase().match(/\p{L}+/gu) ?? []).filter((word) => word.length >= 3 && !SMALL_WORDS.has(word));
}
const SMALL_WORDS = new Set(['the', 'and', 'for', 'with', 'from', 'something', 'someone', 'one', 'that', 'which', 'who', 'not', 'used', 'its', 'his', 'her', 'their']);

/** Two English words share a stem: they are the same, or share a run of five letters (under, underneath; believe, unbelievable). */
function shareStem(a: string, b: string): boolean {
  if (a === b) return true;
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  for (let start = 0; start + STEM_LETTERS <= short.length; start++) if (long.includes(short.slice(start, start + STEM_LETTERS))) return true;
  return false;
}
const STEM_LETTERS = 5;

/**
 * Of `texts`, the one that says most what `hint` says: the same text, else the one sharing most English stems with it
 * (the first of those that share as many); null when none shares one. A link between words names the definition it
 * was drawn with ("under" for bajo in debajo); the linked word's page opens on its definition closest to it.
 */
export function closestText(texts: readonly string[], hint: string): string | null {
  if (texts.includes(hint)) return hint;
  const hintWords = contentWords(hint);
  const shared = (text: string) => contentWords(text).filter((word) => hintWords.some((other) => shareStem(word, other))).length;
  let best: string | null = null;
  let bestShared = 0;
  for (const text of texts) {
    const count = shared(text);
    if (count > bestShared) [best, bestShared] = [text, count];
  }
  return best;
}
