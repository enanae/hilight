/**
 * On a computer a round of Practice is one card in the middle of the window, over the book, and its first screen stands
 * in the column beside the book (practice-round.css; Ane, 29 Dec 2026). What that asks for besides its place: the card
 * slides from the one to the other, so that the reader sees where it went (style guide 2.13; simulated readers took the
 * jump for something new, 2 Jan 2027), and Close stands beside it.
 */
import type { JSX } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import { canAnimate, motionEase, motionMs } from '../../../motion';
import { opensInColumn } from '../frame/frame-place';

/**
 * Whether Close stands beside the card of a round now, over a book on a computer. The footline's Close then gives way to
 * it (Footline.tsx). Without a book open, Close is in the card's own last row.
 */
export const closeBesideRound = signal(false);

/**
 * Slides Practice's card, just put in its new place, there from the other one, straight across from the side its column
 * is on. Not one that is still coming in, as when a round is started from Vocabulary; and on a phone the two places are one.
 */
function slideFromOtherPlace(): void {
  const card = document.querySelector<HTMLElement>('.practice-content[open]:not(.leaving)');
  if (!card || !canAnimate(card) || card.getAnimations().length > 0) return;
  const side = document.documentElement.dataset.bookDir === 'rtl' ? 'left' : 'right';
  const now = card.getBoundingClientRect()[side];
  card.classList.toggle('practice-round');
  const before = card.getBoundingClientRect()[side];
  card.classList.toggle('practice-round');
  card.animate([{ translate: `${before - now}px 0` }, { translate: '0 0' }], { duration: motionMs('--dur-panel'), easing: motionEase('--ease-arrive') });
}

/** In Practice's frame, all the time it is open. `round`: a round is under way or has just ended. */
export function RoundInMiddle({ round, onClose }: { round: boolean; onClose(): void }): JSX.Element | null {
  const placed = useRef(round);
  useLayoutEffect(() => {
    if (placed.current !== round) slideFromOtherPlace();
    placed.current = round;
  }, [round]);
  // The same choice PracticeFrame makes when it opens.
  const [column] = useState(opensInColumn);
  const beside = column && round;
  useLayoutEffect(() => {
    closeBesideRound.value = beside;
    return () => {
      closeBesideRound.value = false;
    };
  }, [beside]);
  return beside ? (
    <button type="button" class="btn btn-secondary practice-close-beside" onClick={onClose}>
      Close
    </button>
  ) : null;
}
