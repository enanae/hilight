/**
 * The top of the word panel (stories R5, Q6 and Q11): the headword with its
 * reading, ▶ to hear it, and at the right end the word class ("verb · rozar").
 * Above it, the panel's top row (round A, story MA1): what was just done with
 * Undo, or the chapter's edge ("End of chapter II"), beside the grab handle.
 * The row is 40 px tall whatever it says, so the panel never changes height.
 */
import { ACTION_KEYS } from '../../action-keys';
import type { ComponentChildren } from 'preact';
import { clearHeaderNote, headerNote, showHeaderNote, type HeaderNote } from '../../panel-state';
import { Icon } from '../Icon';
import { MessageLine } from '../MessageLine';
import { clearPopupUndo, popupUndo } from '../../popup-undo';
import { answerAboveSheet, errorAboveSheet, offerAboveSheet, sheetOverSlip } from '../../offers';
import { unsavedWarning } from '../../state';
import { ToastLine, UnsavedLine } from '../Toasts';
import { undoneMessage } from '../../message-words';
import { asSheet } from '../popup-place';
import { canListen, listen, voiceWorking } from '../../listen';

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
      undone: undoneMessage(offer.message),
      dismiss: clearPopupUndo,
    };
  }
  const note = headerNote.value;
  return note && { ...note, dismiss: clearHeaderNote };
}

/** Whether the message line above the panel is showing (read in a render, it re-renders when that changes). */
export const panelMessageShown = (): boolean => (unsavedWarning.value !== null && sheetOverSlip.value) || errorAboveSheet() !== null || popupUndo.value !== null || headerNote.value !== null || offerAboveSheet() !== null || answerAboveSheet() !== null;

/**
 * The panel's top row: the chapter's edge ("End of chapter II") beside the grab handle, else nothing. It keeps its
 * height whatever it says, so the panel never changes height. Messages are not drawn here: they sit in the message
 * line just above the panel (PanelMessage, shared parts SP1).
 */
export function PanelTopRow({ edge }: { edge: string | null }) {
  return (
    <div class={edge ? 'word-panel-state' : 'word-panel-state word-panel-state-empty'}>
      <span class="word-panel-top-message" title={edge ?? undefined}>
        {edge && <span class="word-panel-top-rest">{edge}</span>}
      </span>
    </div>
  );
}

/** Focus on a button that goes with the message moves to the panel, not to the page. */
function keepFocusInPanel(event: MouseEvent): void {
  const button = event.currentTarget as HTMLElement;
  if (document.activeElement === button) button.closest<HTMLElement>('.hl-popup')?.focus({ preventScroll: true });
}

/**
 * What was just done in the panel ("hermana: Learning", an action's undo), in the message line just above the
 * panel's top edge (style guide part 9): the panel's own rows never move for it.
 */
export function PanelMessage() {
  // Changes that could not be saved come before what was just done: "peces: Known" would say it was (R22 mats-1).
  // On a phone the sheet lies over the page's line, which says it elsewhere.
  if (unsavedWarning.value && sheetOverSlip.value) return <UnsavedLine class="panel-message-line" />;
  // A failure too comes before what was just done, as on the page.
  const error = errorAboveSheet();
  if (error) return <ToastLine key={error} toast={error} class="panel-message-line" />;
  const message = panelNote();
  const answer = answerAboveSheet();
  if (!message && answer) return <ToastLine key={answer} toast={answer} class="panel-message-line" />;
  if (!message) return <OfferMessage />;
  const { undo } = message;
  return (
    <MessageLine
      kind="word"
      class="panel-message-line"
      text={message.text}
      undoHolds={asSheet()}
      {...(undo && {
        undo: (event: MouseEvent) => {
          keepFocusInPanel(event);
          undo();
          // The line stays and says what was taken back, until the next step (motion round 9, 2B).
          showHeaderNote({ text: message.undone ?? undoneMessage(message.text) });
        },
      })}
      onClose={(event) => {
        if (event) keepFocusInPanel(event);
        message.dismiss();
      }}
    />
  );
}

/**
 * A message with a button ("Reload to update") while the sheet lies over the page's slip on a phone: in the same line
 * above the sheet, where the panel's own messages show, rather than hidden under the sheet. The panel's own message
 * comes first; this one waits for it.
 */
function OfferMessage() {
  const offer = offerAboveSheet();
  if (!offer) return null;
  return (
    <MessageLine
      kind="notice"
      class="panel-message-line action-toast"
      text={offer.message}
      detail={offer.detail}
      action={{ label: offer.label, run: () => offer.act() }}
      onClose={() => offer.dismiss()}
    />
  );
}

/** The Fix step's head: the word, Listen and its word class. It names no level: the level row shows it (Ane, 10 Dec). */
export function PanelHead({ heading, say, lang, wordClass }: { heading: ComponentChildren; say: string; lang: string; wordClass: string }) {
  return (
    <div class="hl-popup-head word-panel-head">
      <div class="hl-popup-head-main word-panel-word">{heading}</div>
      {canListen(lang) && (
        <button type="button" class="word-panel-say" aria-label="Listen" title={`Listen (${ACTION_KEYS.listen})`} aria-keyshortcuts={ACTION_KEYS.listen} aria-busy={voiceWorking.value?.lang === lang} onClick={() => void listen(say, lang)}>
          <Icon name="listen" size={16} />
        </button>
      )}
      {wordClass && <span class="word-panel-class">{wordClass}</span>}
    </div>
  );
}
