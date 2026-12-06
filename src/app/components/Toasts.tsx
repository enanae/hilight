import { signal } from '@preact/signals';
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import { reader } from '../actions';
import { tipInSlip, toastsAside } from '../slip';
import { actionToast, dismissToast, holdToast, panel, releaseToast, showError, toastTimedOutAt, toasts } from '../state';
import type { ActionToast, Toast } from '../state';
import { Icon } from './Icon';
import { LiveRegion } from './LiveRegion';
import { swipeAway } from './swipe-away';
import { pageSaid, say } from '../announce';

/**
 * A toast's button takes the focus with it when the toast goes: the focus goes back to the open Sort or Practice, whose
 * keys then still work (Bjørn closed a toast with the mouse, and every key stopped until he clicked the panel).
 */
function keepKeys(): void {
  setTimeout(() => {
    if (document.activeElement && document.activeElement !== document.body) return;
    document.querySelector<HTMLElement>('.sort, .practice')?.focus({ preventScroll: true });
  });
}

/** Put a toast away, with × or a swipe. */
function close(toast: Toast): void {
  keepKeys();
  dismissToast(toast);
}

/** × on every toast: it closes by itself too, but need not be waited for. */
function CloseButton({ onClose, class: className = 'slip-close' }: { onClose: () => void; class?: string }) {
  return (
    <button type="button" class={className} aria-label="Dismiss" onClick={onClose}>
      <Icon name="close" size={20} />
    </button>
  );
}

function undo(toast: Toast): void {
  keepKeys();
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

/** What a dialog, panel or page pins at its bottom edge: the toasts keep above these (Practice's Start and answers, Sort's answers, the vocabulary panel's summary and button, the Close row of a frame (round E), the buttons of the word-list question and of a file that did not open). */
const PINNED_FOOTERS =
  '.modal[open] .practice-actions, .frame-column[open] .practice-actions, .modal[open] .sort-band, .frame-column[open] .sort-band, .vocab-panel.open .vocab-actions, .modal[open] > .frame-last, .modal[open] > .book-tabs, :is(.vocab-panel, .toc-panel, .text-sheet).open .frame-last, .desk .frame-last, .word-list-question .word-list-actions, .open-failure .open-failure-actions';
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

/** Toasts kept waiting for the slip (their timers held), so that each is seen for its whole time. */
const waiting = new WeakSet<Toast>();
/**
 * How many dialogs show their own stack of the toasts now. While one does, every toast is in sight there and its
 * time runs: held for the slip behind the dialog, "Phrase kept as Unknown" stayed for minutes over Settings.
 */
const dialogStacks = signal(0);

/** Hold the timers of the toasts not in the slip now, and start again those that just came into it (or a dialog's stack). */
function holdTheWaiting(all: readonly Toast[], shown: Toast | null, inDialog: boolean): void {
  for (const toast of all) {
    if (toast !== shown && !inDialog && !waiting.has(toast)) {
      waiting.add(toast);
      holdToast(toast);
    } else if ((toast === shown || inDialog) && waiting.has(toast)) {
      waiting.delete(toast);
      releaseToast(toast);
    }
  }
}

/** The desk, the shelf or the Text sheet takes the slip's place over an open book. */
const slipTaken = (): boolean => reader.book.value !== null && toastsAside.value;

/**
 * The toast the page's slip shows (story Q10): the newest error, always, which a tip makes way for (TipLine.tsx);
 * else none while the slip's place is taken or a tip is in it; else the newest. The others wait their turn.
 */
function toastForTheSlip(all: readonly Toast[]): Toast | null {
  const error = [...all].reverse().find((toast) => toast.kind === 'error');
  if (error) return error;
  if (slipTaken() || tipInSlip.value) return null;
  return all.at(-1) ?? null;
}

/** The message with a button put away with ×: it hears of it. */
function dismissAction(toast: ActionToast): void {
  keepKeys();
  actionToast.value = null;
  toast.dismissed?.();
}

/**
 * The toasts. On the page: one at a time, in the slip just above the footline (slip.ts), with its action (Undo, Back
 * up) as a real button. In a dialog, whose page behind is inert: its own stack at the dialog's foot.
 */
/** Bumped when a pinned footer comes or moves without a render here (a Sort screen's band): the toasts are placed again. */
export const footersMoved = signal(0);

export function Toasts({ place = 'page' }: { place?: 'page' | 'dialog' }) {
  const area = useRef<HTMLDivElement>(null);
  useGoneToastGuard(area);
  void footersMoved.value;
  const action = actionToast.value;
  const all = toasts.value;
  const inSlip = place === 'page' ? toastForTheSlip(all) : null;
  // A message with a button is about the page ("Opened where the story starts", "Back up"): it waits while Contents or
  // the vocabulary panel is open, where it covered their last rows for minutes.
  const actionInSlip = place === 'page' && inSlip === null && all.length === 0 && !tipInSlip.value && !slipTaken() && panel.value === null ? action : null;

  const inDialog = dialogStacks.value > 0;
  useEffect(() => {
    if (place === 'page') holdTheWaiting(all, inSlip, inDialog);
  }, [place, all, inSlip, inDialog]);
  useEffect(() => {
    if (place !== 'dialog') return;
    dialogStacks.value++;
    return () => {
      dialogStacks.value--;
    };
  }, [place]);

  // The footline appears with a book; the toasts keep above it. It is rendered before them (see App) and stays mounted.
  useEffect(() => {
    const bar = document.getElementById('footline');
    if (!bar || typeof ResizeObserver === 'undefined') return;
    const lift = () => area.current?.style.setProperty('--bar-height', `${bar.offsetHeight}px`);
    const observer = new ResizeObserver(lift);
    observer.observe(bar);
    lift();
    return () => observer.disconnect();
  }, []);

  // A dialog's or panel's pinned footer (Practice's Start, say) is never under the toasts: they go above it.
  useLayoutEffect(() => {
    const place = () => {
      const el = area.current;
      if (!el) return;
      el.style.removeProperty('--footer-lift');
      // Nothing to lift, or no footer to clear: no sizes are read, so that a render (a word marked) does not force a layout of the page.
      if (!el.firstElementChild || !document.querySelector(PINNED_FOOTERS)) return;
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
    for (const toast of all) {
      if (toast.kind === 'error' || said.has(toast)) continue;
      said.add(toast);
      say(toast.message);
    }
  }, [all]);
  useEffect(() => {
    if (action && !said.has(action)) {
      said.add(action);
      say(action.detail ? `${action.message} ${action.detail}` : action.message);
    }
  }, [action]);

  if (place === 'page') {
    return (
      <>
        <LiveRegion id="live-region" text={pageSaid.value} />
        <div ref={area} class="toast-area slip-area">
          {inSlip && <ToastSlip key={inSlip} toast={inSlip} />}
          {actionInSlip && (
            <div class="slip slip-toast undo-toast action-toast" {...swipeAway(() => dismissAction(actionInSlip))}>
              <p class="slip-text toast-message">
                {actionInSlip.message}
                {actionInSlip.detail && <small class="slip-detail">{actionInSlip.detail}</small>}
              </p>
              <button type="button" class="slip-act" onClick={() => act(actionInSlip)}>
                {actionInSlip.label}
              </button>
              <CloseButton onClose={() => dismissAction(actionInSlip)} />
            </div>
          )}
        </div>
      </>
    );
  }

  return (
    <div ref={area} class="toast-area">
      {all.map((toast) =>
        toast.kind === 'error' ? (
          <div key={toast} class="error-toast" role="alert" {...swipeAway(() => close(toast))}>
            <Icon name="alert" class="toast-icon" />
            <span class="toast-message">{toast.message}</span>
            <CloseButton class="toast-close" onClose={() => close(toast)} />
          </div>
        ) : toast.kind === 'notice' ? (
          <div key={toast} class="notice-toast" {...swipeAway(() => close(toast))}>
            <span class="toast-message">{toast.message}</span>
            <CloseButton class="toast-close" onClose={() => close(toast)} />
          </div>
        ) : (
          // The message alone is said (by the page's live region), without the names of the buttons beside it.
          <div key={toast} class="undo-toast" {...holdWhileUsed(toast)} {...swipeAway(() => close(toast))}>
            <span class="toast-message" title={toast.message}>
              {toast.message}
            </span>
            <button type="button" class="undo-btn" onClick={() => undo(toast)}>
              Undo
            </button>
            <CloseButton class="toast-close" onClose={() => close(toast)} />
          </div>
        ),
      )}
    </div>
  );
}

/**
 * One toast in the page's slip: its text, Undo as a real button for an undo, and × on every one. Each also goes with a
 * swipe sideways, and by itself in time.
 */
function ToastSlip({ toast }: { toast: Toast }) {
  const gone = () => close(toast);
  if (toast.kind === 'error') {
    return (
      <div class="slip slip-toast error-toast" role="alert" {...swipeAway(gone)}>
        <Icon name="alert" class="toast-icon" />
        <p class="slip-text toast-message">{toast.message}</p>
        <CloseButton onClose={gone} />
      </div>
    );
  }
  if (toast.kind === 'notice') {
    return (
      <div class="slip slip-toast notice-toast" {...swipeAway(gone)}>
        <p class="slip-text toast-message">{toast.message}</p>
        <CloseButton onClose={gone} />
      </div>
    );
  }
  return (
    // The message alone is said (by the page's live region), without the name of the button beside it.
    <div class="slip slip-toast undo-toast" {...holdWhileUsed(toast)} {...swipeAway(gone)}>
      <p class="slip-text toast-message">{toast.message}</p>
      <button type="button" class="slip-act undo-btn" onClick={() => undo(toast)}>
        Undo
      </button>
      <CloseButton onClose={gone} />
    </div>
  );
}

/** How long after a toast goes a press where it stood is taken as meant for it. */
const GONE_TOAST_GUARD_MS = 600;
/** A toast that went within this long of its timer running out went by itself. */
const TIMED_OUT_RENDER_MS = 250;
/** Where the last toast stood when it went, and when. */
let goneToast: { rect: DOMRect; at: number } | null = null;

/**
 * A finger reaching for a toast's × as the toast goes by itself must not press what was under it (R17: "Go on to the
 * next chapter" was pressed instead, and on a laptop a word was marked). A press where a toast stood, just after it
 * went, is swallowed.
 */
function guardGoneToast(event: Event): void {
  if (!goneToast || performance.now() - goneToast.at > GONE_TOAST_GUARD_MS) return;
  const { clientX: x, clientY: y } = event as PointerEvent;
  const { left, right, top, bottom } = goneToast.rect;
  if (x < left || x > right || y < top || y > bottom) return;
  event.preventDefault();
  event.stopPropagation();
}
if (typeof window !== 'undefined') {
  for (const type of ['pointerdown', 'pointerup', 'click']) window.addEventListener(type, guardGoneToast, true);
}

/** Keep the place of the toasts in the area, so that a press there just after they go can be swallowed. */
function useGoneToastGuard(area: { current: HTMLDivElement | null }): void {
  const last = useRef<DOMRect | null>(null);
  useLayoutEffect(() => {
    const el = area.current;
    if (!el) return;
    const shown = [...el.children].map((child) => child.getBoundingClientRect()).filter((r) => r.width > 0);
    if (shown.length > 0) {
      const left = Math.min(...shown.map((r) => r.left));
      const top = Math.min(...shown.map((r) => r.top));
      const right = Math.max(...shown.map((r) => r.right));
      const bottom = Math.max(...shown.map((r) => r.bottom));
      last.current = new DOMRect(left, top, right - left, bottom - top);
    } else if (last.current) {
      // Only a toast whose time ran out: one put away by the reader, or by a panel opening, was not reached for.
      const now = performance.now();
      if (now - toastTimedOutAt < TIMED_OUT_RENDER_MS) goneToast = { rect: last.current, at: now };
      last.current = null;
    }
  });
}

/** Toasts already said. */
const said = new WeakSet<object>();
