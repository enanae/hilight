/**
 * One file per language (word-lists.ts) for screens: a screen that asks draws again once a file arrives. Apart
 * from the files themselves, so that the language packs' workers, which read text and draw nothing, are built without
 * Preact.
 */
import { signal } from '@preact/signals';
import type { WordLists } from './word-lists';

export interface WatchedWordLists<T> {
  /** As the files' `ask`. */
  watch(language: string): T | null;
  /** Whether to wait for the language's file: it is neither read nor known to be out of reach. */
  waiting(language: string): boolean;
}

export function watchedWordLists<T>(files: WordLists<T>): WatchedWordLists<T> {
  const changes = signal(0);
  files.subscribe(() => changes.value++);
  return {
    watch(language) {
      void changes.value;
      return files.ask(language);
    },
    waiting(language) {
      void changes.value;
      return !files.settled(language) && !files.failed(language);
    },
  };
}
