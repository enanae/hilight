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
 * Where focus goes back to: the opener, or the footline's button when the
 * opener was a place on the desk (the desk is closed by then, its places gone).
 */
function returnTarget(opener: Element | null): HTMLElement | null {
  // A detached element still knows its detached parents: a place of the desk that closed is found by them.
  if (opener instanceof HTMLElement && opener.closest('#desk')) return document.querySelector<HTMLElement>('#footline .footline-row');
  // Opened by a key while reading (nothing had focus): back to the text, so that Tab opens the first word and Shift+Tab reaches the footline.
  if (!(opener instanceof HTMLElement) || !opener.isConnected || opener === document.body) return openText();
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
