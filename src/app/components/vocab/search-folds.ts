import { useEffect, useMemo } from 'preact/hooks';
import { whenIdle } from '../../../browser-turns';
import { searchFold } from '../../../text/word-key';
import type { WordGroup } from '../../../vocab/groups';

/** How many rows' words are folded for the search in one idle moment (see useSearchFolds). */
const FOLD_STEP = 400;

/** A row's words: its key (the dictionary form) first, then the words joined under it. */
export const rowWords = (group: WordGroup): string[] => [group.key, ...group.words.map((w) => w.word)];

export interface SearchFolds {
  /** A word by the search fold. */
  foldOf: (word: string) => string;
  /** Each word of a row by the search fold. */
  foldsOfRow: (group: WordGroup) => string[];
}

/**
 * Each word by the search fold, worked out once and kept for the language (a row's forms change as dictionary forms
 * arrive, its words do not), not again at each key typed: a few hundred at a time while the page is idle once the
 * list is shown, so that the first key typed finds them ready.
 */
export function useSearchFolds(open: boolean, lang: string, groups: readonly WordGroup[]): SearchFolds {
  const folds = useMemo(() => new Map<string, string>(), [lang]);
  const foldOf = (word: string) => {
    let folded = folds.get(word);
    if (folded === undefined) folds.set(word, (folded = searchFold(word, lang)));
    return folded;
  };
  const rowFolds = useMemo(() => new WeakMap<WordGroup, string[]>(), [folds]);
  const foldsOfRow = (group: WordGroup) => {
    let folded = rowFolds.get(group);
    if (!folded) rowFolds.set(group, (folded = rowWords(group).map(foldOf)));
    return folded;
  };
  useEffect(() => {
    if (!open) return;
    let live = true;
    void (async () => {
      for (let start = 0; live && start < groups.length; start += FOLD_STEP) {
        await whenIdle();
        if (live) groups.slice(start, start + FOLD_STEP).forEach(foldsOfRow);
      }
    })();
    return () => void (live = false);
  }, [open, groups, folds]);
  return { foldOf, foldsOfRow };
}

export interface RowSearch {
  /** The word typed, as a word (normalizeWord), and by the search fold. */
  query: string;
  foldedQuery: string;
  /** The row whose level the typed word shows, when it is a form joined under another word, else null. */
  queryKey: string | null;
  /** The text typed, as searched for in notes ('' when notes are not searched). */
  noteQuery: string;
  /** A to Z goes to what is typed instead of filtering. */
  jumping: boolean;
  foldsOfRow: (group: WordGroup) => string[];
  noteMatches: (word: string) => boolean;
  /** Whether the row is found by the definition shown beside it, or by how it is read (use-search-details.ts). */
  detailsMatch: (group: WordGroup) => boolean;
}

/** Whether the row is found by its forms: a word typed in full finds the row of the word whose level it shows (R22 hana-1). */
const byForm = (search: RowSearch, group: WordGroup) => search.queryKey !== null && search.queryKey !== search.query && group.key === search.queryKey;

/** Whether the row stays in the list for what is typed: by its spelling, by a form, by its definition or reading, or by its note. */
export function matchesText(search: RowSearch, group: WordGroup): boolean {
  const { jumping, query, noteQuery, foldedQuery } = search;
  return (
    jumping ||
    (!query && !noteQuery) ||
    (query !== '' && (byForm(search, group) || search.foldsOfRow(group).some((folded) => folded.includes(foldedQuery)))) ||
    search.detailsMatch(group) ||
    (noteQuery !== '' && rowWords(group).some(search.noteMatches))
  );
}

/**
 * The rows found by their own spelling come first: the same word (0), then those starting with it (1), then the rest (2)
 * (R21); then those found by their definition or reading (3), above the words met in a sentence that holds the text.
 */
export function spellingRank(search: RowSearch, group: WordGroup): number | undefined {
  const { jumping, query, foldedQuery } = search;
  if (jumping) return undefined;
  const byDetails = search.detailsMatch(group) ? 3 : undefined;
  if (query === '' || foldedQuery === '') return byDetails;
  let best: number | undefined = byForm(search, group) ? 0 : undefined;
  for (const folded of search.foldsOfRow(group)) {
    const rank = folded === foldedQuery ? 0 : folded.startsWith(foldedQuery) ? 1 : folded.includes(foldedQuery) ? 2 : undefined;
    if (rank !== undefined && (best === undefined || rank < best)) best = rank;
  }
  return best ?? byDetails;
}
