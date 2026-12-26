/**
 * "Show Chinese characters (hanja), such as 同生, beside Korean words?", in the word panel at the first Korean words
 * that have them, until the reader answers or three words have asked it. It took the place of the question before the
 * book (first-impression interviews, 24 Dec 2026): it asks what to show, not what the reader can read, as readers who
 * knew a few hanja answered "Do you read hanja?" with No and lost them. Unanswered, hanja stay off; Settings has the choice.
 */
import type { JSX } from 'preact';
import { useEffect } from 'preact/hooks';
import { noteAskedForHanja } from '../../hanja-question';
import { showsHanja } from '../../state';

export function HanjaQuestion({ word, hanja, onResize }: { word: string; hanja: string; onResize(): void }): JSX.Element {
  useEffect(() => {
    noteAskedForHanja(word);
    onResize();
  }, [word]);
  const answer = (shows: boolean) => (event: MouseEvent) => {
    event.stopPropagation();
    showsHanja.value = shows;
    onResize();
  };
  return (
    <div class="word-panel-hanja-question" role="group" aria-label="Hanja">
      <p>
        Show Chinese characters (hanja), such as <span lang="ko-Hani">{hanja}</span>, beside Korean words?
      </p>
      <button type="button" class="panel-button" onClick={answer(true)}>
        Show
      </button>
      <button type="button" class="panel-button" onClick={answer(false)}>
        Don’t show
      </button>
    </div>
  );
}
