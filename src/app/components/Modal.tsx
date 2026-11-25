import type { ComponentChildren } from 'preact';
import { useId, useRef } from 'preact/hooks';
import { keepTabInside, useFocusReturn } from '../focus';

interface ModalProps {
  title: string;
  /** Extra class for the content box. */
  class?: string;
  onClose(): void;
  children: ComponentChildren;
}

/**
 * A dialog over a dimmed backdrop. Escape, the close button and a click on
 * the backdrop close it. Opening it moves focus to its close button, Tab
 * stays inside it, and closing it returns focus to the control that opened it.
 */
export function Modal({ title, class: extraClass, onClose, children }: ModalProps) {
  const titleId = useId();
  const dialog = useRef<HTMLDivElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);

  useFocusReturn(true, dialog, closeButton);

  function onKeyDown(event: KeyboardEvent): void {
    if (event.key === 'Tab' && dialog.current) keepTabInside(event, dialog.current);
    if (event.key !== 'Escape') return;
    // Handled here so that it also works while a field inside has the focus.
    event.stopPropagation();
    onClose();
  }

  return (
    <div ref={dialog} class="modal open" role="dialog" aria-modal="true" aria-labelledby={titleId} onKeyDown={onKeyDown}>
      <div class="modal-backdrop" onClick={onClose} />
      <div class={extraClass ? `modal-content ${extraClass}` : 'modal-content'}>
        <div class="modal-header">
          <h2 id={titleId}>{title}</h2>
          <button ref={closeButton} type="button" class="toolbar-btn" aria-label="Close" onClick={onClose}>
            ✕
          </button>
        </div>
        <div class="modal-body">{children}</div>
      </div>
    </div>
  );
}
