/**
 * The top of the word panel (stories R5, Q6 and Q11): the headword with its
 * reading, ▶ to hear it, and at the right end the word class ("verb · rozar").
 * For a few seconds after a level change the right end says the new level with
 * Undo; at a chapter's edge it says so ("End of chapter II"). The header keeps
 * its height whatever it says.
 */
import type { ComponentChildren } from 'preact';
import { headerNote } from '../../panel-state';

/** Whether this browser can read a word aloud. */
export const canSpeak = (): boolean => typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance === 'function';

/** Read the word aloud in its language, stopping anything read before. */
export function speak(text: string, lang: string): void {
  if (!canSpeak()) return;
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = lang;
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(utterance);
}

export function PanelHead({ heading, say, lang, wordClass, edge }: { heading: ComponentChildren; say: string; lang: string; wordClass: string; edge: string | null }) {
  const note = headerNote.value;
  return (
    <div class="hl-popup-head word-panel-head">
      <div class="hl-popup-head-main word-panel-word">{heading}</div>
      {canSpeak() && (
        <button type="button" class="word-panel-say" aria-label="Hear it" title="Hear it" onClick={() => speak(say, lang)}>
          <span aria-hidden="true">▶</span>
        </button>
      )}
      <HeadEnd note={note} edge={edge} wordClass={wordClass} />
    </div>
  );
}

/** The right end: the chapter's edge, else a level just set with its Undo, else the word class. */
function HeadEnd({ note, edge, wordClass }: { note: typeof headerNote.value; edge: string | null; wordClass: string }) {
  if (edge) return <span class="word-panel-state">{edge}</span>;
  if (note) {
    return (
      <span class="word-panel-state">
        {note.text}
        {note.undo && (
          <button type="button" class="word-panel-undo" onClick={note.undo}>
            Undo
          </button>
        )}
      </span>
    );
  }
  return wordClass ? <span class="word-panel-class">{wordClass}</span> : null;
}
