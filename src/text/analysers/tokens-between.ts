import type { Token } from '../tokenizer';

/**
 * The tokens covering characters `start` to `end` of the text they split, or undefined when a word is cut there; a
 * cut gap (a space, a stop) keeps its part inside.
 */
export function tokensBetween(tokens: readonly Token[], start: number, end: number): Token[] | undefined {
  const out: Token[] = [];
  let position = 0;
  for (const token of tokens) {
    const from = position;
    const to = position + token.text.length;
    position = to;
    if (to <= start || from >= end) continue;
    if (from >= start && to <= end) out.push(token);
    else if (token.isWord) return undefined;
    else out.push({ text: token.text.slice(Math.max(start, from) - from, Math.min(end, to) - from), isWord: false });
  }
  return out;
}
