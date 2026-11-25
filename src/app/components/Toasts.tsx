import { dismissToast, showError, toasts } from '../state';
import type { Toast } from '../state';

function undo(toast: Toast): void {
  dismissToast(toast);
  toast.undo?.().catch((error: unknown) => {
    console.error('[hilight] undo failed:', error);
    showError('Undo failed. Check the console for details.');
  });
}

/** The error toast, the notice and the undo toast. */
export function Toasts() {
  return (
    <>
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
          <div key={toast} class="undo-toast" role="status">
            <span>{toast.message}</span>
            <button type="button" class="undo-btn" onClick={() => undo(toast)}>
              Undo
            </button>
            <button type="button" class="toast-close" aria-label="Dismiss" onClick={() => dismissToast(toast)}>
              ✕
            </button>
          </div>
        ),
      )}
    </>
  );
}
