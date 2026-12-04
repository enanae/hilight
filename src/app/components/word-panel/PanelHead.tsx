/**
 * The top of the word panel (stories R5, Q6 and Q11): the headword with its
 * reading, ▶ to hear it, and at the right end the word class ("verb · rozar").
 * For a few seconds after a level change the right end says the new level with
 * Undo; at a chapter's edge it says so ("End of chapter II"). The header keeps
 * its height whatever it says.
 */
import type { ComponentChildren } from 'preact';
import { headerNote, type HeaderNote } from '../../panel-state';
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
function panelNote(): HeaderNote | null {
  const offer = popupUndo.value;
  return offer
    ? {
        text: offer.message,
        undo: () => {
          clearPopupUndo();
          void offer.undo();
        },
      }
    : headerNote.value;
}

/**
 * The low sheet's state line (story LP5), between its one line and the levels: what the header's right end says in the
 * full panel (the level just set with Undo, the chapter's edge), there only while it says something.
 */
export function LowState({ edge }: { edge: string | null }) {
  const note = panelNote();
  if (!edge && !note) return null;
  return (
    <div class="word-panel-low-state">
      <HeadEnd note={note} edge={edge} wordClass="" />
    </div>
  );
}

export function PanelHead({ heading, say, lang, wordClass, edge }: { heading: ComponentChildren; say: string; lang: string; wordClass: string; edge: string | null }) {
  const note = panelNote();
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
function HeadEnd({ note, edge, wordClass }: { note: HeaderNote | null; edge: string | null; wordClass: string }) {
  if (edge) return <span class="word-panel-state">{edge}</span>;
  if (note) {
    return (
      <span class="word-panel-state">
        <span class="word-panel-state-text" title={note.text}>
          {note.text}
        </span>
        {note.undo && (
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
      </span>
    );
  }
  return wordClass ? <span class="word-panel-class">{wordClass}</span> : null;
}
