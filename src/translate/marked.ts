/**
 * Which words of a translation a word turned into. The on-device engine (Bergamot) carries HTML tags over onto the
 * translated words they wrap, by its own word alignment: "El sobre estaba <b>húmedo</b>" comes back as "The envelope
 * was <b>damp</b>". So the word is wrapped in a tag, and what the tag wraps in the translation is the word's part. An
 * empty tag means the word turned into no word of its own: it does a grammar job (的 in 美味的野草, 了 at a
 * sentence's end). Pure.
 */

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const escape = (text: string) => text.replace(/[&<>"]/g, (c) => ESCAPES[c]!);

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", '#39': "'", nbsp: ' ' };
const unescape = (text: string) => text.replace(/&(amp|lt|gt|quot|apos|#39|nbsp);/g, (_, name: string) => ENTITIES[name]!);

/** A stretch of a sentence: `own` for the words whose part of the translation is asked for. */
export interface SentencePiece {
  text: string;
  own: boolean;
}

/** The sentence as HTML, with the word wrapped in the one tag the translation is read for. */
export function markedSentence(before: string, word: string, after: string): string {
  return markedPieces([
    { text: before, own: false },
    { text: word, own: true },
    { text: after, own: false },
  ]);
}

/** The sentence as HTML, with each stretch of the words asked for wrapped in the tag: 一邊 … 一邊 …. */
export function markedPieces(pieces: readonly SentencePiece[]): string {
  return pieces.map(({ text, own }) => (own ? `<b>${escape(text)}</b>` : escape(text))).join('');
}

/**
 * The words the tag wraps in the translated HTML, in order (a word can turn into words in two places: 被 in 毛都被火燒掉了
 * is "was … by"); [] when the tags wrap nothing; null when the translation has no such tag at all, so it says nothing.
 */
export function markedWords(html: string): string[] | null {
  const pieces = [...html.matchAll(/<b>([\s\S]*?)<\/b>/g)].map((match) => unescape(match[1]!.replace(/<[^>]*>/g, '')));
  if (pieces.length === 0) return null;
  return pieces.flatMap((piece) => piece.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? []);
}

/** Small words that may stand unmarked between two marked pieces of one phrase: "filled <with> dirt", "quality <of the> goods". */
const JOINING = new Set(['a', 'an', 'the', 'of', 'and', 'to', 'in', 'on', 'at', 'with', 'by', 'for', 'from', 'is', 'are', 'was', 'were', 'be', 'been']);

/**
 * The marked words as one piece of the translation, as it prints them ("U.S. troops"), with the few small words that
 * stand unmarked between them; null when they stand apart in it, and so are no phrase: in "the corners were not filled
 * with the dirt he saw" marked at "corners" and "saw", or when nothing is marked.
 */
export function markedRun(html: string): string | null {
  const parts = html.split(/<b>([\s\S]*?)<\/b>/).map((part) => unescape(part.replace(/<[^>]*>/g, '')));
  // Odd parts are marked; the even ones stand before, between and after them.
  const marked = parts.flatMap((part, i) => (i % 2 === 1 && /[\p{L}\p{N}]/u.test(part) ? [i] : []));
  if (marked.length === 0) return null;
  const [first, last] = [marked[0]!, marked.at(-1)!];
  for (let i = first; i < last; ) {
    const next = marked.find((at) => at > i)!;
    const between = parts.slice(i + 1, next).join('');
    const words = between.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? [];
    if (words.length > MOST_JOINING || /[.;:!?()]/u.test(between) || !words.every((word) => JOINING.has(word.toLowerCase()))) return null;
    i = next;
  }
  return parts.slice(first, last + 1).join('').replace(/\s+/gu, ' ').trim();
}

/** The most small words that may stand between two marked pieces. */
const MOST_JOINING = 2;

/** The translated HTML as plain text: without its tags, entities read. */
export function withoutTags(html: string): string {
  return unescape(html.replace(/<[^>]*>/g, ''));
}
