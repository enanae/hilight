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
import { Modal } from '../Modal';

/**
 * Whether practice or Sort is open as a dialog now. A dialog makes the rest of the page inert, so it draws its own strip
 * of levels, as the settings book does, and the app's own stays away (App.tsx).
 */
export const frameIsDialog = signal(false);

/** Whether practice opens in the column now. */
export const practiceInColumn = opensInColumn;

interface Props {
  title: string;
  onClose: () => void;
  children: ComponentChildren;
  /** An extra class for the column (Sort's wider column). */
  columnClass?: string;
}

export function PracticeFrame({ title, onClose, children, columnClass }: Props): JSX.Element {
  // The same choice Modal makes when it opens.
  const [column] = useState(practiceInColumn);
  useEffect(() => {
    if (column) return;
    frameIsDialog.value = true;
    return () => {
      frameIsDialog.value = false;
    };
  }, [column]);
  return (
    <Modal title={title} class={`practice-content${columnClass ? ` ${columnClass}` : ''}`} columnId="practice-column" place={columnClass ? 'sort' : 'practice'} onClose={onClose}>
      {children}
      {/* A word held in a dialog opens its strip of levels in there, where it can be pressed (rule 1). */}
      {!column && <LevelRing />}
    </Modal>
  );
}
