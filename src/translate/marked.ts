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

/** The sentence as HTML, with the word wrapped in the one tag the translation is read for. */
export function markedSentence(before: string, word: string, after: string): string {
  return `${escape(before)}<b>${escape(word)}</b>${escape(after)}`;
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

/** The translated HTML as plain text: without its tags, entities read. */
export function withoutTags(html: string): string {
  return unescape(html.replace(/<[^>]*>/g, ''));
}
