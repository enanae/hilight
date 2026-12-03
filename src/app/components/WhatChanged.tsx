import { useEffect, useRef } from 'preact/hooks';
import { reader } from '../actions';
import { lastInput } from '../input-modality';
import { definition, modal } from '../state';
import { whatChangedDue, whatChangedSeen } from '../what-changed';
import { phrase } from '../../phrases/selection';

/** The three changes, each with a small picture of where the thing is now (round 6 mockup 1G). */
const CHANGES = [
  { picture: 'II · ⋯', text: 'Vocabulary, Practice and Settings are behind ⋯ in the line at the bottom.' },
  { picture: 'Name ▾', text: 'Tap the book’s name at the top to switch book.' },
  { picture: '‹ Close ›', text: 'Word by word is gone as a mode: any word you open has the arrows.' },
] as const;

/** Whether the card shows now: once, over an open book, when nothing else is open over the page. */
export function whatChangedShown(): boolean {
  return whatChangedDue.value && reader.book.value !== null && modal.value === null && definition.value === null && phrase.value === null;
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
      whatChangedSeen();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [shown]);
  if (!shown) return null;
  return (
    <section class="what-changed" role="dialog" aria-modal="false" aria-labelledby="what-changed-title">
      <h2 id="what-changed-title" class="what-changed-title">
        The reading screen is quieter now
      </h2>
      {CHANGES.map((change) => (
        <div key={change.picture} class="what-changed-row">
          <span class="what-changed-picture" aria-hidden="true">
            {change.picture}
          </span>
          <span>{change.text}</span>
        </div>
      ))}
      <button ref={back} type="button" class="what-changed-back" onClick={whatChangedSeen}>
        Back to the book
      </button>
    </section>
  );
}
