/**
 * Keyboard focus for dialogs and side panels: what can take focus inside an
 * element, keeping Tab inside a modal dialog, and handing focus back to the
 * control that opened a dialog or panel.
 */
import { useLayoutEffect, useRef } from 'preact/hooks';

type ElementRef = { readonly current: HTMLElement | null };

const FOCUSABLE = 'button, a[href], input, select, textarea, summary, [tabindex]:not([tabindex="-1"])';

/** The enabled controls under root, in Tab order (document order; positive tabindex is not used here). */
export function focusables(root: Element): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
    (el) => !(el as HTMLButtonElement).disabled && !el.hidden && el.closest('[inert]') === null,
  );
}

/** Tab on the last control goes to the first, Shift+Tab on the first to the last. */
export function keepTabInside(event: KeyboardEvent, root: Element): void {
  if (event.key !== 'Tab') return;
  const controls = focusables(root);
  const first = controls[0];
  const last = controls.at(-1);
  if (!first || !last) return event.preventDefault();
  const active = document.activeElement;
  if (event.shiftKey && (active === first || !root.contains(active))) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && (active === last || !root.contains(active))) {
    event.preventDefault();
    first.focus();
  }
}

/**
 * Where focus goes back to: the opener, or the overflow menu's button when
 * the opener was an item of that menu (the menu is closed by then).
 */
function returnTarget(opener: Element | null): HTMLElement | null {
  if (!(opener instanceof HTMLElement) || !opener.isConnected || opener === document.body) return null;
  if (opener.closest('.overflow-menu')) return document.getElementById('btn-overflow');
  return opener;
}

/**
 * While `open`: on opening, remember what had focus and focus `first` (or
 * the first control under `root`); on closing, if focus was inside `root`
 * or was lost with it, return it to the opener.
 */
export function useFocusReturn(open: boolean, root: ElementRef, first?: ElementRef): void {
  const opener = useRef<Element | null>(null);
  useLayoutEffect(() => {
    const el = root.current;
    if (!open || !el) return;
    opener.current = document.activeElement;
    const target = first?.current ?? focusables(el)[0];
    target?.focus({ preventScroll: true });
    return () => {
      const active = document.activeElement;
      const lost = active === null || active === document.body || el.contains(active);
      const back = returnTarget(opener.current);
      opener.current = null;
      if (lost && back) back.focus({ preventScroll: true });
    };
  }, [open]);
}
