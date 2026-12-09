/**
 * Fetches the reading app (reading-part.tsx) once, and holds it for App.tsx to draw. main.tsx asks for it at once when
 * a book was open last time, and right after the start page is drawn otherwise.
 */
import { signal } from '@preact/signals';
import { showError } from './state';

type ReadingPart = typeof import('./reading-part');

/** The reading app once it has arrived. */
export const readingPart = signal<ReadingPart | null>(null);

let pending: Promise<ReadingPart> | null = null;

/** The reading app, fetched the first time; a failed fetch says so and is tried again on the next call. */
export function loadReadingPart(): Promise<ReadingPart> {
  pending ??= import('./reading-part').then(
    (loaded) => {
      readingPart.value = loaded;
      return loaded;
    },
    (error: unknown) => {
      pending = null;
      showError('Could not load the reader. Check your internet connection and reload the page.');
      throw error;
    },
  );
  return pending;
}
