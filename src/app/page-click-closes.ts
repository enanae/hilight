/**
 * A click on the book's page closes the place open beside it (Ane, 27 Dec 2026, about Settings on a laptop), and does
 * nothing else: the word under the pointer keeps its level, and a click beside the text does not turn the page.
 * Settings, Help, the Reading log and Backups close this way, as their Close button closes them. Contents and
 * Vocabulary stay open, since they are used together with the page, and so do Practice and Sort, where a stray click
 * would end a round.
 */
import { useLayoutEffect } from 'preact/hooks';
import { LONG_PRESS_MS, TAP_SLOP } from '../reader/long-press';
import { columnPlace } from './components/frame/frame-place';
import { closeDialog, modal } from './state';

const PAGE = '.epub-scroller';

/** The places a reader only looks at. */
const CLOSED_BY_THE_PAGE: ReadonlySet<typeof modal.value> = new Set(['settings', 'help', 'diary', 'copies'] as const);

const isOnPage = (event: Event): boolean => event.composedPath().some((element) => element instanceof Element && element.matches(PAGE));

/** Whether a click ends a short press that stayed in place: a drag picks a phrase, and holding a word shows its definition. */
const isPlainClick = (down: PointerEvent, click: MouseEvent): boolean =>
  click.timeStamp - down.timeStamp < LONG_PRESS_MS && Math.hypot(click.clientX - down.clientX, click.clientY - down.clientY) < TAP_SLOP;

/** Used by the reading screen (ReaderArea.tsx), so that the start page does not load it. */
export function usePageClickCloses(): void {
  const active = columnPlace.value !== null && CLOSED_BY_THE_PAGE.has(modal.value);
  // A layout effect, so that a click made before the browser has drawn the place counts too.
  useLayoutEffect(() => {
    if (!active) return;
    let down: PointerEvent | null = null;
    const onPointerDown = (event: PointerEvent) => void (down = isOnPage(event) ? event : null);
    const onClick = (event: MouseEvent) => {
      const press = down;
      down = null;
      if (!press || !isOnPage(event) || !isPlainClick(press, event)) return;
      // Taken before the page hears of it (gestures.ts).
      event.preventDefault();
      event.stopPropagation();
      closeDialog();
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('click', onClick, true);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('click', onClick, true);
    };
  }, [active]);
}
