/**
 * Where Practice and Sort open: the one frame of round E (Modal.tsx). On a computer with a book open, the column
 * beside the book (Frame A), closed by the footline's Close; on a phone, or without a book, a page that ends in its
 * own Close row. Chosen once, when the place opens, so a session never moves under the reader.
 */
import type { ComponentChildren, JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import { opensInColumn } from '../frame/frame-place';
import { LevelRing } from '../LevelRing';
import type { FrameBack } from '../frame/FrameParts';
import { Modal } from '../Modal';

/**
 * Whether practice or Sort is open as a dialog now. A dialog makes the rest of the page inert, so it draws its own strip
 * of levels, as the settings book does, and the app's own stays away (App.tsx).
 */
export const frameIsDialog = signal(false);

interface Props {
  title: string;
  onClose: () => void;
  children: ComponentChildren;
  /** An extra class for the column (Sort's wider column). */
  columnClass?: string;
  /**
   * On a phone, a low sheet over the page sized to what it holds, with room for the place's Undo in the title row and
   * a small action before Close (Sort, GR2 and GR3); else a page from under the book's name.
   */
  low?: boolean;
  /**
   * In a session: back to Practice's start, to go on practising (Ane, 10 Dec). On a phone "‹ Practice" stands before
   * Close; Escape and the phone's back take the same step.
   */
  back?: FrameBack | null;
  /** Whether what it opens on is known, and whether it comes in and goes out (Modal.tsx). */
  ready?: boolean;
  moves?: boolean;
  /** A round is under way or has just ended: on a computer it is one card in the middle of the window (RoundInMiddle.tsx). */
  round?: boolean;
}

export function PracticeFrame({ title, onClose, children, columnClass, low = false, back = null, ready = true, moves = true, round = false }: Props): JSX.Element {
  // The same choice Modal makes when it opens.
  const [column] = useState(opensInColumn);
  useEffect(() => {
    if (column) return;
    frameIsDialog.value = true;
    return () => {
      frameIsDialog.value = false;
    };
  }, [column]);
  return (
    <Modal
      title={title}
      class={['practice-content', columnClass, low && !column && 'frame-low', round && 'practice-round'].filter(Boolean).join(' ')}
      columnId="practice-column"
      place={columnClass ? 'sort' : 'practice'}
      slots={low && !column}
      back={back}
      ready={ready}
      moves={moves}
      // Practice is a whole place, closed with its own buttons (Ane, 10 Dec); Sort's low sheet keeps its handle.
      swipeCloses={low}
      onClose={onClose}
    >
      {children}
      {/* A word held in a dialog opens its strip of levels in there, where it can be pressed (rule 1). */}
      {!column && <LevelRing />}
    </Modal>
  );
}
