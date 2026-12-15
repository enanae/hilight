/**
 * The reader settles a partial match once (V.3 in docs/phrase-selection-plan.md):
 * "Same expression" keeps the shape on the page as a variant of the saved
 * phrase, which is from then on recognised in full wherever its dictionary
 * forms follow each other with only grammar words between them (chunks.ts);
 * "Not the same" stops the suggestion for that run of dictionary forms. Both
 * change only the phrase's row; the words keep their levels.
 */
import { formsKey, type PartialOnPage } from './chunks';
import type { PhraseVariant, SavedPhrase } from './db';

/** The variant a partial match on the page stands for: its words matched, their dictionary forms, the text from the first to the last, the sentence. */
export function variantOf(match: Pick<PartialOnPage, 'matched' | 'key'>, text: string, sentence: string | null, added = new Date().toISOString()): PhraseVariant {
  return { text, words: match.matched.map((span) => span.dataset.word ?? ''), forms: match.key.split(' '), sentence, added };
}

/** The row with the variant added (replacing one with the same dictionary forms), and its forms no longer declined. */
export function withVariant(row: SavedPhrase, variant: PhraseVariant): SavedPhrase {
  const key = formsKey(variant.forms);
  const variants = [...(row.variants ?? []).filter((v) => formsKey(v.forms) !== key), variant];
  const notSame = (row.notSame ?? []).filter((k) => k !== key);
  const next: SavedPhrase = { ...row, variants };
  if (notSame.length > 0) next.notSame = notSame;
  else delete next.notSame;
  return next;
}

/** The row with a run of dictionary forms declined ("Not the same"). */
export function withDeclined(row: SavedPhrase, key: string): SavedPhrase {
  return (row.notSame ?? []).includes(key) ? row : { ...row, notSame: [...(row.notSame ?? []), key] };
}

/** The row without one of its variants. */
export function withoutVariant(row: SavedPhrase, variant: PhraseVariant): SavedPhrase {
  const key = formsKey(variant.forms);
  const variants = (row.variants ?? []).filter((v) => formsKey(v.forms) !== key);
  const next: SavedPhrase = { ...row, variants };
  if (variants.length === 0) delete next.variants;
  return next;
}
