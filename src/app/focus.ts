/**
 * Keyboard focus for dialogs and side panels: what can take focus inside an
 * element, and handing focus back to the control that opened a dialog or
 * panel. Keeping Tab inside a dialog is left to the browser (Modal.tsx); a sheet drawn over a panel uses keepTabInside.
 */
import { useLayoutEffect } from 'preact/hooks';
import { focusedByKeyboard, lastInput } from './input-modality';

type ElementRef = { readonly current: HTMLElement | null };

const FOCUSABLE = 'button, a[href], input, select, textarea, summary, [tabindex]:not([tabindex="-1"])';

/** The enabled controls under root, in Tab order (document order; positive tabindex is not used here). */
function focusables(root: Element): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
    (el) => !(el as HTMLButtonElement).disabled && !el.hidden && el.closest('[inert]') === null,
  );
}

/** The element with focus, inside the book's shadow root too (document.activeElement stops at the root's host). */
function deepActive(): Element | null {
  let active = document.activeElement;
  while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
  return active;
}

/** Whether an element is in the book's text, or in the book's shadow root (a button at the chapter's end). */
function inTheText(element: Element): boolean {
  const root = element.getRootNode();
  const outside = root instanceof ShadowRoot ? root.host : element;
  return outside.closest('.epub-scroller') !== null;
}

/**
 * Where focus goes back to: the opener; the text when the opener was a place of the menu (the desk is closed by then,
 * and back on the menu's button Space would open it again instead of turning the page), or something in the text the
 * reader had not tabbed to (a button the app gave focus to); the text, too, when nothing had focus.
 */
function returnTarget(opener: Element | null, openerTabbedTo: boolean): HTMLElement | null {
  // A detached element still knows its detached parents: a place of the desk that closed is found by them. The desk
  // gives focus back to the menu's button as it closes, before the place opens.
  if (opener instanceof HTMLElement && opener.closest('#desk, #btn-desk')) return openText() ?? document.querySelector<HTMLElement>('#footline .footline-row');
  // Opened by a key while reading (nothing had focus): back to the text, so that Tab opens the first word and Shift+Tab reaches the footline.
  if (!(opener instanceof HTMLElement) || !opener.isConnected || opener === document.body) return openText();
  if (inTheText(opener) && !openerTabbedTo) return openText() ?? opener;
  return opener;
}

/** The open book's text (the reader's scroller, which takes focus without being a Tab stop), or null with no book on screen. */
export function openText(): HTMLElement | null {
  return document.querySelector<HTMLElement>('.reader-area.open .epub-scroller');
}

/**
 * Remembers what has focus now. The function returned gives focus back to
 * it if focus is then inside `root` or was lost with it. A dialog closing puts focus back on its opener itself; that
 * counts as lost too, so that focus goes where returnTarget says.
 */
export function focusReturn(root: Element): () => void {
  const opener = deepActive();
  // Read now: focus inside the dialog changes it. Focus in the book's shadow root is seen at the root's host.
  const openerTabbedTo = focusedByKeyboard(document.activeElement);
  return () => {
    const active = deepActive();
    const lost = active === null || active === document.body || root.contains(active) || active === opener;
    const back = returnTarget(opener, openerTabbedTo);
    if (lost && back && back !== active) back.focus({ preventScroll: true });
    // Nowhere to go back to (Help opened by ? on the start page): focus must not stay in the closing place. WebKit kept
    // it there, on a title leaving with the place, and Option+Tab then reached nothing (Safari check, 14 Dec 2026).
    else if (!back && active instanceof HTMLElement && root.contains(active)) active.blur();
  };
}

/**
 * While `open`: on opening, remember what had focus and focus the first
 * control under `root` (or the one `first` picks, when it picks one); on
 * closing, if focus was inside `root` or was lost with it, return it to the
 * opener.
 */
export function useFocusReturn(open: boolean, root: ElementRef, first?: (root: HTMLElement) => HTMLElement | null): void {
  useLayoutEffect(() => {
    const el = root.current;
    if (!open || !el) return;
    const giveBack = focusReturn(el);
    (first?.(el) ?? focusables(el)[0])?.focus({ preventScroll: true });
    return giveBack;
  }, [open]);
}

/**
 * Where the keys start in a place opened from the keyboard (Ane, 17 Dec: "when i press l to practice i can't choose in
 * the menu with my keyboard directly"): its first control, and when that is a cell of a pick-one row, the row's
 * chosen cell, so that the arrow keys change the choice at once (pick-one-keys.ts) and Enter goes on with it. Null
 * when the place has no control yet.
 */
export function firstChoice(root: Element): HTMLElement | null {
  const first = focusables(root).find((el) => el.getClientRects().length > 0);
  const row = first?.parentElement;
  if (!first || !row?.classList.contains('joined-row')) return first ?? null;
  const cells = [...row.children].filter((cell): cell is HTMLButtonElement => cell instanceof HTMLButtonElement && !cell.disabled);
  return cells.find((cell) => cell.getAttribute('aria-pressed') === 'true') ?? first;
}

/** Tab from the last control on screen under `root` goes to its first, and Shift+Tab the other way: what is dimmed behind is never reached. */
export function keepTabInside(root: Element, event: KeyboardEvent): void {
  const controls = focusables(root).filter((el) => el.getClientRects().length > 0);
  const [first, last] = [controls[0], controls.at(-1)];
  if (!first || !last) return;
  const active = document.activeElement;
  const leaving = !root.contains(active) || active === (event.shiftKey ? first : last);
  if (!leaving) return;
  event.preventDefault();
  (event.shiftKey ? last : first).focus();
}

/** A control as it can be found again after its page was drawn anew: its tag, its words, and its place among the controls. */
export interface ControlMark {
  tag: string;
  text: string;
  index: number;
}

/** Marks `control` under `root`, so that it can be found again once its page is back (a step inside a place). */
export function markControl(root: Element, control: Element): ControlMark | null {
  const index = focusables(root).indexOf(control as HTMLElement);
  if (index < 0) return null;
  return { tag: control.tagName, text: (control.textContent ?? '').trim(), index };
}

/** The control a mark names: the one with the same tag and words (the first, nearest its old place), else the one in its old place. */
export function findControl(root: Element, mark: ControlMark): HTMLElement | null {
  const all = focusables(root);
  const same = all
    .map((el, index) => ({ el, index }))
    .filter(({ el }) => el.tagName === mark.tag && (el.textContent ?? '').trim() === mark.text)
    .sort((a, b) => Math.abs(a.index - mark.index) - Math.abs(b.index - mark.index));
  return same[0]?.el ?? all[mark.index] ?? null;
}

/** A row of a list in a step of the word panel (Fix's rows, the Definitions to pick from), which ↑ and ↓ move between (popup-keys.ts). */
export const PANEL_ROW = '[data-panel-row]';

/**
 * A step of the word panel that lists rows, opened from the keyboard (F, or Enter on Fix's Definition row): focus starts
 * on its chosen row, else its first, once its rows are there (`ready`), so that Enter presses it and ↑ ↓ move on (Ane, 18 Dec: "all actions should be
 * possible to navigate intuitively with the keyboard").
 */
export function useRowsFromKeys(root: ElementRef, ready = true): void {
  useLayoutEffect(() => {
    if (!ready || lastInput() !== 'keyboard' || !root.current) return;
    const rows = [...root.current.querySelectorAll<HTMLElement>(PANEL_ROW)];
    (rows.find((row) => row.getAttribute('aria-pressed') === 'true') ?? rows[0])?.focus();
  }, [ready]);
}
