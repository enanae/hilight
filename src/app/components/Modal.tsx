import type { ComponentChildren } from 'preact';
import { useEffect, useId, useRef } from 'preact/hooks';

interface ModalProps {
  title: string;
  /** Extra class for the content box. */
  class?: string;
  onClose(): void;
  children: ComponentChildren;
}

/** A dialog over a dimmed backdrop. Escape, the close button and a click on the backdrop close it. */
export function Modal({ title, class: extraClass, onClose, children }: ModalProps) {
  const titleId = useId();
  const closeButton = useRef<HTMLButtonElement>(null);

  useEffect(() => closeButton.current?.focus(), []);

  function onKeyDown(event: KeyboardEvent): void {
    if (event.key !== 'Escape') return;
    // Handled here so that it also works while a field inside has the focus.
    event.stopPropagation();
    onClose();
  }

  return (
    <div class="modal open" role="dialog" aria-modal="true" aria-labelledby={titleId} onKeyDown={onKeyDown}>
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
