import type { ComponentChildren, Ref } from 'preact';
import { useId, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { focusReturn } from '../focus';
import { focusedByKeyboard } from '../input-modality';
import { useSwipeDownToClose } from '../swipe-close';
import { Icon } from './Icon';
import { Toasts } from './Toasts';

interface ModalProps {
  title: string;
  /** Extra class for the dialog box. */
  class?: string;
  /** Opened by the app (a book opening), not from a control: the close button starts without a focus ring, whatever had focus before. */
  openedByApp?: boolean;
  onClose(): void;
  children: ComponentChildren;
  /** The title names the dialog but is not shown in its bar (the body shows it, as the settings book's contents page). */
  titleHidden?: boolean;
  /** Below the body, outside its scrolling: the settings book's tabs. */
  footer?: ComponentChildren;
  /** The scrolling body, for a dialog that turns its content like pages. */
  bodyRef?: Ref<HTMLDivElement>;
  /** Close is a paper button at the bottom, within a thumb's reach, not the × in the title bar (pattern A6, a page). */
  closeBelow?: boolean;
}

/**
 * A modal <dialog> over a dimmed backdrop. The browser keeps Tab inside it,
 * makes the page behind it inert and turns Escape into a `cancel` event.
 * Escape, the close button and a click on the backdrop close it; the app's
 * state decides whether it is shown, so closing is asking `onClose`. Opening
 * it moves focus to its close button, and closing it returns focus to the
 * control that opened it. Unless it was opened from a control the keyboard
 * had focused, the close button shows no focus ring until a key is pressed:
 * opened by a pointer, a shortcut or a book opening, a ring there looks like
 * a stray mark beside the title. The page behind is inert, so the dialog
 * carries its own copy of the toasts (an Undo after removing a word
 * correction, say); the page's copy is hidden meanwhile (style.css). A
 * finger's swipe down from the top of its content closes it (swipe-close.ts).
 */
export function Modal({ title, class: extraClass, openedByApp = false, onClose, children, titleHidden = false, footer, bodyRef, closeBelow = false }: ModalProps) {
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  // On a touch screen the close button is out of a thumb's reach: a swipe down closes too (fix story S14).
  useSwipeDownToClose(dialog, onClose);
  /** Whether the pointer went down on the backdrop: a press inside that ends outside (selecting text) does not close. */
  const downOnBackdrop = useRef(false);

  // Read while rendering, before focus moves into the dialog.
  const [fromKeyboard] = useState(() => !openedByApp && focusedByKeyboard(document.activeElement));
  useLayoutEffect(() => {
    const box = dialog.current!;
    const giveBack = focusReturn(box);
    if (!fromKeyboard) closeButton.current?.setAttribute('data-quiet-focus', '');
    box.showModal();
    closeButton.current?.focus({ preventScroll: true });
    return () => {
      box.close();
      giveBack();
    };
  }, []);
  const showFocus = () => closeButton.current?.removeAttribute('data-quiet-focus');

  /** The backdrop is the dialog element itself, outside its box. */
  function onBackdrop(event: MouseEvent): boolean {
    const box = dialog.current;
    if (event.target !== box || !box) return false;
    const r = box.getBoundingClientRect();
    return event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom;
  }

  return (
    <dialog
      ref={dialog}
      class={extraClass ? `modal ${extraClass}` : 'modal'}
      aria-labelledby={titleId}
      onKeyDown={showFocus}
      onCancel={(event) => {
        // A file chooser closed without a file fires its own cancel, which bubbles up to here: that is not the
        // dialog being dismissed, so Settings stays open on Open a backup (story M6).
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        onClose();
      }}
      onPointerDown={(event) => (downOnBackdrop.current = onBackdrop(event))}
      onClick={(event) => {
        if (downOnBackdrop.current && onBackdrop(event)) onClose();
      }}
    >
      <div class="modal-header">
        <h2 id={titleId} class={titleHidden ? 'visually-hidden' : undefined}>
          {title}
        </h2>
        {!closeBelow && (
          <button ref={closeButton} type="button" class="toolbar-btn" aria-label="Close" onClick={onClose} onBlur={showFocus}>
            <Icon name="close" />
          </button>
        )}
      </div>
      <div class="modal-body" ref={bodyRef}>
        {children}
      </div>
      {footer}
      {closeBelow && (
        <div class="modal-closebar">
          <button ref={closeButton} type="button" class="btn btn-secondary" aria-label="Close" onClick={onClose} onBlur={showFocus}>
            Close
          </button>
        </div>
      )}
      <Toasts place="dialog" />
    </dialog>
  );
}
