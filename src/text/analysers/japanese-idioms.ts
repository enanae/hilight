/**
 * Four-character idioms (四字熟語) kept whole (17 Dec 2026). IPADIC knows the common ones as one word (一石二鳥), but
 * cuts about half of the rest into shorter words (問答 + 無用, 一意 + 専心), and the reader then sees the definition of
 * each part, not the idiom's. japanese-idioms.txt (written by tools/build-japanese-idioms.py from Wiktionary) lists
 * them; pieces right next to each other that spell a listed idiom are joined into one noun.
 */
import listed from './japanese-idioms.txt?raw';
import { field, type LinderaPiece } from './lindera';

const IDIOMS: ReadonlySet<string> = new Set(listed.split('\n').filter((line) => line && !line.startsWith('#')));
const IDIOM_LENGTH = 4;
const KANJI_ONLY = /^[\p{Script=Han}々]+$/u;

/** The number of pieces from `start` that spell a listed idiom, or 0. */
function idiomLength(pieces: readonly LinderaPiece[], start: number): number {
  let text = '';
  for (let end = start; end < pieces.length; end++) {
    const piece = pieces[end]!;
    if (!KANJI_ONLY.test(piece.surface) || (end > start && piece.byte_start !== pieces[end - 1]!.byte_end)) return 0;
    text += piece.surface;
    if ([...text].length > IDIOM_LENGTH) return 0;
    if ([...text].length === IDIOM_LENGTH) return end > start && IDIOMS.has(text) ? end - start + 1 : 0;
  }
  return 0;
}

/** One noun for the pieces of an idiom, read as the pieces were read when each of them was known. */
function idiomPiece(parts: readonly LinderaPiece[]): LinderaPiece {
  const word = parts.map((p) => p.surface).join('');
  const readings = parts.map((p) => (p.is_unknown ? undefined : field(p, 7)));
  const reading = readings.every((r) => r && r !== '*') ? readings.join('') : '*';
  return {
    surface: word,
    details: ['名詞', '一般', '*', '*', '*', '*', word, reading, reading],
    byte_start: parts[0]!.byte_start,
    byte_end: parts[parts.length - 1]!.byte_end,
    is_unknown: false,
  };
}

/** lindera's pieces with each listed idiom IPADIC cut apart joined again. */
export function keepIdioms(pieces: readonly LinderaPiece[]): LinderaPiece[] {
  const kept: LinderaPiece[] = [];
  for (let i = 0; i < pieces.length; i++) {
    const length = idiomLength(pieces, i);
    if (length === 0) {
      kept.push(pieces[i]!);
      continue;
    }
    kept.push(idiomPiece(pieces.slice(i, i + length)));
    i += length - 1;
  }
  return kept;
}
