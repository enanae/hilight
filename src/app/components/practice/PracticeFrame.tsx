/**
 * Where Practice and Sort open: the one frame of round E (Modal.tsx). On a computer with a book open, the column
 * beside the book (Frame A), closed by the footline's Close; on a phone, or without a book, a page that ends in its
 * own Close row. Chosen once, when the place opens, so a session never moves under the reader.
 */
import type { ComponentChildren, JSX } from 'preact';
import { opensInColumn } from '../frame/frame-place';
import { Modal } from '../Modal';

/** Whether practice opens in the column now. */
export const practiceInColumn = opensInColumn;

interface Props {
  title: string;
  onClose(): void;
  children: ComponentChildren;
  /** A class for the frame, for a place that needs a wider column (Sort, story SP12). */
  columnClass?: string;
}

export function PracticeFrame({ title, onClose, children, columnClass }: Props): JSX.Element {
  return (
    <Modal title={title} class={`practice-content${columnClass ? ` ${columnClass}` : ''}`} columnId="practice-column" place={columnClass ? 'sort' : 'practice'} onClose={onClose}>
      {children}
    </Modal>
  );
}
