/**
 * Book words inside app text (style guide 6, "Book words inside a line"): a line the app writes in English can name
 * words of the book's language: a compound's parts ("voks wax + barn child"), the part or expression a definition
 * belongs to ("krig: war", "a través de: across"), the dictionary word a form is of ("the yo form of bajar"). Each
 * such word is drawn in the book's face and the English around it in the interface's face, so the reader can tell
 * which words are Norwegian and which are English (Ane, 11 Dec, on "Voksbarna").
 *
 * A line is a list of pieces; `book` marks the book's words. The component that draws them is BookPieces.
 */
export interface TextPiece {
  text: string;
  book?: true;
}

const lower = (text: string) => text.normalize('NFC').toLocaleLowerCase();

/** The text with each whole-word `word` in it marked as the book's (bajar in "the yo form of bajar"). */
export function markWords(text: string, words: readonly string[]): TextPiece[] {
  const wanted = words.filter((word) => word.trim().length > 0).map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (wanted.length === 0) return [{ text }];
  // Longest first, so that "a través de" is taken whole before "a".
  wanted.sort((a, b) => b.length - a.length);
  const split = text.split(new RegExp(`(?<![\\p{L}\\p{N}])(${wanted.join('|')})(?![\\p{L}\\p{N}])`, 'u'));
  return joinPieces(split.map((piece, i) => (i % 2 === 1 ? { text: piece, book: true as const } : { text: piece })));
}

/**
 * A definition line as pieces, its book words marked: only in the shapes the app itself writes, and only where the
 * marked words belong to `word` (the word the line is a definition of), so that an English line is never taken for
 * the book's:
 * - a compound's parts side by side (partSenses): "voks wax + barn child", each part found in the word in order;
 * - a part's or an expression's definition: "krig: war" (a part of krigsakademiet), "a través de: across" (an
 *   expression the word is read inside).
 * Any other line is one English piece.
 */
export function definitionPieces(text: string, word: string): TextPiece[] {
  return partsLine(text, word) ?? namedLine(text, word) ?? [{ text }];
}

function partsLine(text: string, word: string): TextPiece[] | null {
  const segments = text.split(' + ');
  if (segments.length < 2) return null;
  const whole = lower(word);
  let from = 0;
  const pieces: TextPiece[] = [];
  for (const [i, segment] of segments.entries()) {
    const found = /^(\S+)(\s.*)?$/su.exec(segment);
    if (!found) return null;
    const part = found[1] ?? '';
    const gloss = found[2] ?? '';
    const at = whole.indexOf(lower(part), from);
    if (at < 0) return null;
    from = at + part.length;
    if (i > 0) pieces.push({ text: ' + ' });
    pieces.push({ text: part, book: true }, { text: gloss });
  }
  return joinPieces(pieces);
}

/** At most this many words before the colon: an expression, not an English sentence. */
const NAMED_WORDS = 5;

function namedLine(text: string, word: string): TextPiece[] | null {
  const colon = text.indexOf(': ');
  if (colon <= 0) return null;
  const named = text.slice(0, colon);
  const words = named.split(/\s+/u);
  if (words.length > NAMED_WORDS) return null;
  const whole = lower(word);
  const said = lower(named);
  // A part of the word (krig in krigsakademiet), or an expression holding the word (a través de holding través).
  const part = words.length === 1 && whole.includes(said);
  // An English line that starts with a capital ("Used with a: …") is not an expression, unless the capital is the
  // word's own (German "Angst haben: to be afraid").
  const capital = /^\p{Lu}/u.test(named) && lower(words[0] ?? '') !== whole;
  const holding = !capital && words.some((one) => lower(one) === whole);
  if (!part && !holding) return null;
  return [{ text: named, book: true }, { text: text.slice(colon) }];
}

/** Pieces with the empty ones left out and neighbours of one kind joined. */
function joinPieces(pieces: readonly TextPiece[]): TextPiece[] {
  const joined: TextPiece[] = [];
  for (const piece of pieces) {
    if (piece.text === '') continue;
    const last = joined.at(-1);
    if (last && Boolean(last.book) === Boolean(piece.book)) joined[joined.length - 1] = { ...last, text: last.text + piece.text };
    else joined.push(piece);
  }
  return joined;
}
