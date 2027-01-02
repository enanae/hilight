/**
 * One object for each dictionary entry the Chinese worker gives, shared by every place its word is met (23 Dec 2026).
 *
 * Each answer from the worker is a copy, so the page kept a copy of a word's entry, with all its English senses, for
 * each time the word is in the book: about 300 MB for a long novel with every paragraph its own, against about 90 MB
 * for the whole page with the Korean pack, and the iPhone closes the page at about 1,060 MB. A book holds tens of
 * thousands of words but hundreds of thousands of places, so the entries are kept once and the places point to them.
 */
import type { LinderaPiece, Placed } from './lindera';

const encoder = new TextEncoder();

function sameEntry(a: LinderaPiece, b: LinderaPiece): boolean {
  return (
    a.is_unknown === b.is_unknown &&
    a.filedAs === b.filedAs &&
    a.details.length === b.details.length &&
    a.details.every((detail, i) => detail === b.details[i])
  );
}

export class SharedPieces {
  private readonly bySurface = new Map<string, LinderaPiece[]>();

  /** The same places, each pointing to the one kept copy of its entry. */
  share(placed: readonly Placed[]): Placed[] {
    return placed.map(({ piece, whole, ...place }) => ({ ...place, piece: this.entryOf(piece), ...(whole && { whole: this.entryOf(whole) }) }));
  }

  /**
   * The kept copy of this piece's entry. Its byte offsets are those of the word alone, as for the words the counts
   * join (chinese-words.ts): a shared piece is in many texts, and where it is in each is the place's start and end.
   */
  private entryOf(piece: LinderaPiece): LinderaPiece {
    const same = this.bySurface.get(piece.surface);
    const found = same?.find((kept) => sameEntry(kept, piece));
    if (found) return found;
    const kept: LinderaPiece = { ...piece, byte_start: 0, byte_end: encoder.encode(piece.surface).length };
    if (same) same.push(kept);
    else this.bySurface.set(piece.surface, [kept]);
    return kept;
  }
}
