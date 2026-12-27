/** Saved words, made reactive. */
import { signal } from '@preact/signals';
import { vocabulary } from '../vocab/vocabulary';
import { afterFrame } from '../browser-turns';

/** Changes whenever saved words change or a language finishes loading; read it to re-render on vocabulary changes. */
export const vocabularyVersion = signal(0);
vocabulary.subscribe(() => vocabularyVersion.value++);

/**
 * vocabularyVersion, caught up just after the next frame: for what is worked out again over the whole book at a
 * change but is not on screen at once (the chapter's end), so that a word just marked is painted before that work.
 */
export const settledVocabularyVersion = signal(0);
let settling = false;
vocabulary.subscribe(() => {
  if (settling) return;
  settling = true;
  const catchUp = () => {
    settling = false;
    settledVocabularyVersion.value = vocabularyVersion.peek();
  };
  void afterFrame().then(catchUp);
});
