import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import { actionToast, dismissToast, holdToast, releaseToast, showError, toasts } from '../state';
import type { ActionToast, Toast } from '../state';
import { Icon } from './Icon';
import { LiveRegion } from './LiveRegion';
import { pageSaid, say } from '../announce';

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

/** What a dialog or panel pins at its bottom edge: the toasts keep above these (Practice's Start and answers, the vocabulary panel's summary and button). */
const PINNED_FOOTERS = '.modal[open] .practice-actions, .vocab-panel.open .vocab-actions';
/** The space kept between a toast and the footer it sits above. */
const FOOTER_GAP = 12;

/**
 * How far from the bottom of the window the stack must sit to clear a pinned footer under it: the distance from
 * the footer's top edge to the window's bottom plus a gap, or 0 where the stack would not touch a footer.
 * `bottom` is where the stack would sit without it (above the count bar).
 */
export function footerLift(area: HTMLElement, bottom: number): number {
  const toasts = [...area.children].map((child) => child.getBoundingClientRect()).filter((r) => r.width > 0);
  if (toasts.length === 0) return 0;
  const height = area.offsetHeight;
  const left = Math.min(...toasts.map((r) => r.left));
  const right = Math.max(...toasts.map((r) => r.right));
  const top = window.innerHeight - bottom - height;
  let lift = 0;
  for (const footer of document.querySelectorAll(PINNED_FOOTERS)) {
    const r = footer.getBoundingClientRect();
    const across = r.left < right && r.right > left;
    const down = r.bottom > top && r.top < window.innerHeight - bottom;
    if (r.height > 0 && across && down) lift = Math.max(lift, window.innerHeight - r.top + FOOTER_GAP);
  }
  return lift;
}

function act(toast: ActionToast): void {
  actionToast.value = null;
  toast.run();
}

/** The error toast, the notice, the undo toast and a message with a button (see actionToast), in one stack above the bottom bar. */
export function Toasts() {
  const area = useRef<HTMLDivElement>(null);
  const action = actionToast.value;

  // The bottom bar appears with a book; the stack keeps above it.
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

  // A dialog's or panel's pinned footer (Practice's Start, say) is never under the stack: the stack goes above it.
  useLayoutEffect(() => {
    const place = () => {
      const el = area.current;
      if (!el) return;
      el.style.removeProperty('--footer-lift');
      const bottom = window.innerHeight - el.getBoundingClientRect().bottom;
      const lift = footerLift(el, bottom);
      if (lift > 0) el.style.setProperty('--footer-lift', `${Math.round(lift)}px`);
    };
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  });

  // Notices, undo offers and messages with a button are said through the page's live region, which is there
  // from the start (a region inserted together with its text is often not heard). Errors are alerts of their own.
  useEffect(() => {
    for (const toast of toasts.value) {
      if (toast.kind === 'error' || said.has(toast)) continue;
      said.add(toast);
      say(toast.message);
    }
  }, [toasts.value]);
  useEffect(() => {
    if (action && !said.has(action)) {
      said.add(action);
      say(action.message);
    }
  }, [action]);

  return (
    <>
      <LiveRegion id="live-region" text={pageSaid.value} />
      <div ref={area} class="toast-area">
        {toasts.value.map((toast) =>
          toast.kind === 'error' ? (
            <div key={toast} class="error-toast" role="alert">
              <Icon name="alert" class="toast-icon" />
              <span class="toast-message">{toast.message}</span>
            </div>
          ) : toast.kind === 'notice' ? (
            <div key={toast} class="notice-toast">
              <span class="toast-message">{toast.message}</span>
            </div>
          ) : (
            // The message alone is said (by the page's live region), without the names of the buttons beside it.
            <div key={toast} class="undo-toast" {...holdWhileUsed(toast)}>
              <span class="toast-message" title={toast.message}>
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
            <span class="toast-message" title={action.message}>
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
    </>
  );
}

/** Toasts already said. */
const said = new WeakSet<object>();
