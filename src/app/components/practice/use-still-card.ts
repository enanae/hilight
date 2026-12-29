/**
 * Where the parts of a Practice card stand (Ane, 29 Dec 2026, number 20): at the foot of the card, just over the
 * answers, and the word or definition asked about never moves while the reader answers. The answer has its room from
 * the start, laid out unseen (StepCard's AnswerRoom), so only what is under the word can change.
 *
 * A sentence too long for the room it gets is shown in whole lines, the line with the word first, and scrolls.
 */
import type { RefObject } from 'preact';
import { useLayoutEffect } from 'preact/hooks';

/** A box a few px shorter than its text still shows all of its letters. */
const SLACK_PX = 3;

/** The card's sentence, or the line that says why it has none. Both can come after the card is drawn. */
const sentenceOf = (card: HTMLElement): HTMLElement | null => card.querySelector(':scope > :is(.practice-sentence, .practice-no-sentence)');

/** Shows whole lines of a sentence that has less room than it needs, from the one with the word. */
function showWholeLines(sentence: HTMLElement): void {
  const cut = sentence.scrollHeight > sentence.clientHeight + SLACK_PX;
  sentence.classList.toggle('practice-sentence-cut', cut);
  if (!cut) return;
  const line = parseFloat(getComputedStyle(sentence).lineHeight);
  sentence.style.height = `${Math.max(1, Math.floor(sentence.clientHeight / line)) * line}px`;
  const word = sentence.querySelector('.practice-mark, .practice-blank');
  if (word) sentence.scrollTop = Math.floor((word.getBoundingClientRect().top - sentence.getBoundingClientRect().top) / line) * line;
}

/** Lays the card out from its foot, then holds it by its top, so that what comes later only takes room below. */
function placeAtFoot(card: HTMLElement): void {
  card.classList.remove('practice-card-held');
  card.style.removeProperty('--held-top');
  const sentence = sentenceOf(card);
  sentence?.style.removeProperty('height');
  if (sentence?.matches('.practice-sentence')) showWholeLines(sentence);
  const first = [...card.children].find((part) => getComputedStyle(part).position !== 'absolute');
  if (!first) return;
  card.style.setProperty('--held-top', `${Math.max(0, Math.floor(first.getBoundingClientRect().top - card.getBoundingClientRect().top))}px`);
  card.classList.add('practice-card-held');
}

/** Places the card's parts as it is drawn, again when its sentence comes or the window changes, and never once it is answered. */
export function useStillCard(cardRef: RefObject<HTMLElement | null>): void {
  useLayoutEffect(() => {
    const card = cardRef.current;
    if (!card) return;
    let placedWith = sentenceOf(card);
    const place = () => placeAtFoot(card);
    const changed = new MutationObserver(() => {
      const sentence = sentenceOf(card);
      if (sentence === placedWith || card.querySelector('.practice-answer')) return;
      placedWith = sentence;
      place();
    });
    place();
    changed.observe(card, { childList: true, subtree: true });
    window.addEventListener('resize', place);
    return () => {
      changed.disconnect();
      window.removeEventListener('resize', place);
    };
  }, []);
}
