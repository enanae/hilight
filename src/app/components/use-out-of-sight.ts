/**
 * When a phone's keyboard opens, iOS Safari does not make the page shorter: it lays the keyboard over it. A field low on
 * the screen then lies behind the keyboard (a note in Practice), or Safari pushes the whole page up until the field
 * shows, and what stands above it leaves the screen (the words found by Vocabulary's search, 337 px; both seen in the
 * iPhone simulator, 26 Dec). So while the reader types, a place with such a field ends where the keyboard begins, and
 * the page is put back at its top. On its side a phone can still keep the first 16 px of the page above the screen,
 * with nothing scrolled that could be put back: the place then begins below them.
 */
import type { RefObject } from 'preact';
import { useEffect, useLayoutEffect, useState } from 'preact/hooks';
import { onVisibleAreaChange, visibleAreaOnScreen } from '../visible-area';

/** Safari's own bars come and go by less than this; a keyboard takes more. */
const LEAST_KEYBOARD_PX = 120;

/** What the reader cannot see of a place, in px, as the styles take it (vocab-bars.css, practice-definition.css). */
export type OutOfSight = {
  '--above-screen': string;
  '--behind-keyboard': string;
};

/** The parts of `place` above the screen and behind the keyboard while its field (a selector) is typed in; else null. */
export function useOutOfSight(place: RefObject<HTMLElement | null>, field: string, open: boolean): OutOfSight | null {
  const [hidden, setHidden] = useState<OutOfSight | null>(null);

  useEffect(() => {
    if (!open || !window.visualViewport) return setHidden(null);
    const measure = () => {
      const now = outOfSight(place.current, field);
      setHidden((before) => (isSame(before, now) ? before : now));
    };
    measure();
    return onVisibleAreaChange(measure);
  }, [place, field, open]);

  // Only once the place is drawn shorter is the field in sight without the page being pushed up.
  useLayoutEffect(() => {
    if (!hidden) return;
    const backToTop = () => {
      if (window.scrollY !== 0) window.scrollTo(0, 0);
    };
    document.activeElement?.scrollIntoView({ block: 'nearest' });
    backToTop();
    window.addEventListener('scroll', backToTop);
    return () => window.removeEventListener('scroll', backToTop);
  }, [hidden]);

  return hidden;
}

const isSame = (one: OutOfSight | null, other: OutOfSight | null): boolean =>
  one?.['--above-screen'] === other?.['--above-screen'] && one?.['--behind-keyboard'] === other?.['--behind-keyboard'];

function outOfSight(place: HTMLElement | null, field: string): OutOfSight | null {
  const app = document.getElementById('app');
  const zoomedIn = window.visualViewport!.scale > 1.01;
  if (!place || !app || zoomedIn || !document.activeElement?.matches(field)) return null;
  const seen = visibleAreaOnScreen();
  const seenHeight = seen.bottom - seen.top;
  // Counted from the app's top, which is above the screen while the page is pushed up.
  const { top, height } = app.getBoundingClientRect();
  if (height - seenHeight < LEAST_KEYBOARD_PX) return null;
  const { bottom } = place.getBoundingClientRect();
  const behind = Math.round(bottom - top - seen.top - seenHeight);
  return behind > 0 ? { '--above-screen': `${Math.round(seen.top)}px`, '--behind-keyboard': `${behind}px` } : null;
}
