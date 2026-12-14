import { effect, untracked } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { startFetchAhead } from '../../../dictionary/fetch-ahead-page';
import { reader } from '../../actions';
import { joinParticleVerbAhead } from '../../particle-ahead';
import { language, modal } from '../../state';

/** Definitions of the words on screen looked up ahead, so that a long press finds them cached (fetch-ahead.ts). */
export function useFetchAhead(): void {
  useEffect(
    () =>
      startFetchAhead({
        language: () => language.value,
        scroller: () => document.querySelector<HTMLElement>('.epub-scroller'),
        vertical: () => reader.vertical?.value === true,
        onChapter: (listener) =>
          effect(() => {
            void reader.book?.value;
            void reader.sectionIndex?.value;
            untracked(listener);
          }),
        onEntry: joinParticleVerbAhead,
        // While Sort is open, its own words are looked up ahead instead (sort-ahead.ts).
        yields: () => modal.peek() === 'sort',
        onYield: (listener) =>
          effect(() => {
            void modal.value;
            untracked(listener);
          }),
      }),
    [],
  );
}
