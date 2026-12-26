/**
 * Vocabulary's search sits low on a phone, for the thumb. When its keyboard opens, iOS Safari does not make the page
 * shorter: it pushes the whole page up until the field shows, and the top of the list, with the words found, is off
 * the screen (seen in the iPhone simulator, 26 Dec: 337 px). So while the reader types in the search, the panel's
 * contents end where the keyboard begins, and the page is put back at its top.
 */
import type { RefObject } from 'preact';
import { useEffect, useLayoutEffect, useState } from 'preact/hooks';

/** Safari's own bars come and go by less than this; a keyboard takes more. */
const LEAST_KEYBOARD_PX = 120;

/** How much of the panel lies behind the keyboard while its search is typed in, in px; 0 when none of it does. */
export function usePartBehindKeyboard(panel: RefObject<HTMLElement | null>, open: boolean): number {
  const [behind, setBehind] = useState(0);

  useEffect(() => {
    const view = window.visualViewport;
    if (!open || !view) return setBehind(0);
    const measure = () => setBehind(partBehindKeyboard(panel.current, view));
    measure();
    view.addEventListener('resize', measure);
    return () => view.removeEventListener('resize', measure);
  }, [panel, open]);

  // Only once the panel is drawn shorter is the field in sight without the page being pushed up.
  useLayoutEffect(() => {
    if (behind === 0) return;
    const backToTop = () => {
      if (window.scrollY !== 0) window.scrollTo(0, 0);
    };
    backToTop();
    window.addEventListener('scroll', backToTop);
    return () => window.removeEventListener('scroll', backToTop);
  }, [behind]);

  return behind;
}

function partBehindKeyboard(panel: HTMLElement | null, view: VisualViewport): number {
  const app = document.getElementById('app');
  const zoomedIn = view.scale > 1.01;
  if (!panel || !app || zoomedIn || !document.activeElement?.matches('.vocab-search')) return 0;
  // Counted from the app's top, which is above the screen while the page is pushed up.
  const { top, height } = app.getBoundingClientRect();
  if (height - view.height < LEAST_KEYBOARD_PX) return 0;
  return Math.max(0, Math.round(panel.getBoundingClientRect().bottom - top - view.height));
}
