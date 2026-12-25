import { useEffect } from 'preact/hooks';
import { recordDefinition } from '../../encounters';
import { translateAround, type WordInSentence } from '../../sentence-help';

/**
 * Remembers the definition the panel shows for a word in its sentence, so that Vocabulary and Practice show the same
 * one (shown-definition.ts); `settled` is false where it is only a guess. Null for `definition` where the panel shows
 * none of the word's own. Waits until
 * the sentence is translated, where this device can: the translation may still choose another. A panel closed before
 * then leaves nothing, and the other screens read the sentence themselves.
 */
export function useRememberedDefinition(language: string, word: string, around: WordInSentence | null, definition: string | null, settled: boolean): void {
  const sentence = around?.sentence ?? null;
  useEffect(() => {
    if (sentence === null || definition === null) return;
    let shown = true;
    void translateAround(around!, language)
      .catch(() => null)
      .then(() => shown && recordDefinition(language, word, sentence, { text: definition, settled }));
    return () => void (shown = false);
  }, [language, word, sentence, definition, settled]);
}
