import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import { reader } from '../book-reader';
import { lastInput, pressWord } from '../input-modality';
import { definition, modal, undoUpdateChange, whatChangedOnScreen, updateChanges, updateChangesReady, updateChangesSeen, type UpdateChange } from '../state';
import { knownHiddenSeen, knownHiddenToTell, whatChangedDue, whatChangedSeen } from '../what-changed';
import { phrase } from '../phrase-selection';
import { useUnasked } from '../unasked';
import { FrameLastRow } from './frame/FrameParts';
import { MenuDots } from './bottom-bar-parts';
import { Icon } from './Icon';

/** The three changes, each with a small picture of where the thing is now (round 6 mockup 1G). */
const CHANGES = [
  { picture: <>II · <MenuDots /></>, text: 'Vocabulary, Practice and Settings are behind the ⋯ button in the bottom bar.' },
  { picture: <>Name <Icon name="chevron-down" size="1em" class="text-arrow" /></>, text: () => `${pressWord()} the name of the book at the top to switch books.` },
  { picture: <><Icon name="chevron-left" size="1em" class="text-arrow" /> Close <Icon name="chevron-right" size="1em" class="text-arrow" /></>, text: 'Word-by-word mode is gone. Every word you open now has Next and Previous arrows.' },
] as const;

/** The line for a reader who saw "64% known" in the bottom bar before story PG1. */
const KNOWN_HIDDEN = { picture: <><b>2 pages left</b> · <MenuDots /></>, text: 'The bottom bar no longer shows how much you know while you read. You can bring it back in Settings, under Reading, then Page and text.' } as const;

/** Every line the card showed is told: none of them shows again. */
function seen(): void {
  if (whatChangedDue.peek()) whatChangedSeen();
  if (knownHiddenToTell.peek()) knownHiddenSeen();
  updateChangesSeen();
}

/**
 * Whether the card shows now: over an open book, when nothing else is open over the page, once for the old reading
 * screen, and with what an update changed in the reader's words (state.ts, updateChanges), once that work is done, so
 * that its rows come together rather than one after another.
 */
export function whatChangedShown(): boolean {
  return (whatChangedDue.value || knownHiddenToTell.value || updateChanges.value.length > 0) && updateChangesReady.value && reader.book.value !== null && modal.value === null && definition.value === null && phrase.value === null;
}

/** A change an update made to the reader's words: what it did, then Undo or its own button, until the card closes. */
function ChangeRow({ change }: { change: UpdateChange }) {
  return (
    <p class="what-changed-row what-changed-change" role="status">
      <span class="what-changed-change-text">{change.message}</span>
      {change.undo && !change.undone && (
        <button type="button" class="btn btn-secondary btn-small" onClick={() => undoUpdateChange(change)}>
          Undo
        </button>
      )}
      {change.action && !change.undone && (
        <button type="button" class="btn btn-secondary btn-small" onClick={() => change.action!.run()}>
          {change.action.label}
        </button>
      )}
    </p>
  );
}

/**
 * The card for a reader who knew the old reading screen (what-changed.ts, story Q12): it lies over the bottom of
 * the page, footline and all, with the three changes and one button back to the book. Escape closes it too.
 */
export function WhatChanged() {
  // It comes up on its own: only with the reader's hands at rest, and a press meant for the menu never closes it (unasked.ts).
  const { shown, guard } = useUnasked(whatChangedShown());
  const back = useRef<HTMLButtonElement>(null);
  // Told before the frame is painted, so that a message with a button in the line makes way in that same frame: the two
  // came up together for a moment when the hands came to rest (return-after-updates e2e).
  useLayoutEffect(() => {
    whatChangedOnScreen.value = shown;
    return () => {
      whatChangedOnScreen.value = false;
    };
  }, [shown]);
  useEffect(() => {
    if (!shown) return;
    if (lastInput() === 'keyboard') back.current?.focus({ preventScroll: true });
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopImmediatePropagation();
      guard(seen)();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [shown]);
  if (!shown) return null;
  const due = whatChangedDue.value;
  const knownHidden = knownHiddenToTell.value;
  const close = guard(seen);
  return (
    <section class="what-changed frame-sheet" role="dialog" aria-modal="false" aria-labelledby="what-changed-title">
      <div class="frame-head">
        <h2 id="what-changed-title" class="frame-title">
          What’s new
        </h2>
      </div>
      <div class="frame-body what-changed-rows">
        {updateChanges.value.map((change) => (
          <ChangeRow key={change.key} change={change} />
        ))}
        {due && CHANGES.map((change, i) => (
          <div key={i} class="what-changed-row">
            <span class="what-changed-picture" aria-hidden="true">
              {change.picture}
            </span>
            <span>{typeof change.text === 'function' ? change.text() : change.text}</span>
          </div>
        ))}
        {knownHidden && (
          <div class="what-changed-row">
            <span class="what-changed-picture" aria-hidden="true">
              {KNOWN_HIDDEN.picture}
            </span>
            <span>{KNOWN_HIDDEN.text}</span>
          </div>
        )}
      </div>
      <FrameLastRow closeRef={back} onClose={close} />
    </section>
  );
}
