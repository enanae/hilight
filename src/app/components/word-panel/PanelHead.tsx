/**
 * The top of the word panel (stories R5, Q6 and Q11): the headword with its
 * reading, ▶ to hear it, and at the right end the word class ("verb · rozar").
 * Above it, the panel's top row (round A, story MA1): what was just done with
 * Undo, or the chapter's edge ("End of chapter II"), beside the grab handle.
 * The row is 40 px tall whatever it says, so the panel never changes height.
 */
import type { ComponentChildren } from 'preact';
import { clearHeaderNote, headerNote, type HeaderNote } from '../../panel-state';
import { Icon } from '../Icon';
import { clearPopupUndo, popupUndo } from '../../popup-undo';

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

/** An action's undo (a name, a fix, a note removed), else a level just set with its Undo: they say themselves in the same place. */
function panelNote(): (HeaderNote & { dismiss(): void }) | null {
  const offer = popupUndo.value;
  if (offer) {
    return {
      text: offer.message,
      undo: () => {
        clearPopupUndo();
        void offer.undo();
      },
      dismiss: clearPopupUndo,
    };
  }
  const note = headerNote.value;
  return note && { ...note, dismiss: clearHeaderNote };
}

/**
 * A message split where the word it is about ends: "comer césped: one word" is "comer césped" and ": one word". Only
 * the word is cut short when the row is narrow, never what happened to it (story MA2).
 */
export function messageParts(text: string): { word: string; rest: string } {
  const at = text.indexOf(': ');
  return at > 0 ? { word: text.slice(0, at), rest: text.slice(at) } : { word: '', rest: text };
}

/**
 * The panel's top row (story MA1): the message (else the chapter's edge) at its left, the grab handle (drawn by the panel, under the row) in
 * the middle, Undo at its right. The row lets drags through to the handle everywhere but on Undo.
 */
export function PanelTopRow({ edge }: { edge: string | null }) {
  // The last mark's Undo first: at a chapter's end the word just marked can still be put right.
  const message = panelNote();
  const note: HeaderNote | null = message ?? (edge ? { text: edge } : null);
  const parts = note ? messageParts(note.text) : null;
  return (
    <div class={note ? 'word-panel-state' : 'word-panel-state word-panel-state-empty'}>
      <span class="word-panel-top-message" title={note?.text}>
        {parts?.word && <b class="word-panel-top-word">{parts.word}</b>}
        {parts && <span class="word-panel-top-rest">{parts.rest}</span>}
      </span>
      <span class="word-panel-top-end">
        {note?.undo && (
          <button
            type="button"
            class="word-panel-undo"
            onClick={(event) => {
              // The button goes with the message: focus on it moves to the panel, not to the page.
              const panel = event.currentTarget.closest<HTMLElement>('.hl-popup');
              if (document.activeElement === event.currentTarget) panel?.focus({ preventScroll: true });
              note.undo?.();
            }}
          >
            Undo
          </button>
        )}
        {/* Every message can be closed (R18, Q6): the chapter's edge is no message and has none. */}
        {message && (
          <button
            type="button"
            class="word-panel-dismiss"
            aria-label="Dismiss"
            title="Dismiss"
            onClick={(event) => {
              const panel = event.currentTarget.closest<HTMLElement>('.hl-popup');
              if (document.activeElement === event.currentTarget) panel?.focus({ preventScroll: true });
              message.dismiss();
            }}
          >
            <Icon name="close" size={18} />
          </button>
        )}
      </span>
    </div>
  );
}

export function PanelHead({ heading, say, lang, wordClass }: { heading: ComponentChildren; say: string; lang: string; wordClass: string }) {
  return (
    <div class="hl-popup-head word-panel-head">
      <div class="hl-popup-head-main word-panel-word">{heading}</div>
      {canSpeak() && (
        <button type="button" class="word-panel-say" aria-label="Hear it" title="Hear it" onClick={() => speak(say, lang)}>
          <span aria-hidden="true">▶</span>
        </button>
      )}
      {wordClass && <span class="word-panel-class">{wordClass}</span>}
    </div>
  );
}
