import { useEffect, useRef } from 'preact/hooks';
import { dismissToast, showError, toasts } from '../state';
import type { Toast } from '../state';

function undo(toast: Toast): void {
  dismissToast(toast);
  toast.undo?.().catch((error: unknown) => {
    console.error('[hilight] undo failed:', error);
    showError('Undo failed. Check the console for details.');
  });
}

/** The error toast, the notice and the undo toast, in one stack above the bottom bar. */
export function Toasts() {
  const area = useRef<HTMLDivElement>(null);
  const shown = toasts.value.length;

  // The bottom bar grows with the review buttons and appears with a book; the stack keeps above it.
  useEffect(() => {
    const bar = document.getElementById('bottom-bar');
    if (!bar || typeof ResizeObserver === 'undefined') return;
    const lift = () => area.current?.style.setProperty('--bar-height', `${bar.offsetHeight}px`);
    const observer = new ResizeObserver(lift);
    observer.observe(bar);
    lift();
    return () => observer.disconnect();
  }, [shown]);

  return (
    <div ref={area} class="toast-area">
      {toasts.value.map((toast) =>
        toast.kind === 'error' ? (
          <div key={toast} class="error-toast" role="alert">
            {toast.message}
          </div>
        ) : toast.kind === 'notice' ? (
          <div key={toast} class="notice-toast" role="status">
            {toast.message}
          </div>
        ) : (
          // The message alone is announced, without the names of the buttons beside it.
          <div key={toast} class="undo-toast">
            <span class="toast-message" role="status" title={toast.message}>
              {toast.message}
            </span>
            <button type="button" class="undo-btn" onClick={() => undo(toast)}>
              Undo
            </button>
            <button type="button" class="toast-close" aria-label="Dismiss" onClick={() => dismissToast(toast)}>
              ✕
            </button>
          </div>
        ),
      )}
    </div>
  );
}
