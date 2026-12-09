import { effect, untracked } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { startFetchAhead } from '../../../dictionary/fetch-ahead-page';
import { reader } from '../../actions';
import { joinParticleVerbAhead } from '../../particle-ahead';
import { language } from '../../state';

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
      }),
    [],
  );
}
