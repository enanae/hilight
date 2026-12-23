import { effect, untracked } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { startFetchAhead } from '../../../dictionary/fetch-ahead-page';
import { reader } from '../../book-reader';
import { nextChapterWords } from '../../next-chapter-words';
import { joinParticleVerbAhead } from '../../particle-ahead';
import { vocabulary } from '../../../vocab/vocabulary';
import { language, modal } from '../../state';

/** Definitions of the words on screen looked up ahead, so that a long press finds them cached (fetch-ahead.ts). */
export function useFetchAhead(): void {
  useEffect(
    () =>
      startFetchAhead({
        language: () => language.value,
        scroller: () => document.querySelector<HTMLElement>('.epub-scroller'),
        spansOnScreen: () => reader.wordsOnScreen?.().map((word) => word.span) ?? [],
        onChapter: (listener) =>
          effect(() => {
            void reader.book?.value;
            void reader.sectionIndex?.value;
            untracked(listener);
          }),
        onEntry: joinParticleVerbAhead,
        // At a chapter's end, the next chapter's first words (next-chapter-words.ts).
        nextChapterWords: async () => {
          const book = reader.book?.peek();
          if (!book) return [];
          const lang = language.peek();
          return nextChapterWords(book, lang, reader.sectionIndex.peek(), (word) => vocabulary.level(lang, word));
        },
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
