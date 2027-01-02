/** What Vocabulary's list shows, as the reader chose it: words or phrases, a level, an order, a search, one of their lists. */
import { useEffect, useState } from 'preact/hooks';
import type { Level } from '../../../types';
import type { ListOrder } from '../../../vocab/list-view';
import { listsVersion, wordLists } from '../../../vocab/word-lists';
import { vocabFilter } from '../../state';
import type { Filter } from './empty-list';
import type { MarkedFilter } from './marked-filter';

export type ListKind = 'words' | 'phrases';
export type ListChoices = ReturnType<typeof useListChoices>;

export function useListChoices(lang: string, bookOpen: boolean, open: boolean) {
  // Words or saved phrases (the title row's pick-one); phrases are never counted with words.
  const [kind, setKind] = useState<ListKind>('words');
  const [search, setSearch] = useState('');
  // In state.ts, so that the bottom bar's counts can open the panel filtered.
  const filter = vocabFilter.value;
  // The ignored words in place of the list, until a level is chosen or Vocabulary is closed.
  const [ignoredAsked, setIgnoredAsked] = useState(false);
  const setFilter = (value: Filter) => {
    setIgnoredAsked(false);
    vocabFilter.value = value;
  };
  useEffect(() => setIgnoredAsked(false), [open, lang]);
  // Recent by default (VT3); a choice is kept across closing and reopening: the panel stays mounted.
  const [chosenOrder, setOrder] = useState<ListOrder>('recent');
  // Who marked the words (KW12): the reader, or the app in one of its ways; null shows them all.
  const [markedFilter, setMarkedFilter] = useState<MarkedFilter | null>(null);
  // Words with notes only (R16 V3), from the ⋯ menu.
  const [notesOnly, setNotesOnly] = useState(false);
  // One of the reader's lists (TP3), from the Lists button beside the level row: its id, or null for every word.
  const [listShown, setListShown] = useState<string | null>(null);
  // Renaming or deleting the list shown, from ⋯ (TP1).
  const [listEdit, setListEdit] = useState<'rename' | 'delete' | null>(null);
  // The ignored words stand in place of the list, so nothing that narrows the list stays chosen beside them.
  const showIgnored = () => {
    setFilter('all');
    setMarkedFilter(null);
    setNotesOnly(false);
    setListShown(null);
    setListEdit(null);
    setIgnoredAsked(true);
  };
  void listsVersion.value;
  const readerLists = wordLists(lang);
  const shownList = listShown === null ? null : (readerLists.find((list) => list.id === listShown) ?? null);
  const showingPhrases = kind === 'phrases';
  const showingIgnored = ignoredAsked && !showingPhrases;
  // With a book open, the words at this level are listed from all the reader's books, not only the open one. Only until
  // another level is picked or Vocabulary is closed: the list is the open book's again.
  const [everyBookAt, setEveryBookAt] = useState<Level | null>(null);
  useEffect(() => setEveryBookAt(null), [filter, lang, kind, bookOpen, open]);
  const everyBook = bookOpen && !showingPhrases && filter !== 'all' && filter === everyBookAt;
  const setEveryBook = (every: boolean) => setEveryBookAt(every && filter !== 'all' ? filter : null);
  /** The list holds the open book's words. */
  const bookMode = bookOpen && !everyBook;
  const order: ListOrder = chosenOrder === 'frequent' && (!bookMode || showingPhrases) ? 'recent' : chosenOrder;
  // In A to Z, what is typed is where the list goes, as in a dictionary: the whole list stays, at the first word that
  // starts with it (back-after-a-break round, letter jump 2D, 9 Dec: 102 simulated readers, best average rank; a
  // flick through 20,000 words went from "a" to "aco", R22 mats-6). The other orders still filter.
  const jumping = order === 'az' && !showingPhrases && search.trim() !== '';
  return {
    kind, setKind, showingPhrases, showingIgnored, showIgnored, bookMode, everyBook, setEveryBook, search, setSearch, filter, setFilter, chosenOrder, setOrder, order, jumping,
    markedFilter, setMarkedFilter, notesOnly, setNotesOnly, readerLists, shownList, setListShown, listEdit, setListEdit,
  };
}
