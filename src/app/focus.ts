/**
 * Keyboard focus for dialogs and side panels: what can take focus inside an
 * element, and handing focus back to the control that opened a dialog or
 * panel. Keeping Tab inside a dialog is left to the browser (Modal.tsx).
 */
import { useLayoutEffect } from 'preact/hooks';

type ElementRef = { readonly current: HTMLElement | null };

const FOCUSABLE = 'button, a[href], input, select, textarea, summary, [tabindex]:not([tabindex="-1"])';

/** The enabled controls under root, in Tab order (document order; positive tabindex is not used here). */
function focusables(root: Element): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
    (el) => !(el as HTMLButtonElement).disabled && !el.hidden && el.closest('[inert]') === null,
  );
}

/**
 * Where focus goes back to: the opener, or the overflow menu's button when
 * the opener was an item of that menu (the menu is closed by then).
 */
function returnTarget(opener: Element | null): HTMLElement | null {
  // Opened by a key while reading (nothing had focus): back to the text, so that Tab goes on word by word and Shift+Tab reaches the toolbar.
  if (!(opener instanceof HTMLElement) || !opener.isConnected || opener === document.body) return openText();
  if (opener.closest('.overflow-menu:not(.hl-popup-menu)')) return document.getElementById('btn-overflow');
  return opener;
}

/** The open book's text (the reader's scroller, which takes focus without being a Tab stop), or null with no book on screen. */
function openText(): HTMLElement | null {
  return document.querySelector<HTMLElement>('.reader-area.open .epub-scroller');
}

/**
 * Remembers what has focus now. The function returned gives focus back to
 * it if focus is then inside `root` or was lost with it.
 */
export function focusReturn(root: Element): () => void {
  const opener = document.activeElement;
  return () => {
    const active = document.activeElement;
    const lost = active === null || active === document.body || root.contains(active);
    const back = returnTarget(opener);
    if (lost && back) back.focus({ preventScroll: true });
  };
}

/**
 * While `open`: on opening, remember what had focus and focus the first
 * control under `root`; on closing, if focus was inside `root` or was lost
 * with it, return it to the opener.
 */
export function useFocusReturn(open: boolean, root: ElementRef): void {
  useLayoutEffect(() => {
    const el = root.current;
    if (!open || !el) return;
    const giveBack = focusReturn(el);
    focusables(el)[0]?.focus({ preventScroll: true });
    return giveBack;
  }, [open]);
}
