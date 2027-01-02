/**
 * What the adapters share for reading lindera's output: the fields of a
 * token, and where each token sits in the text. lindera counts in UTF-8
 * bytes; the rest of the app counts in string indices.
 */

/** The fields of a lindera token that the adapters read. */
export interface LinderaPiece {
  surface: string;
  /** The dictionary's columns for the piece; what each holds differs per dictionary. '*' when empty. */
  details: string[];
  /** UTF-8 byte offsets into the text. */
  byte_start: number;
  byte_end: number;
  /** Not in the dictionary. */
  is_unknown: boolean;
  /**
   * Chinese: the dictionary's Traditional spelling, when the word is printed in another variant and kept as printed
   * (chinese-words.ts, sameWordSimplified: 閒逛 is filed as 閑逛). Before 17 Dec 2026 the word was saved under it.
   */
  filedAs?: string;
}

/** What the adapters use of a lindera tokenizer. */
export interface LinderaTokenizer {
  tokenize(text: string): (LinderaPiece & { free(): void })[];
}

/** A piece with its place in the text as string indices. */
export interface Placed {
  start: number;
  end: number;
  piece: LinderaPiece;
  /** Chinese: the entry of the word whose first half this is, printed apart (见 in 见了面), and where its second half ends. */
  whole?: LinderaPiece;
  wholeEnd?: number;
}

/** lindera's pieces for a text as plain objects; lindera's own token objects are freed. */
export function readPieces(tokenizer: LinderaTokenizer, text: string): LinderaPiece[] {
  const raw = tokenizer.tokenize(text);
  const pieces: LinderaPiece[] = [];
  try {
    for (const t of raw) {
      pieces.push({ surface: t.surface, details: t.details, byte_start: t.byte_start, byte_end: t.byte_end, is_unknown: t.is_unknown });
    }
  } finally {
    for (const t of raw) t.free();
  }
  return pieces;
}

/** The pieces with their places in the text, in order; pieces whose bytes do not map onto the text are dropped. */
export function place(text: string, pieces: readonly LinderaPiece[]): Placed[] {
  const placed: Placed[] = [];
  let index = 0;
  let byte = 0;
  const advanceTo = (target: number): number | null => {
    while (byte < target && index < text.length) {
      const code = text.codePointAt(index)!;
      byte += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
      index += code > 0xffff ? 2 : 1;
    }
    return byte === target ? index : null;
  };
  for (const piece of pieces) {
    if (piece.byte_start < byte || piece.byte_end <= piece.byte_start) continue;
    const start = advanceTo(piece.byte_start);
    const end = start === null ? null : advanceTo(piece.byte_end);
    if (start !== null && end !== null) placed.push({ start, end, piece });
  }
  return placed;
}

/** Column i of a piece's details, or undefined when it is empty ('*'). */
export function field(piece: LinderaPiece, i: number): string | undefined {
  const value = piece.details[i];
  return value && value !== '*' ? value : undefined;
}
