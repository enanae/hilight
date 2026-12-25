/** Unpacks what Anki packed with zstd, a piece at a time, and stops when it turns out larger than a phone can hold. */

export class TooLargeError extends Error {
  constructor(bytes: number) {
    super(`The collection is too large to read (${bytes} bytes or more)`);
  }
}

/** The packed bytes given to the unpacker at once. */
const PIECE = 1024 * 1024;

export async function unpackZstd(packed: Uint8Array, mostBytes: number): Promise<Uint8Array> {
  const { Decompress } = await import('fzstd');
  const pieces: Uint8Array[] = [];
  let size = 0;
  const unpacker = new Decompress((piece) => {
    size += piece.length;
    if (size > mostBytes) throw new TooLargeError(size);
    pieces.push(piece);
  });
  for (let at = 0; at < packed.length; at += PIECE) unpacker.push(packed.subarray(at, at + PIECE), at + PIECE >= packed.length);
  return joined(pieces, size);
}

function joined(pieces: readonly Uint8Array[], size: number): Uint8Array {
  const whole = new Uint8Array(size);
  let at = 0;
  for (const piece of pieces) {
    whole.set(piece, at);
    at += piece.length;
  }
  return whole;
}
