/**
 * Where practice opens (consistency rule B7, story CS12). On a computer with a
 * book open it takes the right-hand column, as Vocabulary does: the book stays
 * in view, nothing is darkened, and the footline's Close closes it. On a phone,
 * or without a book (no footline to close it from), it stays the dialog it was.
 * Chosen once, when practice opens, so a session never moves under the reader.
 */
import type { ComponentChildren, JSX } from 'preact';
import { useEffect, useId, useRef, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import { reader } from '../../actions';
import { LevelRing } from '../LevelRing';
import { Modal } from '../Modal';

/**
 * Whether practice or Sort is open as a dialog now. A dialog makes the rest of the page inert, so it draws its own strip
 * of levels, as the settings book does, and the app's own stays away (App.tsx).
 */
export const frameIsDialog = signal(false);

/** A computer's screen: the same line as the vocabulary panel's column (vocab-panel.css). */
const COLUMN_QUERY = '(min-width: 601px) and (min-height: 501px)';

/** Whether practice opens in the column now. */
export function practiceInColumn(): boolean {
  return reader.book.value !== null && typeof window.matchMedia === 'function' && window.matchMedia(COLUMN_QUERY).matches;
}

interface Props {
  title: string;
  onClose(): void;
  children: ComponentChildren;
  /** A class for the column on a computer, for a place that needs it wider (Sort, story SP12). */
  columnClass?: string;
}

export function PracticeFrame({ title, onClose, children, columnClass }: Props): JSX.Element {
  const [column] = useState(practiceInColumn);
  useEffect(() => {
    if (column) return;
    frameIsDialog.value = true;
    return () => {
      frameIsDialog.value = false;
    };
  }, [column]);
  if (!column) {
    return (
      <Modal title={title} class="practice-content" onClose={onClose}>
        {children}
        {/* A word held in here opens its strip of levels in the dialog, where it can be pressed (rule 1). */}
        <LevelRing />
      </Modal>
    );
  }
  return (
    <PracticeColumn title={title} columnClass={columnClass}>
      {children}
    </PracticeColumn>
  );
}

function PracticeColumn({ title, children, columnClass }: { title: string; children: ComponentChildren; columnClass?: string }): JSX.Element {
  const titleId = useId();
  const root = useRef<HTMLElement>(null);
  // Opened from the desk: the focus goes into the column, and back to the footline when it closes.
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    root.current?.querySelector<HTMLElement>('.practice')?.focus({ preventScroll: true });
    return () => {
      if (before?.isConnected) before.focus({ preventScroll: true });
    };
  }, []);
  return (
    <section
      ref={root}
      id="practice-column"
      class={`practice-column practice-content${columnClass ? ` ${columnClass}` : ''}`}
      role="region"
      aria-labelledby={titleId}
    >
      <div class="practice-column-header">
        <h2 id={titleId} class="panel-title">
          {title}
        </h2>
      </div>
      <div class="modal-body">{children}</div>
    </section>
  );
}
