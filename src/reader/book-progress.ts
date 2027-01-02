/** How far through the book and through the shown section the reader is. */
import type { OpenSection } from './open-section';
import type { PagePlace } from './page-place';
import type { createSectionWordIndex } from './section-word-index';
import { textFractionOf } from './text-fraction';
import { textProgress } from './text-lengths';

export interface BookProgressHost {
  open: OpenSection;
  place: PagePlace;
  markedOffsets: ReturnType<typeof createSectionWordIndex>['markedOffsets'];
}

export function createBookProgress({ open, place, markedOffsets }: BookProgressHost) {
  function update(): void {
    const count = open.book.value?.sectionCount ?? 0;
    if (count === 0 || !open.sectionLengths.value) {
      open.progress.value = null;
      return;
    }
    const fraction = inSection();
    open.progress.value = textProgress(open.sectionLengths.value, open.sectionIndex.value, fraction) ?? Math.min(1, (open.sectionIndex.value + fraction) / count);
  }

  /** How far through the shown section the place is, by its text where that can be told (text-fraction.ts), else by the scroll. */
  function inSection(): number {
    const byText = open.screen && !open.marking.peek() && !open.busy.value && !place.atSectionStart() && !place.atSectionEnd();
    return (byText ? textFractionOf(open.screen!.scroller, markedOffsets, place.firstMarkedWord) : null) ?? place.scrollFraction();
  }

  return { update, inSection };
}
