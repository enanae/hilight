/**
 * What the open phrase's card lets the reader do, as its own buttons do it (PhraseSheet.tsx sets it at each drawing).
 * The keys read it, so that a key never does what the card's button for it does not offer: until 25 Dec 2026, I on a
 * grammar pattern made its words a name although Ignore was greyed out.
 */
import type { Level } from '../types';

export interface PhraseCard {
  /** Gives the phrase a level, which saves it, and with `move` goes on to the next word; null while the card has no levels to give. */
  giveLevel: ((level: Level, move?: boolean) => void) | null;
  /** Null where the card's Ignore is greyed out, or is Forget instead. */
  ignore: (() => void) | null;
}

export const phraseCard: { current: PhraseCard | null } = { current: null };
