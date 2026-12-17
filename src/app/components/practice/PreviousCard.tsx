/**
 * Previous in a Practice session (Ane, 10 Dec): a short ‹ button at the start of the answer band, beside the card's
 * main button, as the word panel's ‹ stands beside Next word. It takes the reader back to the card before, shown as
 * it was answered, with the pick or the button pressed marked (GivenAnswerContext); Next gives that answer again. It
 * replaces the message line's Undo after each answer: the session's dots already show how each card went.
 *
 * It is in every band of a session, greyed out on the first card, so that the main button beside it never moves from
 * one card to the next (design rule 5: a button just pressed stays under the finger).
 */
import { ACTION_KEYS } from '../../action-keys';
import { createContext, type JSX } from 'preact';
import { useContext } from 'preact/hooks';
import { Icon } from '../Icon';

/** What Previous does in this session, or null where there is no card before (the first card). */
export const PreviousCardAction = createContext<(() => void) | null>(null);

/** The word or phrase of the card Previous goes back to, as the reader sees it ("hablar"), or null. */
export const PreviousCardName = createContext<string | null>(null);

/**
 * `named`: where Previous stands alone (a session's end with nothing to go on to), a lone ‹ said nothing to a beginner
 * (walkthrough, 10 Dec): it names the card it goes back to, "‹ Back to hablar", from the same place.
 */
export function PreviousCard({ named = false }: { named?: boolean }): JSX.Element {
  const onPrevious = useContext(PreviousCardAction);
  const name = useContext(PreviousCardName);
  const label = named && name !== null && onPrevious !== null ? `Back to ${name}` : null;
  return (
    <button
      type="button"
      class={'btn-secondary practice-prev' + (label ? ' practice-prev-named' : '')}
      aria-label={label ? `${label}, the card before` : 'Previous card'}
      title={`Previous card (${ACTION_KEYS.previous})`}
      aria-keyshortcuts={`${ACTION_KEYS.previous} Backspace`}
      disabled={onPrevious === null}
      onClick={() => onPrevious?.()}
    >
      <Icon name="chevron-left" size={20} />
      {label && <span>{label}</span>}
    </button>
  );
}
