/**
 * The state line's text for words that are part of a saved phrase in another
 * shape (a partial match, src/phrases/chunks.ts): the saved phrase, which
 * opens it, asked as a question with answers that say what they do (Ane's
 * note from user testing: "Same phrase" and "Different phrase" did not say
 * it): "Yes, mark it as that phrase" keeps this shape as a variant of the
 * phrase, so that it is marked as the phrase wherever it appears; "No, don't
 * suggest it here" stops the suggestion for these words
 * (src/phrases/variants.ts). Both have an undo in the same line.
 * Placeholder text, for the writer.
 */
import { phraseText } from '../../phrases/selection';
import { openSavedPhrase } from '../../phrases/selection';
import { phraseStore, phrasesVersion } from '../../phrases/store';
import { variantOf, withDeclined, withVariant } from '../../phrases/variants';
import type { PartialOnPage } from '../../phrases/chunks';
import { offerUndo } from '../popup-undo';
import { sentenceAround } from '../sentence';
import { language } from '../state';

export function LikePhrase({ match }: { match: PartialOnPage }) {
  phrasesVersion.value;
  const lang = language.value;
  const row = phraseStore.get(lang, match.id);
  if (!row) return null;

  async function same(): Promise<void> {
    const before = phraseStore.get(lang, match.id);
    const first = match.matched[0];
    if (!before || !first) return;
    const sentence = sentenceAround(first, lang)?.text ?? null;
    await phraseStore.put(withVariant(before, variantOf(match, phraseText(match.words), sentence)));
    offerUndo('Marked as your phrase', () => phraseStore.put(before));
  }

  async function notSame(): Promise<void> {
    const before = phraseStore.get(lang, match.id);
    if (!before) return;
    await phraseStore.put(withDeclined(before, match.key));
    offerUndo('This won’t be suggested here again', () => phraseStore.put(before));
  }

  return (
    <div class="hl-popup-like" role="group" aria-label="Similar to a saved phrase">
      <span class="hl-popup-like-text">
        Another form of your phrase{' '}
        <button type="button" class="btn btn-secondary btn-small hl-popup-like-open" lang={lang} dir="auto" onClick={() => openSavedPhrase(row)}>
          {row.text}
        </button>
        <span class="hl-popup-like-mark">?</span>
      </span>
      <span class="hl-popup-like-actions">
        <button type="button" class="btn btn-secondary btn-small" title="These words will be marked as your phrase, here and wherever they appear in this form" onClick={() => void same()}>
          Yes, mark it as that phrase
        </button>
        <button type="button" class="btn btn-secondary btn-small" title="These words will no longer be suggested as a form of your phrase" onClick={() => void notSame()}>
          No, don’t suggest it here
        </button>
      </span>
    </div>
  );
}

/** The partial match the words of a selection make: every word matched is selected, and every word selected is in it. */
export function selectionPartial(words: readonly HTMLElement[], around: (span: HTMLElement) => PartialOnPage | null): PartialOnPage | null {
  const first = words[0];
  const match = first ? around(first) : null;
  if (!match) return null;
  const inside = new Set(match.words);
  return words.every((w) => inside.has(w)) && match.matched.every((w) => words.includes(w)) ? match : null;
}
