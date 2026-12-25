import { effect } from '@preact/signals';
import type { RefObject } from 'preact';
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import { lastInput } from '../../input-modality';
import { phrase } from '../../phrase-selection';
import { definition } from '../../state';

/** The element with focus, looked for inside shadow roots too (the book's text is in one); null for the page itself. */
export function focusedElement(): HTMLElement | null {
  let active = document.activeElement;
  while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
  return active instanceof HTMLElement && active !== document.body ? active : null;
}

/**
 * Focus for the word panel, a word's or a phrase's: it takes focus when opened from the keyboard (or when it had focus
 * and moved to another word or phrase), and gives it back to what had it when it closes. Returns whether focus was last
 * inside the panel; that stays set when the focused control is removed, so that the panel can take focus back.
 */
export function usePopupFocus(element: RefObject<HTMLElement | null>, anchor: DOMRect | undefined): RefObject<boolean> {
  /** What had focus when the popup opened. */
  const opener = useRef<HTMLElement | null>(null);
  /** Whether the panel had focus as its word or phrase changed, or went; null when nothing changed since it was drawn. */
  const hadFocus = useRef<boolean | null>(null);
  const focusInside = useRef(false);

  // Once the change is drawn. Between a word and the phrase around it neither is open for a moment, which is no closing.
  useLayoutEffect(() => {
    const had = hadFocus.current;
    hadFocus.current = null;
    if (had === null) return;
    if (anchor) {
      // The popup takes focus only when opened from the keyboard.
      if (had || lastInput() === 'keyboard') element.current?.focus({ preventScroll: true });
      return;
    }
    // Not from what took focus meanwhile (Vocabulary, opened from the panel).
    if (had && focusedElement() === null && opener.current?.isConnected) opener.current.focus({ preventScroll: true });
    opener.current = null;
    focusInside.current = false;
  }, [anchor]);

  useEffect(() => {
    const onFocusIn = (event: FocusEvent) => {
      focusInside.current = element.current !== null && event.composedPath().includes(element.current);
    };
    window.addEventListener('focusin', onFocusIn, true);
    // Runs as soon as the popup opens, moves or closes, before it is drawn or removed.
    let shown: DOMRect | null = null;
    const stop = effect(() => {
      const next = definition.value?.anchor ?? phrase.value?.anchorRect ?? null;
      if (next === shown) return;
      const active = focusedElement();
      const inside = active !== null && element.current !== null && element.current.contains(active);
      if (!inside && shown === null && hadFocus.current === null) opener.current = active;
      hadFocus.current ||= inside;
      shown = next;
    });
    return () => {
      stop();
      window.removeEventListener('focusin', onFocusIn, true);
    };
  }, []);

  return focusInside;
}
