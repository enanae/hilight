/**
 * When a phone's keyboard opens, iOS Safari does not make the page shorter: it lays the keyboard over it. A field low on
 * the screen then lies behind the keyboard (a note in Practice), or Safari pushes the whole page up until the field
 * shows, and what stands above it leaves the screen (the words found by Vocabulary's search, 337 px; both seen in the
 * iPhone simulator, 26 Dec). So while the reader types, a place with such a field ends where the keyboard begins, and
 * the page is put back at its top.
 */
import type { RefObject } from 'preact';
import { useEffect, useLayoutEffect, useState } from 'preact/hooks';

/** Safari's own bars come and go by less than this; a keyboard takes more. */
const LEAST_KEYBOARD_PX = 120;

/** How much of `place` lies behind the keyboard while its field (a selector) is typed in, in px; 0 when none of it does. */
export function usePartBehindKeyboard(place: RefObject<HTMLElement | null>, field: string, open: boolean): number {
  const [behind, setBehind] = useState(0);

  useEffect(() => {
    const view = window.visualViewport;
    if (!open || !view) return setBehind(0);
    const measure = () => setBehind(partBehindKeyboard(place.current, field, view));
    measure();
    view.addEventListener('resize', measure);
    return () => view.removeEventListener('resize', measure);
  }, [place, field, open]);

  // Only once the place is drawn shorter is the field in sight without the page being pushed up.
  useLayoutEffect(() => {
    if (behind === 0) return;
    const backToTop = () => {
      if (window.scrollY !== 0) window.scrollTo(0, 0);
    };
    document.activeElement?.scrollIntoView({ block: 'nearest' });
    backToTop();
    window.addEventListener('scroll', backToTop);
    return () => window.removeEventListener('scroll', backToTop);
  }, [behind]);

  return behind;
}

function partBehindKeyboard(place: HTMLElement | null, field: string, view: VisualViewport): number {
  const app = document.getElementById('app');
  const zoomedIn = view.scale > 1.01;
  if (!place || !app || zoomedIn || !document.activeElement?.matches(field)) return 0;
  // Counted from the app's top, which is above the screen while the page is pushed up.
  const { top, height } = app.getBoundingClientRect();
  if (height - view.height < LEAST_KEYBOARD_PX) return 0;
  return Math.max(0, Math.round(place.getBoundingClientRect().bottom - top - view.height));
}
