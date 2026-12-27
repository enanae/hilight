/**
 * Which card comes next, so that cards close to each other do not show the same sentence where the round has others to
 * put between them: the sentence just read with its word in full gave away the next card's gap (simulated readers,
 * 25 Dec 2026).
 */

/** The sentence an item's card shows, or null while it is not known or when there is none. */
export type SentenceOfItem = (item: string) => string | null;

/** Two cut sentences that share this many characters in a row are pieces of one. */
const SHARED_CHARS = 20;
/** With more cards left than this, the ones that share a sentence need no thought yet: there is room to part them later. */
const LOOKED_THROUGH = 20;

/** Whether two cards' sentences are the same, or pieces of the same one: a long sentence is cut around each card's word. */
export function sameSentence(one: string | null, other: string | null): boolean {
  if (!one || !other) return false;
  if (one === other) return true;
  const a = withoutCuts(one);
  const b = withoutCuts(other);
  if (a.includes(b) || b.includes(a)) return true;
  return a !== one && b !== other && shareAStretch(a, b);
}

const withoutCuts = (sentence: string): string => sentence.replace(/^…|…$/g, '');

function shareAStretch(a: string, b: string): boolean {
  for (let at = 0; at + SHARED_CHARS <= a.length; at++) if (b.includes(a.slice(at, at + SHARED_CHARS))) return true;
  return false;
}

/** A card the reader has left: its item, and the sentence it showed. */
export interface CardLeft {
  item: string;
  sentence: string | null;
}

/**
 * A sentence is remembered over this many cards: with one card between them, it still gave the gap away (27 Dec 2026).
 * In rounds of 12 from 45 simulated readers' words, 67 of 568 cards showed a sentence again within four cards when only
 * the last card was looked at, and 40 when four are.
 */
export const CARDS_REMEMBERED = 4;

/**
 * `queue` with the item to ask next at its front, the others in the order they had. `left` are the cards just left, the
 * last one first. Next comes the first item whose sentence none of them showed, or, where every item's was shown, as few
 * cards ago as can be avoided; an item whose sentence more than half of the cards left share goes before it, or those
 * cards would be left over for the end, one after another. With nothing else to ask, the queue is as it was.
 */
export function withAnotherSentenceNext(queue: readonly string[], left: readonly CardLeft[], sentenceOf: SentenceOfItem): string[] {
  const [last] = left;
  if (!last) return [...queue];
  // A missed card that comes back shows its own sentence again: only just after itself is that too soon.
  const shownBy = (item: string) => (card: CardLeft) => item !== card.item && sameSentence(sentenceOf(item), card.sentence);
  const isAnother = (item: string, cards: number) => item !== last.item && !left.slice(0, cards).some(shownBy(item));
  const isCrowded = (item: string) => isAnother(item, 1) && sharing(queue, item, sentenceOf) * 2 > queue.length;
  let next = queue.length <= LOOKED_THROUGH ? queue.find(isCrowded) : undefined;
  for (let cards = left.length; cards > 0; cards--) next ??= queue.find((item) => isAnother(item, cards));
  if (next === undefined || next === queue[0]) return [...queue];
  const at = queue.indexOf(next);
  return [next, ...queue.slice(0, at), ...queue.slice(at + 1)];
}

/** How many of the queue's cards show the item's sentence, its own included. */
function sharing(queue: readonly string[], item: string, sentenceOf: SentenceOfItem): number {
  const sentence = sentenceOf(item);
  return sentence === null ? 0 : queue.filter((other) => sameSentence(sentenceOf(other), sentence)).length;
}
