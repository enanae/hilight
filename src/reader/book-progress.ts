/** How far through the book and through the shown section the reader is. */
import type { ReadonlySignal, Signal } from '@preact/signals-core';
import type { Book } from '../types';
import type { OpenSection } from './open-section';
import type { PagePlace } from './page-place';
import type { SectionMarking } from './section-marking';
import type { createSectionWordIndex } from './section-word-index';
import type { ShownPart } from './shown-part';
import { textFractionOf } from './text-fraction';
import { textProgress } from './text-lengths';

export interface BookProgressHost {
  open: OpenSection;
  book: ReadonlySignal<Book | null>;
  sectionIndex: ReadonlySignal<number>;
  busy: ReadonlySignal<boolean>;
  /** Characters of text per section, once measured. */
  lengths: ReadonlySignal<readonly number[] | null>;
  /** How far through the book the place is, 0 to 1; null until the sections are measured. Set here. */
  progress: Signal<number | null>;
  marker: SectionMarking;
  part: ShownPart;
  place: PagePlace;
  markedOffsets: ReturnType<typeof createSectionWordIndex>['markedOffsets'];
}

export function createBookProgress({ open, book, sectionIndex, busy, lengths, progress, marker, part, place, markedOffsets }: BookProgressHost) {
  function update(): void {
    const count = book.value?.sectionCount ?? 0;
    if (count === 0 || !lengths.value) {
      progress.value = null;
      return;
    }
    const fraction = inSection();
    progress.value = textProgress(lengths.value, sectionIndex.value, fraction) ?? Math.min(1, (sectionIndex.value + fraction) / count);
  }

  /** How far through the shown section the place is, by its text where that can be told (text-fraction.ts), else by the scroll. */
  function inSection(): number {
    const byText = open.screen && !marker.job() && !busy.value && !place.atSectionStart() && !place.atSectionEnd();
    return (byText ? textFractionOf(open.screen!.scroller, markedOffsets, () => place.firstVisibleWord(part.words().spans)) : null) ?? place.scrollFraction();
  }

  return { update, inSection };
}
