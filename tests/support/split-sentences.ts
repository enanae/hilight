import { sentenceBounds } from '../../src/text/tokenizer';

/** The text's sentences as sentenceBounds finds them, trimmed, without empty ones. */
export function splitSentences(text: string, locale: string): string[] {
  return sentenceBounds(text, locale)
    .map(({ start, end }) => text.slice(start, end).trim())
    .filter(Boolean);
}
