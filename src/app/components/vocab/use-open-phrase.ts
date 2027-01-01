/** The phrase whose page is open in Vocabulary, and opening one from the list (VT9). */
import type { SavedPhrase } from '../../../phrases/store';
import { forgetPhrase } from './phrase-changes';
import type { SoughtWord } from './use-sought-word';

export function useOpenPhrase(savedPhrases: readonly SavedPhrase[], sought: SoughtWord, closeWordPages: () => void) {
  const { openPhraseId, setOpenPhraseId, unsavedPhrase } = sought;
  // As stored now, so that a level picked on its page shows at once; gone once forgotten.
  const saved = savedPhrases.find((phrase) => phrase.id === openPhraseId);
  const openPhrase = saved ?? (openPhraseId !== null && unsavedPhrase?.id === openPhraseId ? unsavedPhrase : null);

  /** Open a phrase's page; the list keeps it as the row pointed at. */
  function showPhrase(id: string): void {
    if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur();
    sought.setShownPhrase(id);
    sought.phraseFromBook.current = false;
    setOpenPhraseId(id);
    // A phrase picked in the list takes the page's place: a word's page open beside the list (a laptop) closes, or
    // the phrase showed only a click later (R19).
    closeWordPages();
  }

  /** Forgets the open phrase and closes its page; null while the phrase is not saved. */
  const forgetOpenPhrase = saved
    ? () => {
        setOpenPhraseId(null);
        void forgetPhrase(saved);
      }
    : null;

  return { openPhrase, showPhrase, forgetOpenPhrase };
}
