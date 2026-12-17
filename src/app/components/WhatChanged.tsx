import { useEffect, useRef } from 'preact/hooks';
import { reader } from '../actions';
import { lastInput, pressWord } from '../input-modality';
import { definition, messageAt, modal, placedMessage } from '../state';
import { PlacedMessage } from './PlacedMessage';
import { knownHiddenSeen, knownHiddenToTell, whatChangedDue, whatChangedSeen } from '../what-changed';
import { phrase } from '../../phrases/selection';

/** The three changes, each with a small picture of where the thing is now (round 6 mockup 1G). */
const CHANGES = [
  { picture: 'II · ⋯', text: 'Vocabulary, Practice and Settings are behind the ⋯ button in the bottom bar.' },
  { picture: 'Name ▾', text: () => `${pressWord()} the name of the book at the top to switch books.` },
  { picture: '‹ Close ›', text: 'Word-by-word mode is gone. Every word you open now has Next and Previous arrows.' },
] as const;

/** The line for a reader who saw "64% known" in the bottom bar before story PG1. */
const KNOWN_HIDDEN = { picture: '2 pages left · ⋯', text: 'The bottom bar no longer shows how much you know while you read. You can bring it back in Settings, under Reading, then Text.' } as const;

/** Every line the card showed is told: none of them shows again. */
function seen(): void {
  if (whatChangedDue.peek()) whatChangedSeen();
  if (knownHiddenToTell.peek()) knownHiddenSeen();
}

/**
 * Whether the card shows now: once, over an open book, when nothing else is open over the page; and while it says that
 * levels were given back after an update (MA4).
 */
export function whatChangedShown(): boolean {
  return (whatChangedDue.value || knownHiddenToTell.value || messageAt('what-changed') !== null) && reader.book.value !== null && modal.value === null && definition.value === null && phrase.value === null;
}

/**
 * The card for a reader who knew the old reading screen (what-changed.ts, story Q12): it lies over the bottom of
 * the page, footline and all, with the three changes and one button back to the book. Escape closes it too.
 */
export function WhatChanged() {
  const shown = whatChangedShown();
  const back = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!shown) return;
    if (lastInput() === 'keyboard') back.current?.focus({ preventScroll: true });
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopImmediatePropagation();
      seen();
      placedMessage.value = null;
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [shown]);
  if (!shown) return null;
  const due = whatChangedDue.value;
  const knownHidden = knownHiddenToTell.value;
  const close = () => {
    seen();
    placedMessage.value = null;
  };
  return (
    <section class="what-changed" role="dialog" aria-modal="false" aria-labelledby="what-changed-title">
      <h2 id="what-changed-title" class="what-changed-title">
        What’s new
      </h2>
      <PlacedMessage place="what-changed" class="what-changed-row" />
      {due && CHANGES.map((change) => (
        <div key={change.picture} class="what-changed-row">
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
      <button ref={back} type="button" class="what-changed-back" onClick={close}>
        Back to the book
      </button>
    </section>
  );
}
