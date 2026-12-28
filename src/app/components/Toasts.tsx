import { signal } from '@preact/signals';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { tipInSlip, toastsAside } from '../slip';
import { actionToast, backUpUnsaved, changedList, dismissToast, modal, panel, putAwayUnsaved, readOn, sayUndone, shownBook, showError, stepTaken, toasts, unsavedWarning, updateChangesReady, whatChangedOnScreen } from '../state';
import type { ChangedWords, Toast } from '../state';
import { formatCount } from '../format';
import { homeScreenHowOpen } from '../light-surfaces';
import { overdueRequest } from '../requests';
import { newestError, sheetOverSlip, updateOffer, waitingOffer, type Offer } from '../offers';
import { closeTip } from '../tips';
import { openPill } from './InkPill';
import { MessageLine, type MessageKind } from './MessageLine';
import { useUnasked } from '../unasked';
import { LiveRegion } from './LiveRegion';
import { pageSaid, saidWithin, say } from '../announce';
import { CARD_RESTS } from '../../page-card';
import { readingPart } from '../reading-part-loader';
import { undoByKey } from '../undo-key';
import { columnPlace } from './frame/frame-place';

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

function undo(toast: Toast): void {
  keepKeys();
  // The line stays and says what was taken back, until the next step (motion round 9, 2B).
  sayUndone(toast);
  toast.undo?.().catch((error: unknown) => {
    console.error('[hilight] undo failed:', error);
    showError('Could not undo that action. Please try again.');
  });
}

/**
 * What a dialog, panel or page pins at its bottom edge: the toasts keep above these (the start page's band with Start
 * with this book, a dialog's footer as Before you start's Open the book, Practice's Start and answers, Sort's answers, the vocabulary panel's summary and button, the Close row
 * of a frame (round E), the buttons of the word-list question and of a file that did not open). Every band of
 * pinned-band.css is here: a message over the start page's band covered its one button, so a new reader's first tap
 * hit the message (first-session break test, 17 Dec: "HiLight can't save on this device" in private browsing).
 */
const PINNED_FOOTERS =
  // A dialog's own footer under its body (Modal.tsx `footer`), such as Before you start's Open the book, which the
  // offline message covered on a first visit.
  '.start-band, .what-changed, .modal[open] > .frame-body + :not(.frame-last), .modal[open] .practice-actions, .frame-column[open] .practice-actions, .modal[open] .sort-band, .frame-column[open] .sort-band, .vocab-panel.open .vocab-actions, .vocab-panel.open .vt-bottom, .modal[open] > .frame-last, .modal[open] .book-tabs, :is(.vocab-panel, .toc-panel, .text-sheet).open .frame-last, .desk .frame-last, .vt-word .vt-word-last, .vt-review .vt-review-last, .word-list-question .word-list-actions, .open-failure .open-failure-actions';
/** The same in the book's shadow root (story MA7): Go on to … under a chapter's end, which scrolls with the page. */
const PINNED_IN_BOOK = '.hl-banner-row-end:not([hidden])';

/**
 * What is opened over the page for a moment, and pressed all over: the ⋯ menu, and the small sheets (Text, the book's
 * details, the Home Screen steps). Most messages wait while one is open (slip.ts); those that never wait, an error and
 * changes that could not be saved, go above the whole of it, or wait too where the window has no room for them there.
 */
const OPENED_OVER_THE_PAGE = '#desk, .text-sheet.open';

/** Whether a footer that scrolls with the book (Go on to … under a chapter's end) is in the window. */
function bookFooterOnScreen(): boolean {
  for (const host of document.querySelectorAll('[data-chapter-rows]')) {
    const box = host.shadowRoot?.querySelector(PINNED_IN_BOOK)?.getBoundingClientRect();
    if (box && box.bottom > 0 && box.top < window.innerHeight) return true;
  }
  return false;
}

/** Every element the toasts keep above, in the page and in the book; not the copy of a place seen going (leaving.ts). */
function pinnedFooters(): Element[] {
  const found = [...document.querySelectorAll(`${PINNED_FOOTERS}, ${OPENED_OVER_THE_PAGE}`)].filter((footer) => !footer.closest('.leaving'));
  for (const host of document.querySelectorAll('[data-chapter-rows]')) found.push(...(host.shadowRoot?.querySelectorAll(PINNED_IN_BOOK) ?? []));
  return found;
}
/** The space kept between a toast and the footer it sits above: the line's rounded corners stand clear of the band
 * (8 px, --space-4, as above the bottom bar and the word panel; Ane, 11 Dec). */
const FOOTER_GAP = 8;

/**
 * Footers whose buttons are pressed again and again, card after card: Practice's answers (the three definitions, Knew
 * it / Did not know, Show the …) and Sort's. A named Undo never borders them (R23 sam-1, leif-9: a shaky tap meant for
 * the first definition, 10 px under "Undo schläft", undid the answer before).
 */
const PRESSED_AGAIN = '.practice-actions:has(.practice-choice, .practice-choice-waiting, .practice-knew, .practice-missed, .practice-show), .sort-band';
/** The clear space between the line's buttons and such a footer's first button: one finger's target (--target-min). */
const CLEAR_OF_ANSWERS = 44;

/**
 * Where the stack goes to clear a pinned footer: the lift (as footerLift), and the footer's own left and right edges
 * when it is narrower than the window, as a laptop's column beside the book is. The line then sits over that column
 * only, just above its band, instead of running across the book (Ane, 7 Dec).
 */
export function footerPlace(area: HTMLElement, bottom: number): { lift: number; span: { left: number; right: number } | null; footer: Element | null } {
  const toasts = [...area.children].map((child) => child.getBoundingClientRect()).filter((r) => r.width > 0);
  if (toasts.length === 0) return { lift: 0, span: null, footer: null };
  const height = area.offsetHeight;
  const left = Math.min(...toasts.map((r) => r.left));
  const right = Math.max(...toasts.map((r) => r.right));
  const footers = pinnedFooters().map((footer) => ({ footer, r: footer.getBoundingClientRect() }));
  let lift = 0;
  let span: { left: number; right: number } | null = null;
  let under: Element | null = null;
  // Lifted above one footer, the stack may then lie over another stacked on it (Practice's answers over its Close
  // row): it goes above that one too, and so on, so that it never sits between a page's bottom bands. Between them,
  // its coming pushed the answers up, and Undo took the place where Knew it had just been pressed (R22 hana-6).
  for (let moved = true; moved; ) {
    moved = false;
    const base = Math.max(bottom, lift);
    const top = window.innerHeight - base - height;
    for (const { footer, r } of footers) {
      const across = r.left < right && r.right > left;
      const down = r.bottom > top && r.top < window.innerHeight - base;
      if (r.height > 0 && across && down && window.innerHeight - r.top + FOOTER_GAP > lift) {
        lift = window.innerHeight - r.top + FOOTER_GAP;
        under = footer;
        moved = true;
        if (footer.matches(OPENED_OVER_THE_PAGE)) {
          span = null;
          continue;
        }
        const column = footer.closest('.frame-column, .vocab-panel, .toc-panel') ?? footer;
        const c = column.getBoundingClientRect();
        span = c.width < window.innerWidth - 1 ? { left: c.left, right: c.right } : null;
      }
    }
  }
  // Above answers pressed again and again, the line's buttons keep a finger's width clear of the first one. Measured
  // where the stack stands now, `bottom` from the window's foot: its lowest button is `inset` above its foot.
  if (under?.matches(PRESSED_AGAIN)) {
    const pressedTop = Math.min(...[...under.querySelectorAll('button, .practice-choice-waiting')].map((b) => b.getBoundingClientRect()).filter((r) => r.height > 0).map((r) => r.top));
    const buttons = [...area.querySelectorAll('button')].map((b) => b.getBoundingClientRect()).filter((r) => r.height > 0);
    if (Number.isFinite(pressedTop) && buttons.length > 0) {
      const inset = window.innerHeight - bottom - Math.max(...buttons.map((r) => r.bottom));
      lift = Math.max(lift, window.innerHeight - pressedTop + CLEAR_OF_ANSWERS - inset);
    }
  }
  return { lift, span, footer: under };
}

/**
 * The footer the message line sits above keeps the line's height free above it (`data-message-above`, with
 * `--message-room`), so the end of its page scrolls clear of the line instead of lying under it (style guide part 9:
 * "over the end of the scrolling page, which keeps 44 px free at its end"; R21 priya-6: the last line of Practice's
 * sentence was under the line). Changed only when it changes, so that placing the line again does no layout.
 */
function keepRoomAbove(footer: Element | null, height: number): void {
  for (const other of document.querySelectorAll('[data-message-above]')) {
    if (other === footer) continue;
    other.removeAttribute('data-message-above');
    (other as HTMLElement).style.removeProperty('--message-room');
    other.parentElement?.style.removeProperty('--message-room');
  }
  if (!(footer instanceof HTMLElement)) return;
  const room = `${Math.round(height)}px`;
  if (footer.style.getPropertyValue('--message-room') !== room) footer.style.setProperty('--message-room', room);
  // The room is kept by the element before the footer (practice-band.css), which reads it from their parent: a custom
  // property set on the footer alone does not reach its sibling, which then kept 44 px whatever the line's height.
  const parent = footer.parentElement;
  if (parent && parent.style.getPropertyValue('--message-room') !== room) parent.style.setProperty('--message-room', room);
  if (!footer.hasAttribute('data-message-above')) footer.setAttribute('data-message-above', '');
}

/** The desk, the shelf or the Text sheet takes the slip's place over an open book. */
const slipTaken = (): boolean => shownBook.value !== null && toastsAside.value;

/**
 * The toast the page's slip shows (story Q10): the newest error, always, which a tip makes way for (TipLine.tsx);
 * else none while the slip's place is taken or a tip is in it; else the newest. The others wait their turn. While a
 * word's sheet lies over the slip, the error is in the line above the sheet (PanelHead.tsx).
 */
function toastForTheSlip(all: readonly Toast[]): Toast | null {
  const error = newestError();
  if (error) return sheetOverSlip.value ? null : error;
  if (slipTaken() || tipInSlip.value) return null;
  // A notice ("You are offline") waits while the What's new card is up, one message at a time, and while a menu is open,
  // whose choices it covered (25 Dec 2026); an undo of the reader's own action does not.
  // An answer to a press on a word's sheet is in the line above the sheet, too.
  if (sheetOverSlip.value) all = all.filter((toast) => !toast.answers);
  const shown = whatChangedOnScreen.value || openPill.value !== null ? all.filter((toast) => toast.kind !== 'notice') : all;
  return shown.at(-1) ?? null;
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
  // A place opened over or beside the book brings its own pinned footer (Practice's Start): the toasts are placed again
  // (D1, 10 Dec: a message from before Practice opened lay over its Start on a laptop).
  void modal.value;
  void panel.value;
  void columnPlace.value;
  void toastsAside.value;
  const overdue = overdueRequest.value;
  const app = actionToast.value;
  const update = updateOffer.value;
  const action = waitingOffer();
  const all = toasts.value;
  const unsaved = unsavedWarning.value;
  // Changes that could not be saved come first, at once, wherever the reader is (R22 mats-1): nothing else is as urgent.
  const inSlip = place === 'page' && !unsaved ? toastForTheSlip(all) : null;
  // A message with a button is about the page ("Opened where the story starts", "Back up"): it waits while Contents or
  // the vocabulary panel is open, where it covered their last rows for minutes.
  // On a phone a word's sheet lies over the slip: the message goes in the line above the sheet instead (PanelHead.tsx).
  // It waits, too, while an update's one-time work runs and while the What's new card tells what it changed: a return
  // after several updates showed the card and three messages in the first second (Ane, 21 Dec 2026).
  const offerWanted = place === 'page' && !unsaved && inSlip === null && all.length === 0 && !tipInSlip.value && !slipTaken() && panel.value === null && !sheetOverSlip.value && updateChangesReady.value && !whatChangedOnScreen.value ? action : null;
  // An offer comes up on its own: only with the reader's hands at rest, and a press meant for something else never takes it (unasked.ts).
  // One that answers a press of the reader's (Back to my place after a jump) comes up at once.
  const answers = offerWanted?.answers === true;
  const { shown: offerShown, guard: unaskedGuard } = useUnasked(offerWanted !== null && !answers);
  const guard: typeof unaskedGuard = answers ? (handler) => handler : unaskedGuard;
  const actionInSlip = offerShown || answers ? offerWanted : null;

  // The footline comes with the reading app, after the start page (reading-part-loader.ts), and then stays mounted;
  // the toasts keep above it.
  const footlineCame = readingPart.value !== null;
  useEffect(() => {
    const bar = document.getElementById('footline');
    if (!bar || typeof ResizeObserver === 'undefined') return;
    const lift = () => area.current?.style.setProperty('--bar-height', `${bar.offsetHeight}px`);
    const observer = new ResizeObserver(lift);
    observer.observe(bar);
    lift();
    return () => observer.disconnect();
  }, [footlineCame]);

  // A dialog's or panel's pinned footer (Practice's Start, say) is never under the toasts: they go above it.
  useLayoutEffect(() => {
    const place = () => {
      const el = area.current;
      if (!el) return;
      el.style.removeProperty('--footer-lift');
      el.style.removeProperty('left');
      el.style.removeProperty('right');
      el.style.removeProperty('visibility');
      // Nothing to lift, or no footer to clear: no sizes are read, so that a render (a word marked) does not force a layout of the page.
      if (!el.firstElementChild || pinnedFooters().length === 0) return keepRoomAbove(null, 0);
      const bottom = window.innerHeight - el.getBoundingClientRect().bottom;
      const { lift, span, footer } = footerPlace(el, bottom);
      // The page keeps room for the line and the clear space under it, so that its end scrolls clear of both.
      const footerTop = footer?.getBoundingClientRect().top ?? window.innerHeight;
      keepRoomAbove(lift > 0 ? footer : null, Math.max(el.offsetHeight, footerTop - (window.innerHeight - lift - el.offsetHeight)));
      if (lift > 0) el.style.setProperty('--footer-lift', `${Math.round(lift)}px`);
      if (footer?.matches(OPENED_OVER_THE_PAGE) && lift + el.offsetHeight > window.innerHeight) el.style.visibility = 'hidden';
      if (lift > 0 && span) {
        el.style.left = `${Math.round(span.left)}px`;
        el.style.right = `${Math.round(window.innerWidth - span.right)}px`;
      }
    };
    place();
    // A dialog opens (showModal) after this runs for the stack inside it: placed again once it is open and laid out, or
    // a message already there when it opened lay over its bottom band (R22 mats-1: over Settings' tabs).
    const again = requestAnimationFrame(place);
    window.addEventListener('resize', place);
    // Go on to … scrolls with the page: the toasts are placed again as it comes up under them, once a frame and only
    // while a message shows. Placed at every scroll event, the footers were looked for and measured several times a
    // frame, and a laptop's wheel scrolling stuttered (thread "Make browser scrolling always smooth", 14 Dec 2026).
    let scrolledFrame = 0;
    const scrolled = () => {
      if (scrolledFrame || !area.current?.firstElementChild) return;
      scrolledFrame = requestAnimationFrame(() => {
        scrolledFrame = 0;
        // Only Go on to … moves as the page scrolls: with it off screen and the line not lifted, nothing can change.
        if (area.current?.style.getPropertyValue('--footer-lift') || bookFooterOnScreen()) place();
      });
    };
    document.addEventListener('scroll', scrolled, { capture: true, passive: true });
    // A place that slides in has its footer where it stays only once the slide ends. Only a place's own motion counts,
    // so that a button's hover fading does not make the page measure itself.
    const arrived = (event: Event) => {
      if (event.target instanceof Element && event.target.matches(`.frame, dialog, ${OPENED_OVER_THE_PAGE}`)) place();
    };
    document.addEventListener('animationend', arrived, true);
    document.addEventListener('transitionend', arrived, true);
    document.addEventListener(CARD_RESTS, arrived);
    return () => {
      cancelAnimationFrame(again);
      cancelAnimationFrame(scrolledFrame);
      window.removeEventListener('resize', place);
      document.removeEventListener('scroll', scrolled, { capture: true });
      document.removeEventListener('animationend', arrived, true);
      document.removeEventListener('transitionend', arrived, true);
      document.removeEventListener(CARD_RESTS, arrived);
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
  const saidOf = overdue ?? app ?? update;
  useEffect(() => {
    if (!action || !saidOf || said.has(saidOf) || (saidOf.id !== undefined && saidIds.has(saidOf.id))) return;
    said.add(saidOf);
    if (saidOf.id !== undefined) saidIds.add(saidOf.id);
    say(action.detail ? `${action.message} ${action.detail}` : action.message);
  }, [saidOf]);

  if (place === 'page') {
    return (
      <>
        <LiveRegion id="live-region" text={pageSaid.value} />
        <div ref={area} class="toast-area slip-area">
          {unsaved && <UnsavedLine />}
          {inSlip && <ToastLine key={inSlip} toast={inSlip} />}
          {actionInSlip && (
            <MessageLine
              kind="notice"
              class="action-toast"
              text={actionInSlip.message}
              detail={actionInSlip.detail}
              action={{ label: actionInSlip.label, run: guard(() => actionInSlip.act()) }}
              onClose={guard(() => dismissAction(actionInSlip))}
            />
          )}
        </div>
      </>
    );
  }

  return (
    <>
      <DialogLiveRegion />
      <div ref={area} class="toast-area">
        {unsaved && <UnsavedLine />}
        {all.map((toast) => (
          <ToastLine key={toast} toast={toast} />
        ))}
      </div>
    </>
  );
}

/**
 * Changes that could not be saved (R22 mats-1): what, why, and Back up now, which still works, since a backup is made
 * from what HiLight holds in memory. An error line: it stays until saving works again or the reader puts it away.
 */
export function UnsavedLine({ class: extra = '' }: { class?: string }) {
  const unsaved = unsavedWarning.value;
  if (!unsaved) return null;
  return (
    <MessageLine
      kind="error"
      class={`unsaved-line ${extra}`.trim()}
      text={unsaved.message}
      detail={unsaved.detail}
      action={{ label: 'Back up now', run: backUpUnsaved }}
      onClose={() => {
        keepKeys();
        putAwayUnsaved();
      }}
    />
  );
}

/** What kind of line a toast is: an undo is about a word (or many), a notice about the app, an error about a failure. */
const KIND_OF: Record<Toast['kind'], MessageKind> = { undo: 'word', notice: 'notice', error: 'error' };

/**
 * One toast as the message line: its words, the named Undo for an undo, Try again for an error that has one, and × on every one. Each also goes with a
 * swipe sideways, and an undo or a notice with the reader's next step (MA9). The message alone is said (by the page's
 * live region), without the names of the buttons beside it.
 */
export function ToastLine({ toast, class: extra = '' }: { toast: Toast; class?: string }) {
  const gone = () => close(toast);
  const changed = toast.changed;
  return (
    <MessageLine
      kind={KIND_OF[toast.kind]}
      class={`${toast.kind}-toast ${extra}`.trim()}
      text={toast.message}
      detail={toast.detail}
      level={toast.level}
      change={changed ? undefined : toast.change}
      // Several words: one action on the line, "See 4", which opens the list with an Undo on each (R21 design A).
      {...(changed
        ? { action: { label: `See ${formatCount(changed.words.length)}`, run: () => openChangedList(toast, changed) } }
        : toast.retry
          ? { action: { label: 'Try again', run: () => tryAgain(toast) } }
          : toast.kind === 'undo' && toast.undo && { undo: () => undo(toast) })}
      onClose={gone}
    />
  );
}

/** An error's Try again: the line goes, and the action says how it goes this time. */
function tryAgain(toast: Toast): void {
  dismissToast(toast);
  toast.retry?.();
}

/** The list of the words changed opens over the page; the line it came from goes, as it is said there in full. */
function openChangedList(toast: Toast, changed: ChangedWords): void {
  dismissToast(toast);
  changedList.value = changed;
}

/** Keys that only move about or hold a modifier: no step (Tab reaches a toast's Undo). */
const NOT_A_STEP = new Set(['Tab', 'Shift', 'Control', 'Alt', 'Meta', 'CapsLock']);

/** When the press under way began (its pointerdown): a press is a step from its start, not from its click. */
let pressStartedAt = -Infinity;
/** A click this long after its pointerdown is still that press's. */
const PRESS_MS = 2000;

/**
 * Whether a press or a key at `target` answers what HiLight asks at a chapter's end, in its card or in the sheet that its
 * button opens. HiLight asked there, just under what the reader had done: the Undo of that stays (27 Dec 2026, "Undo 18" gone after
 * Show me how and Close).
 */
function answersRequest(target: EventTarget | undefined): boolean {
  return homeScreenHowOpen.peek() || (target instanceof Element && target.closest('.hl-request') !== null);
}

/**
 * A press or a key outside the toasts is the reader's next step (story MA9): an undo or a notice before it goes, and a
 * tip too. A press counts from its pointerdown, so that what the press itself brings (a tip after a tap, raised on its
 * pointerup) stays; a scroll, which ends in no click, is reading and no step.
 */
function stepOutside(event: Event): void {
  // A key held down repeats: only its first press is a step, or holding K would clear the message its own first press gave.
  if (event instanceof KeyboardEvent && (NOT_A_STEP.has(event.key) || event.repeat)) return;
  // Z presses the Undo on screen (undo-key.ts): it is that message's own button, not a step past it.
  if (event instanceof KeyboardEvent && undoByKey(event)) return;
  const target = event.composedPath()[0];
  // Undo in a message's own place (MA4) is part of that message, as a toast's own buttons are.
  if (target instanceof Element && target.closest('.toast-area, .placed-message')) return;
  if (answersRequest(target)) return;
  const when = event.type === 'click' && event.timeStamp - pressStartedAt < PRESS_MS ? pressStartedAt : event.timeStamp;
  stepTaken(when);
  if (!(target instanceof Element && target.closest('.slip-tip'))) closeTip(when);
}
/** How far the book must scroll, as a share of its height (or width, in vertical text), for the reader to have read on. */
const READ_ON_SHARE = 0.5;
/** Where the book was when the newest message came, measured from the first scroll after it. */
let readFrom: { at: number; top: number; left: number } | null = null;

/** How long after the reader's own scrolling input (a wheel turned or a finger moved on the book, a scroll key) the
 * book's scrolling is still theirs: a wheel's smooth scroll. A tap or long press moves nothing and opens no window. */
const OWN_SCROLL_MS = 600;
/** A scroll this soon after the last of the reader's is still theirs: a flick's glide after the finger leaves. */
const MOMENTUM_MS = 150;
/** Keys the browser scrolls the book with, when nothing in the app takes them. */
const SCROLL_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown', 'Home', 'End', ' ']);
/** Until when a scroll is the reader's own; and whether a finger (or the scroll bar) holds the book now. */
let readerScrolledUntil = 0;
let holding = false;

function readerScrolls(at: number): boolean {
  return holding || at <= readerScrolledUntil;
}
function ownInput(event: Event): void {
  readerScrolledUntil = Math.max(readerScrolledUntil, event.timeStamp + OWN_SCROLL_MS);
}
/** A key the app did not take for itself (word by word takes the arrows), seen once every handler had it. */
function ownKey(event: KeyboardEvent): void {
  if (!event.defaultPrevented && SCROLL_KEYS.has(event.key)) ownInput(event);
}
/** Whether the event happened on the book's scrolling box (or inside it, through the book's shadow root). */
function onBook(event: Event): boolean {
  return event.composedPath().some((node) => node instanceof HTMLElement && node.classList.contains('epub-scroller'));
}
/** A finger on the book, not yet moving it: a tap or a long press is not scrolling (11 Dec: a press on a word, then
 * the app's own jump within the next moment, still counted as reading on). */
let fingerOnBook = false;
function touchStart(event: TouchEvent): void {
  fingerOnBook = event.touches.length === 1 && onBook(event);
}
function touchMove(): void {
  if (fingerOnBook) holding = true;
}
function hold(event: Event): void {
  // The pointer on the book's own scroll bar (the scroller itself, not a word in it).
  if (event.target instanceof HTMLElement && event.target.classList.contains('epub-scroller')) holding = true;
}
function wheel(event: WheelEvent): void {
  if (onBook(event)) ownInput(event);
}
function letGo(event: Event): void {
  fingerOnBook = false;
  if (!holding) return;
  holding = false;
  ownInput(event);
}

/**
 * Reading on (motion round 9): a scroll is reading, not a step, so a message stays through small scrolls; once the
 * reader has scrolled the book by half a screen since the message came, it gives way (readOn). Only the reader's own
 * scrolling counts, not the app's moves. On a short screen, as a phone
 * held sideways, the line no longer covers the lines being read for as long as the reader reads; and an offer waiting
 * behind word messages ("Reload to update") gets its turn while the reader reads on.
 */
function scrolled(event: Event): void {
  const scroller = event.target;
  if (!(scroller instanceof HTMLElement) || !scroller.classList.contains('epub-scroller')) return;
  const newest = [...toasts.peek()].reverse().find((toast) => toast.kind !== 'error');
  if (!newest) return void (readFrom = null);
  const from = readFrom;
  const here = { at: newest.at, top: scroller.scrollTop, left: scroller.scrollLeft };
  if (from?.at !== newest.at) return void (readFrom = here);
  // A move the app makes itself (word by word into the previous chapter, a word brought into view) is not reading:
  // the count starts again from where it took the book (overnight 11 Dec: "Moved to …" went at once).
  if (!readerScrolls(event.timeStamp)) {
    readerScrolledUntil = 0;
    return void (readFrom = here);
  }
  readerScrolledUntil = Math.max(readerScrolledUntil, event.timeStamp + MOMENTUM_MS);
  const down = Math.abs(scroller.scrollTop - from.top) / Math.max(1, scroller.clientHeight);
  const across = Math.abs(scroller.scrollLeft - from.left) / Math.max(1, scroller.clientWidth);
  if (Math.max(down, across) < READ_ON_SHARE) return;
  readFrom = null;
  readOn();
}
if (typeof window !== 'undefined') {
  document.addEventListener('scroll', scrolled, { capture: true, passive: true });
  // Only the reader's own scrolling is reading on: their wheel, finger, scroll bar or keys.
  window.addEventListener('wheel', wheel, { capture: true, passive: true });
  window.addEventListener('touchstart', touchStart, { capture: true, passive: true });
  window.addEventListener('touchmove', touchMove, { capture: true, passive: true });
  window.addEventListener('pointerdown', hold, { capture: true, passive: true });
  for (const end of ['touchend', 'touchcancel', 'pointerup', 'pointercancel']) window.addEventListener(end, letGo, { capture: true, passive: true });
  window.addEventListener('keydown', ownKey);
  window.addEventListener('pointerdown', (event) => void (pressStartedAt = event.timeStamp), true);
  window.addEventListener('click', stepOutside, true);
  window.addEventListener('keydown', stepOutside, true);
}

/** A message is taken to be heard once it is this old. */
const CUT_OFF_MS = 1000;
/** How many dialogs have their live region in the page now. */
let dialogRegions = 0;

/** Toasts already said. */
const said = new WeakSet<object>();
/** Messages with an id that were read aloud: a download's progress is said once, not at every step. */
const saidIds = new Set<string>();

/**
 * The page's live region, again inside a modal dialog: the dialog makes the page inert, which takes the page's region
 * out of what a screen reader hears, so the messages said while Sort, Practice, Help or Settings is open (undo offers,
 * notices, a level set) are said here. Only what is said after the dialog opened: not the last message before
 * it, unless that came while the "Loading" frame which this dialog takes the place of was open (lazy.tsx), and went
 * with it before it could be heard.
 */
export function DialogLiveRegion() {
  const [before] = useState(() => (dialogRegions > 0 && saidWithin(CUT_OFF_MS) ? '' : pageSaid.peek()));
  useLayoutEffect(() => {
    dialogRegions += 1;
    // Counted a moment longer: the frame is taken away before the dialog in its place is drawn.
    return () => queueMicrotask(() => (dialogRegions -= 1));
  }, []);
  const text = pageSaid.value;
  return <LiveRegion text={text === before ? '' : text} />;
}
