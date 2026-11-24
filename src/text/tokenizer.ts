/**
 * The one rule for what a word and a sentence are, and how a word is
 * normalised. Segmentation uses Intl.Segmenter, so scripts written without
 * spaces (Chinese, Japanese, Thai) split into words too.
 */

export interface Token {
  text: string;
  isWord: boolean;
}

const segmenters = new Map<string, Intl.Segmenter>();

/** One segmenter per locale and granularity; an invalid locale tag falls back to 'und'. */
function segmenterFor(locale: string, granularity: 'word' | 'sentence'): Intl.Segmenter {
  const key = `${locale}:${granularity}`;
  let segmenter = segmenters.get(key);
  if (!segmenter) {
    try {
      segmenter = new Intl.Segmenter(locale, { granularity });
    } catch {
      segmenter = new Intl.Segmenter('und', { granularity });
    }
    segmenters.set(key, segmenter);
  }
  return segmenter;
}

/** Split text into words and the gaps between them (spaces, punctuation). */
export function tokenize(text: string, locale: string): Token[] {
  const tokens: Token[] = [];
  for (const part of segmenterFor(locale, 'word').segment(text)) {
    tokens.push({ text: part.segment, isWord: part.isWordLike === true });
  }
  return tokens;
}

/** NFC, locale-aware lower case, trimmed. */
export function normalizeWord(word: string, locale: string): string {
  return word.normalize('NFC').toLocaleLowerCase(locale).trim();
}

/** The normalised words of a text, in order, with repeats. */
export function wordsOf(text: string, locale: string): string[] {
  return tokenize(text, locale)
    .filter((token) => token.isWord)
    .map((token) => normalizeWord(token.text, locale));
}

/** Trimmed, non-empty sentences. */
export function splitSentences(text: string, locale: string): string[] {
  return Array.from(segmenterFor(locale, 'sentence').segment(text), (part) => part.segment.trim()).filter(Boolean);
}
