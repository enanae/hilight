/**
 * Turning the pages of the shown section: a screen at a time in text that scrolls, whole pages in vertical text
 * (vertical-pages.ts), and on into the section beside it past either end.
 */
import { stopGlide } from '../glide';
import { scrollAxis, smoothScroll } from './axis';
import type { OpenSection } from './open-section';
import { notePageTurn } from './page-turns';
import type { SectionMoves } from './section-moves';

/** How much of the screen just read stays on the next one, in px. */
const SCREEN_OVERLAP_PX = 40;
/** Scroll positions this close to an end count as at the end. */
const END_SLACK_PX = 5;

interface Options {
  open: OpenSection;
  /** How much of the screen's end is covered, in px. */
  coveredAtEnd?: (scroller: HTMLElement) => number;
  moves: Pick<SectionMoves, 'next' | 'step'>;
}

export interface Paging {
  forward(): Promise<void>;
  back(): Promise<void>;
}

export function createPaging({ open, coveredAtEnd, moves }: Options): Paging {
  const toNextSection = () => open.readOn(() => moves.next());
  const toPreviousSection = () => open.readOn(() => moves.step(-1));

  return {
    async forward() {
      notePageTurn();
      stopGlide();
      if (open.verticalPages) {
        if (!open.verticalPages.forward()) await toNextSection();
        return;
      }
      const scroller = open.screen?.scroller;
      const axis = scrollAxis(open.vertical.value);
      if (scroller && axis.offset(scroller) < axis.range(scroller) - END_SLACK_PX) {
        axis.scrollBy(scroller, axis.screen(scroller) - SCREEN_OVERLAP_PX - (coveredAtEnd?.(scroller) ?? 0), smoothScroll());
      } else {
        await toNextSection();
      }
    },

    async back() {
      notePageTurn();
      stopGlide();
      if (open.verticalPages) {
        if (!open.verticalPages.back()) await toPreviousSection();
        return;
      }
      const scroller = open.screen?.scroller;
      const axis = scrollAxis(open.vertical.value);
      if (scroller && axis.offset(scroller) > END_SLACK_PX) {
        axis.scrollBy(scroller, -(axis.screen(scroller) - SCREEN_OVERLAP_PX), smoothScroll());
      } else {
        await toPreviousSection();
      }
    },
  };
}
