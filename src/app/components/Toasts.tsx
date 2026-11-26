import { useEffect, useRef } from 'preact/hooks';
import { actionToast, dismissToast, holdToast, releaseToast, showError, toasts } from '../state';
import type { ActionToast, Toast } from '../state';
import { Icon } from './Icon';

function undo(toast: Toast): void {
  dismissToast(toast);
  toast.undo?.().catch((error: unknown) => {
    console.error('[hilight] undo failed:', error);
    showError('Could not undo that action. Please try again.');
  });
}

/** Undo toasts with a pointer over them. */
const hovered = new WeakSet<Toast>();

/** Handlers that stop a toast's timer while the pointer is over it or focus is inside it, and start it again after both have left. */
function holdWhileUsed(toast: Toast) {
  return {
    onPointerEnter: () => {
      hovered.add(toast);
      holdToast(toast);
    },
    onPointerLeave: (event: PointerEvent) => {
      hovered.delete(toast);
      if (!(event.currentTarget as Element).contains(document.activeElement)) releaseToast(toast);
    },
    onFocusIn: () => holdToast(toast),
    onFocusOut: (event: FocusEvent) => {
      if (!hovered.has(toast) && !(event.currentTarget as Element).contains(event.relatedTarget as Node | null)) releaseToast(toast);
    },
  };
}

function act(toast: ActionToast): void {
  actionToast.value = null;
  toast.run();
}

/** The error toast, the notice, the undo toast and a message with a button (see actionToast), in one stack above the bottom bar. */
export function Toasts() {
  const area = useRef<HTMLDivElement>(null);
  const action = actionToast.value;

  // The bottom bar grows with the review buttons and appears with a book; the stack keeps above it.
  // The bar is rendered before the stack (see App) and stays mounted.
  useEffect(() => {
    const bar = document.getElementById('bottom-bar');
    if (!bar || typeof ResizeObserver === 'undefined') return;
    const lift = () => area.current?.style.setProperty('--bar-height', `${bar.offsetHeight}px`);
    const observer = new ResizeObserver(lift);
    observer.observe(bar);
    lift();
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={area} class="toast-area">
      {toasts.value.map((toast) =>
        toast.kind === 'error' ? (
          <div key={toast} class="error-toast" role="alert">
            <Icon name="alert" class="toast-icon" />
            <span class="toast-message">{toast.message}</span>
          </div>
        ) : toast.kind === 'notice' ? (
          <div key={toast} class="notice-toast" role="status">
            <span class="toast-message">{toast.message}</span>
          </div>
        ) : (
          // The message alone is announced, without the names of the buttons beside it.
          <div key={toast} class="undo-toast" {...holdWhileUsed(toast)}>
            <span class="toast-message" role="status" title={toast.message}>
              {toast.message}
            </span>
            <button type="button" class="undo-btn" onClick={() => undo(toast)}>
              Undo
            </button>
            <button type="button" class="toast-close" aria-label="Dismiss" onClick={() => dismissToast(toast)}>
              <Icon name="close" />
            </button>
          </div>
        ),
      )}
      {action && (
        // Styled as the undo toast: a message, a button and a close button.
        <div class="undo-toast action-toast">
          <span class="toast-message" role="status" title={action.message}>
            {action.message}
          </span>
          <button type="button" class="undo-btn" onClick={() => act(action)}>
            {action.label}
          </button>
          <button type="button" class="toast-close" aria-label="Dismiss" onClick={() => (actionToast.value = null)}>
            <Icon name="close" />
          </button>
        </div>
      )}
    </div>
  );
}
