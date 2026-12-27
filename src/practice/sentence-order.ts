/**
 * Which card comes next, so that two cards in a row never show the same sentence where the round has another card to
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

/** The card just left: its item, and the sentence it showed. */
export interface CardLeft {
  item: string;
  sentence: string | null;
}

/**
 * `queue` with the item to ask after the card `left` at its front, the others in the order they had. That is the first item
 * whose sentence is another one; an item whose sentence more than half of the cards left share goes before it, or those
 * cards would be left over for the end, one after another. With nothing else to ask, the queue is as it was.
 */
export function withAnotherSentenceNext(queue: readonly string[], left: CardLeft, sentenceOf: SentenceOfItem): string[] {
  const isAnother = (item: string) => item !== left.item && !sameSentence(sentenceOf(item), left.sentence);
  const isCrowded = (item: string) => isAnother(item) && sharing(queue, item, sentenceOf) * 2 > queue.length;
  const next = (queue.length <= LOOKED_THROUGH ? queue.find(isCrowded) : undefined) ?? queue.find(isAnother);
  if (next === undefined || next === queue[0]) return [...queue];
  const at = queue.indexOf(next);
  return [next, ...queue.slice(0, at), ...queue.slice(at + 1)];
}

/** How many of the queue's cards show the item's sentence, its own included. */
function sharing(queue: readonly string[], item: string, sentenceOf: SentenceOfItem): number {
  const sentence = sentenceOf(item);
  return sentence === null ? 0 : queue.filter((other) => sameSentence(sentenceOf(other), sentence)).length;
}
