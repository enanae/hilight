/** Starts and stops the whole pages that vertical text is shown in (vertical-pages.ts), as the shown text now runs. */
import type { OpenSection } from './open-section';
import type { PagePlace } from './page-place';
import { showsSpread } from './screen-shape';
import { startVerticalPages } from './vertical-pages';

interface Options {
  open: OpenSection;
  place: Pick<PagePlace, 'laidOut' | 'firstMarkedWord'>;
  /** The word in focus (an open word's panel). */
  inFocus?: () => HTMLElement | null;
  /** Another vertical page is shown. */
  onPage: () => void;
}

export interface VerticalLayout {
  /** Start or stop the whole pages of vertical text, as the shown text now runs. */
  apply(): void;
  /** The reading screen changed its shape or is shown again. */
  start(): void;
  stop(): void;
}

export function createVerticalLayout({ open, place, inFocus, onPage }: Options): VerticalLayout {
  function stop(): void {
    open.verticalPages?.stop();
    open.verticalPages = null;
  }

  /** Vertical text turns whole pages: one on a phone, two side by side on a wider screen. */
  function apply(): void {
    const screen = open.screen;
    // Pages are measured from the laid-out text: none while the page is hidden (or in jsdom); the next section's
    // layout starts them.
    if (!screen || !open.vertical.value || !place.laidOut()) return stop();
    open.verticalPages ??= startVerticalPages(screen.scroller, {
      root: () => open.screen?.host.shadowRoot ?? null,
      ...(inFocus && { inFocus }),
      words: () => open.words.spans,
      firstWord: place.firstMarkedWord,
      onPage,
      spread: showsSpread,
    });
  }

  const measure = () => open.verticalPages?.measure();

  return {
    apply,
    start() {
      if (open.verticalPages) return;
      apply();
      measure();
    },
    stop,
  };
}
