import type { ComponentChildren } from 'preact';
import { clearPopupUndo, popupUndo } from '../popup-undo';

/**
 * The popup's one state line (word and phrase alike): the edge of a chapter,
 * what an action just did with its Undo, which word a status belongs to, why a
 * phrase was cut short. One thing at a time, in one place above the level row (so the level row
 * and Previous / Next keep their height from word to word);
 * the text wraps and is never cut. `text` is shown when no undo is offered;
 * `first` is shown even then (it is newer: the step just taken).
 */
export function StateLine({ first, text }: { first?: ComponentChildren; text?: ComponentChildren }) {
  const offer = popupUndo.value;
  if (first) return <div class="hl-popup-state">{first}</div>;
  if (offer) {
    return (
      <div class="hl-popup-state hl-popup-state-undo">
        <span>{offer.message}</span>
        <button
          type="button"
          class="btn btn-secondary btn-small hl-popup-undo"
          onClick={() => {
            clearPopupUndo();
            void offer.undo();
          }}
        >
          Undo
        </button>
      </div>
    );
  }
  if (!text) return null;
  return <div class="hl-popup-state">{text}</div>;
}
