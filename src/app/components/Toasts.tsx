import { signal } from '@preact/signals';
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import { reader } from '../actions';
import { tipInSlip, toastsAside } from '../slip';
import { actionToast, dismissToast, panel, showError, stepTaken, toasts } from '../state';
import type { ActionToast, Toast } from '../state';
import { answer, overdueRequest, putAway, type Request } from '../requests';
import { closeTip } from '../tips';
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

/** × on every toast. */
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

/** What a dialog, panel or page pins at its bottom edge: the toasts keep above these (Practice's Start and answers, Sort's answers, the vocabulary panel's summary and button, the Close row of a frame (round E), the buttons of the word-list question and of a file that did not open). */
const PINNED_FOOTERS =
  '.modal[open] .practice-actions, .frame-column[open] .practice-actions, .modal[open] .sort-band, .frame-column[open] .sort-band, .vocab-panel.open .vocab-actions, .modal[open] > .frame-last, .modal[open] > .book-tabs, :is(.vocab-panel, .toc-panel, .text-sheet).open .frame-last, .desk .frame-last, .vt-word .vt-word-last, .vt-review .vt-review-last, .word-list-question .word-list-actions, .open-failure .open-failure-actions';
/** The same in the book's shadow root (story MA7): Go on to … under a chapter's end, which scrolls with the page. */
const PINNED_IN_BOOK = '.hl-banner-row-end:not([hidden])';

/** Every element the toasts keep above, in the page and in the book. */
function pinnedFooters(): Element[] {
  const found = [...document.querySelectorAll(PINNED_FOOTERS)];
  for (const host of document.querySelectorAll('[data-chapter-rows]')) found.push(...(host.shadowRoot?.querySelectorAll(PINNED_IN_BOOK) ?? []));
  return found;
}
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
  for (const footer of pinnedFooters()) {
    const r = footer.getBoundingClientRect();
    const across = r.left < right && r.right > left;
    const down = r.bottom > top && r.top < window.innerHeight - bottom;
    if (r.height > 0 && across && down) lift = Math.max(lift, window.innerHeight - r.top + FOOTER_GAP);
  }
  return lift;
}

/** A message with a button in the slip: the app's (actionToast), or a request about words at risk that waited too long. */
interface Offer {
  message: string;
  detail?: string;
  label: string;
  act(): void;
  dismiss(): void;
}

function offerOf(toast: ActionToast): Offer {
  return {
    ...toast,
    act: () => {
      actionToast.value = null;
      toast.run();
    },
    dismiss: () => {
      actionToast.value = null;
      toast.dismissed?.();
    },
  };
}

/** A request that waited 30 minutes of reading for a chapter end (story MA6): above the bottom bar, until answered or ×. */
function requestOffer(request: Request): Offer {
  return { message: request.message, detail: request.detail, label: request.label, act: () => answer(request), dismiss: () => putAway(request) };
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
function dismissAction(offer: Offer): void {
  keepKeys();
  offer.dismiss();
}

/**
 * The toasts. On the page: one at a time, in the slip just above the footline (slip.ts), with its action (Undo, Back
 * up) as a real button. In a dialog, whose page behind is inert: its own stack at the dialog's foot.
 */
/** Bumped when a pinned footer comes or moves without a render here (a Sort screen's band): the toasts are placed again. */
export const footersMoved = signal(0);

export function Toasts({ place = 'page' }: { place?: 'page' | 'dialog' }) {
  const area = useRef<HTMLDivElement>(null);
  void footersMoved.value;
  const overdue = overdueRequest.value;
  const app = actionToast.value;
  const action = overdue ? requestOffer(overdue) : app ? offerOf(app) : null;
  const all = toasts.value;
  const inSlip = place === 'page' ? toastForTheSlip(all) : null;
  // A message with a button is about the page ("Opened where the story starts", "Back up"): it waits while Contents or
  // the vocabulary panel is open, where it covered their last rows for minutes.
  const actionInSlip = place === 'page' && inSlip === null && all.length === 0 && !tipInSlip.value && !slipTaken() && panel.value === null ? action : null;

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
      if (!el.firstElementChild || pinnedFooters().length === 0) return;
      const bottom = window.innerHeight - el.getBoundingClientRect().bottom;
      const lift = footerLift(el, bottom);
      if (lift > 0) el.style.setProperty('--footer-lift', `${Math.round(lift)}px`);
    };
    place();
    window.addEventListener('resize', place);
    // Go on to … scrolls with the page: the toasts are placed again as it comes up under them.
    document.addEventListener('scroll', place, { capture: true, passive: true });
    return () => {
      window.removeEventListener('resize', place);
      document.removeEventListener('scroll', place, { capture: true });
    };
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
  const saidOf = overdue ?? app;
  useEffect(() => {
    if (action && saidOf && !said.has(saidOf)) {
      said.add(saidOf);
      say(action.detail ? `${action.message} ${action.detail}` : action.message);
    }
  }, [saidOf]);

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
              <button type="button" class="slip-act" onClick={() => actionInSlip.act()}>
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
            <span class="toast-message">
              {toast.message}
              {toast.detail && <small class="slip-detail">{toast.detail}</small>}
            </span>
            <CloseButton class="toast-close" onClose={() => close(toast)} />
          </div>
        ) : (
          // The message alone is said (by the page's live region), without the names of the buttons beside it.
          <div key={toast} class="undo-toast" {...swipeAway(() => close(toast))}>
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
 * swipe sideways, and an undo or a notice with the reader's next step (MA9).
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
        <p class="slip-text toast-message">
          {toast.message}
          {toast.detail && <small class="slip-detail">{toast.detail}</small>}
        </p>
        <CloseButton onClose={gone} />
      </div>
    );
  }
  return (
    // The message alone is said (by the page's live region), without the name of the button beside it.
    <div class="slip slip-toast undo-toast" {...swipeAway(gone)}>
      <p class="slip-text toast-message">{toast.message}</p>
      <button type="button" class="slip-act undo-btn" onClick={() => undo(toast)}>
        Undo
      </button>
      <CloseButton onClose={gone} />
    </div>
  );
}

/** Keys that only move about or hold a modifier: no step (Tab reaches a toast's Undo). */
const NOT_A_STEP = new Set(['Tab', 'Shift', 'Control', 'Alt', 'Meta', 'CapsLock']);

/** When the press under way began (its pointerdown): a press is a step from its start, not from its click. */
let pressStartedAt = -Infinity;
/** A click this long after its pointerdown is still that press's. */
const PRESS_MS = 2000;

/**
 * A press or a key outside the toasts is the reader's next step (story MA9): an undo or a notice before it goes, and a
 * tip too. A press counts from its pointerdown, so that what the press itself brings (a tip after a tap, raised on its
 * pointerup) stays; a scroll, which ends in no click, is reading and no step.
 */
function stepOutside(event: Event): void {
  // A key held down repeats: only its first press is a step, or holding K would clear the message its own first press gave.
  if (event instanceof KeyboardEvent && (NOT_A_STEP.has(event.key) || event.repeat)) return;
  const target = event.composedPath()[0];
  // Undo in a message's own place (MA4) is part of that message, as a toast's own buttons are.
  if (target instanceof Element && target.closest('.toast-area, .placed-message')) return;
  const when = event.type === 'click' && event.timeStamp - pressStartedAt < PRESS_MS ? pressStartedAt : event.timeStamp;
  stepTaken(when);
  if (!(target instanceof Element && target.closest('.slip-tip'))) closeTip(when);
}
if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', (event) => void (pressStartedAt = event.timeStamp), true);
  window.addEventListener('click', stepOutside, true);
  window.addEventListener('keydown', stepOutside, true);
}

/** Toasts already said. */
const said = new WeakSet<object>();
