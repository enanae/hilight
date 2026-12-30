/**
 * What Vocabulary opens on: where the reader left the list, the word looked at last, or a word or phrase pointed at in
 * the book (the seek), whose page may be asked for too.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { SavedPhrase } from '../../../phrases/store';
import type { Book } from '../../../types';
import { lastLooked, panel, vocabularySeek } from '../../state';
import { PAGE, type ListPosition } from './list-position';
import { neverMarked } from './never-marked';
import type { ListChoices } from './use-list-choices';
import type { useWordPageStack } from './use-word-page-stack';

export type SoughtWord = ReturnType<typeof useSoughtWord>;

export function useSoughtWord(
  { open, book, lang }: { open: boolean; book: Book | null; lang: string },
  { kind, setKind, setSearch, setFilter }: ListChoices,
  { setLimit, setGoingTo, setFocused, listScroll, returningTo, seekedOnOpening, seeking, seekMarks, wasOpen }: ListPosition,
  { entries, setEntry, setEntries, openOver }: ReturnType<typeof useWordPageStack>,
  refilter: (change: () => void) => void,
) {
  // A phrase opened from the list (VT9): its id, shown in the same sheet as a word.
  const [openPhraseId, setOpenPhraseId] = useState<string | null>(null);
  /**
   * On opening, and when the book or language changes while open: clear the search, close any word, and go to the word
   * looked at last, with no word panel open (VT7). Run before the first picture (use-list-scroll.ts): a picture
   * later, the list was seen at its top and then somewhere else (30 Dec 2026).
   */
  const beginAtLastWord = () => {
    if (!open) return;
    setSearch('');
    // Going back to where the reader left the list keeps the rows that were shown then.
    if (returningTo.current === null) setLimit(PAGE);
    // Opened at a word or a phrase (the seek, acted on before this first paint): that stays as the seek set it.
    if (seekedOnOpening.current) return void (seekedOnOpening.current = false);
    setOpenPhraseId(null);
    phraseFromBook.current = false;
    setFocused(null);
    setEntries([]);
    setShownPhrase(null);
    // Opened again where the reader left the list (the layout effect below): no word to go to.
    if (returningTo.current !== null) return setGoingTo(null);
    // Only a saved word: one never marked sits behind the Unknown filter, so the list opens at its top (R19 Q2).
    const last = lastLooked.peek();
    setGoingTo(last?.language === lang && !neverMarked(lang, last.word) ? last.word : null);
  };
  // A word pointed at in the book (story W5): the word list, cleared of a search that would hide it, finds its row.
  const seek = vocabularySeek.value;
  const [shownPhrase, setShownPhrase] = useState<string | null>(null);
  // The phrase pointed at comes on screen once its list is shown.
  useEffect(() => {
    if (!open || shownPhrase === null) return;
    const row = [...(listScroll.current?.querySelectorAll<HTMLElement>('.vb-item') ?? [])].find((r) => r.dataset.id === shownPhrase);
    row?.scrollIntoView?.({ block: 'center' });
  }, [open, shownPhrase, kind]);
  /** The word's page was opened from a computer's word card (WP12), and has not been left since. */
  const openedFromCard = useRef(false);
  /** The open phrase's page was opened from the book's phrase panel: Back goes back to the book. */
  const phraseFromBook = useRef(false);
  /** A phrase not saved yet, opened on its page from the phrase panel: saved once a level is picked there. */
  const [unsavedPhrase, setUnsavedPhrase] = useState<SavedPhrase | null>(null);
  const closePhrasePage = () => {
    if (phraseFromBook.current) {
      phraseFromBook.current = false;
      panel.value = null;
    }
    setOpenPhraseId(null);
  };
  // Back on the list, the next word opened is the list's. Not in the render the seek acted in, before the first paint:
  // its page is not yet in that render's entries.
  const justSought = useRef(false);
  useEffect(() => {
    const seeking = justSought.current;
    justSought.current = false;
    if (entries.length === 0 && !seeking) openedFromCard.current = false;
  }, [entries.length]);
  // The seek last acted on: a seek set just before the panel opens (openVocabularyAt) is acted on once it is open.
  // Before the first paint: a word's page asked for comes up as the page, never the list first and then the page
  // (Open in Vocabulary, frame by frame, 10 Dec: the list rose, stood for a moment, then turned into the page).
  const sought = useRef<typeof seek>(null);
  useLayoutEffect(() => {
    if (!open || !seek || seek.language !== lang || sought.current === seek) return;
    sought.current = seek;
    seekedOnOpening.current = !wasOpen.current;
    justSought.current = true;
    setEntries([]);
    setFocused(null);
    if (seek.phraseId) {
      refilter(() => {
        setKind('phrases');
        setFilter('all');
        setSearch('');
      });
      setShownPhrase(seek.phraseId);
      // The phrase panel's Open in Vocabulary opens the phrase's own page, as a word's does (Ane, 10 Dec); Back goes
      // back to the book.
      phraseFromBook.current = seek.page === true;
      setUnsavedPhrase(seek.phraseRow ?? null);
      setOpenPhraseId(seek.page ? seek.phraseId : null);
      return;
    }
    setShownPhrase(null);
    setOpenPhraseId(null);
    phraseFromBook.current = false;
    setKind('words');
    setSearch('');
    seeking.current = seek.word;
    seekMarks.current = seek.marking === true;
    returningTo.current = null;
    setGoingTo(seek.word);
    // A tap on a word outside the book opens its page too (R18 Q5).
    if (seek.page && seek.cameFrom) {
      // A word linked from the family or history of the word studied in the word panel: Back goes to that word first.
      openOver(seek.cameFrom, seek.word);
    } else if (seek.page) setEntry(seek.word);
    openedFromCard.current = seek.fromCard === true;
  }, [seek, open]);

  // Another book's or language's level filter could leave the new list looking empty. Not on mounting:
  // the panel is fetched when first opened, perhaps by a count in the bottom bar that set the filter.
  const shownFor = useRef({ book, lang });
  useEffect(() => {
    if (shownFor.current.book === book && shownFor.current.lang === lang) return;
    shownFor.current = { book, lang };
    setFilter('all');
  }, [book, lang]);

  // A page asked for and not drawn yet: a word's or a phrase's, from wherever it was pressed.
  const pageComing = open && seek !== null && seek.page === true && seek.language === lang && sought.current !== seek;
  // A word's page opened from the word panel (the seek about to be acted on, or acted on and not yet left) covers the
  // list: the list is not worked out until the reader goes back to it, so the page comes up without waiting for it
  // (Open in Vocabulary, frame by frame, 10 Dec: the list took most of the press's first frame).
  const cardPageComing = pageComing && seek.fromCard === true;
  // A word's or a phrase's page is what the panel shows, over the list or beside it.
  const pageAsked = entries.length > 0 || openPhraseId !== null;
  return { beginAtLastWord, openPhraseId, pageAsked, setOpenPhraseId, shownPhrase, setShownPhrase, unsavedPhrase, openedFromCard, phraseFromBook, closePhrasePage, pageComing, cardPageComing };
}
