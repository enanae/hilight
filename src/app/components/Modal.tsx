import type { ComponentChildren } from 'preact';
import { useId, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { keepTabInside, useFocusReturn } from '../focus';
import { focusedByKeyboard } from '../input-modality';
import { Icon } from './Icon';

interface ModalProps {
  title: string;
  /** Extra class for the content box. */
  class?: string;
  /** Opened by the app (a book opening), not from a control: the close button starts without a focus ring, whatever had focus before. */
  openedByApp?: boolean;
  onClose(): void;
  children: ComponentChildren;
}

/**
 * A dialog over a dimmed backdrop. Escape, the close button and a click on
 * the backdrop close it. Opening it moves focus to its close button, Tab
 * stays inside it, and closing it returns focus to the control that opened it.
 * Unless it was opened from a control the keyboard had focused, the close
 * button shows no focus ring until a key is pressed: opened by a pointer, a
 * shortcut or a book opening, a ring there looks like a stray mark beside the
 * title.
 */
export function Modal({ title, class: extraClass, openedByApp = false, onClose, children }: ModalProps) {
  const titleId = useId();
  const dialog = useRef<HTMLDivElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);

  // Read while rendering, before focus moves into the dialog.
  const [fromKeyboard] = useState(() => !openedByApp && focusedByKeyboard(document.activeElement));
  useFocusReturn(true, dialog, closeButton);
  useLayoutEffect(() => {
    if (!fromKeyboard) closeButton.current?.setAttribute('data-quiet-focus', '');
  }, []);
  const showFocus = () => closeButton.current?.removeAttribute('data-quiet-focus');

  function onKeyDown(event: KeyboardEvent): void {
    showFocus();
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
          <button ref={closeButton} type="button" class="toolbar-btn" aria-label="Close" onClick={onClose} onBlur={showFocus}>
            <Icon name="close" />
          </button>
        </div>
        <div class="modal-body">{children}</div>
      </div>
    </div>
  );
}
