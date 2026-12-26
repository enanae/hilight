import { useLayoutEffect } from 'preact/hooks';
import { recordDefinition } from '../../encounters';

/** The definition the panel shows; `settled` is false where it is only a guess, `reading` given where it is not the usual one. */
export interface PanelDefinition {
  text: string;
  settled: boolean;
  reading?: string;
}

/**
 * Remembers the definition the panel shows for a word in its sentence, so that Vocabulary and Practice show the same
 * one (shown-definition.ts); null where the panel shows none of the word's own. Remembered as soon as it is shown, and
 * again when the sentence's translation chooses another: the translation may never come, and a panel is often closed
 * before it does.
 */
export function useRememberedDefinition(language: string, word: string, sentence: string | null, definition: PanelDefinition | null): void {
  const { text, settled, reading } = definition ?? {};
  // As it is drawn: an effect after the drawing never ran where the reader closed the panel at once on a slow phone.
  useLayoutEffect(() => {
    if (sentence !== null && text !== undefined) recordDefinition(language, word, sentence, { text, settled: settled === true, ...(reading !== undefined && { reading }) });
  }, [language, word, sentence, text, settled, reading]);
}
