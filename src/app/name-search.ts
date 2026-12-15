/** The search for names in a book (see names.ts), shared by Settings → Word corrections and the vocabulary panel. */
import { signal } from '@preact/signals';
import type { NameCandidate } from '../text/names';
import type { Book } from '../types';
import { suggestNames } from './names';

/** A search for names: not started, running, or done with its result and the names the reader said are not names. */
export type NameSearchState =
  | { kind: 'idle' }
  | { kind: 'running'; progress: number }
  | { kind: 'done'; names: NameCandidate[]; rejected: Set<string>; confirmed?: boolean };

/**
 * The last search, for one book in one language; kept for the session, so
 * that Settings and the vocabulary panel show the same search, and closing
 * either loses nothing. A search of another book or language replaces it.
 */
export const nameSearch = signal<{ book: Book; lang: string; state: NameSearchState } | null>(null);
let running: AbortController | null = null;

/** The search's state for this book and language; idle when the last search was of another. */
export function nameSearchOf(book: Book, lang: string): NameSearchState {
  const search = nameSearch.value;
  return search?.book === book && search.lang === lang ? search.state : { kind: 'idle' };
}

/** Start a search (stopping one that runs); its progress and result are in nameSearch. */
export function startNameSearch(book: Book, lang: string): void {
  running?.abort();
  const current = new AbortController();
  running = current;
  const set = (state: NameSearchState) => {
    if (!current.signal.aborted) nameSearch.value = { book, lang, state };
  };
  set({ kind: 'running', progress: 0 });
  suggestNames(book, lang, (progress) => set({ kind: 'running', progress }), current.signal)
    .then((names) => set({ kind: 'done', names, rejected: new Set() }))
    .catch(() => set({ kind: 'idle' }));
}

/** Stop a running search; it goes back to not started. */
export function stopNameSearch(): void {
  if (!running) return;
  const search = nameSearch.value;
  running.abort();
  running = null;
  if (search?.state.kind === 'running') nameSearch.value = { ...search, state: { kind: 'idle' } };
}

/** Remember that the reader said a suggested name is not one. */
export function rejectName(book: Book, lang: string, text: string): void {
  const state = nameSearchOf(book, lang);
  if (state.kind !== 'done') return;
  nameSearch.value = { book, lang, state: { ...state, rejected: new Set(state.rejected).add(text) } };
}

/** Take back "not a name" for a suggested name. */
export function acceptName(book: Book, lang: string, text: string): void {
  const state = nameSearchOf(book, lang);
  if (state.kind !== 'done' || !state.rejected.has(text)) return;
  const rejected = new Set(state.rejected);
  rejected.delete(text);
  nameSearch.value = { book, lang, state: { ...state, rejected } };
}

/** Remember that the search's names were all marked as names at once (Settings does that once, when it shows them). */
export function markNamesConfirmed(book: Book, lang: string): void {
  const state = nameSearchOf(book, lang);
  if (state.kind === 'done' && !state.confirmed) nameSearch.value = { book, lang, state: { ...state, confirmed: true } };
}
