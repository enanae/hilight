/**
 * Vocabulary (stories VT1 to VT16): the reader's words, those of the open book or all saved when none is open, by
 * dictionary form. Two surfaces: a top bar and a bottom bar that stay put on the desk tone, and the list between them
 * on paper, which alone scrolls (VT16). The top bar holds the title with Words / Phrases, the search with Choose, the
 * share of the book's text known, and the order (Recent, Most frequent, A to Z); the bottom bar the level row and Close.
 */
import { EmptyPage, type EmptyDrawing } from './EmptyPage';
import { PlacedMessage } from './PlacedMessage';
import { ReasonLine } from './ReasonLine';
import { useBookScan, type Scan } from './vocab/use-book-scan';
import { useLemmas } from './vocab/use-lemmas';
import { useSavedPhrases } from './vocab/use-saved-phrases';
import { groupLevel, useShownRows } from './vocab/use-shown-rows';
import { percentText } from '../percent';
import { LiveRegion } from './LiveRegion';
import type { JSX } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { useFocusedRowDrawn, useHeldRows } from './vocab/use-held-rows';
import { smoothScroll } from '../../reader/axis';
import { normalizeWord } from '../../text/tokenizer';
import { displayLevel } from '../../levels/config';
import { KNOWN, UNKNOWN, type Book, type Level, type WordLevel } from '../../types';
import { wordsInSentencesWith } from '../../vocab/book-scan';
import { searchFold, wordKeyOf } from '../../text/word-key';
import type { WordGroup } from '../../vocab/groups';
import { useAllGroups } from './vocab/use-all-groups';
import { matchesText, spellingRank, useSearchFolds, type RowSearch } from './vocab/search-folds';
import { giveLevel, ignoreRows } from '../choose-words';
import { ReviewSheet } from './vocab/ReviewSheet';
import { knownShare, type Coverage } from '../../vocab/coverage';
import { useCoverageOf } from '../book-coverage';
import { titleOf } from '../book-titles';
import { listView, type ListOrder } from '../../vocab/list-view';
import { countByHow, type DayPart } from '../../vocab/recent';
import { dayName, dayOf } from '../../diary/sittings';
import { bookIdOf, sittings } from '../diary';
import { chapterNamer } from '../chapter-names';
import { bookReading } from '../book-reading';
import { measuredChapters } from '../chapter-place';
import { openStory } from '../story-range';
import { formatCount } from '../format';
import { shownLevels } from '../level-order';
import { useListKeys } from './vocab/use-list-keys';
import { Icon, type IconName } from './Icon';
import { ActionMenu, type MenuAction } from './ActionMenu';
import { PanelResizer } from './PanelResizer';
import { VOCAB_WORD_PLACE } from '../panel-width';
import { FrameLastRow } from './frame/FrameParts';
import { useBackCloses } from '../back-closes';
import { vocabulary } from '../../vocab/vocabulary';
import { reader } from '../actions';
import { openInBook, type Place } from './vocab/open-in-book';
import { useDayStacks } from './vocab/use-day-stacks';
import { useShelfBook } from './vocab/use-shelf-book';
import { correctionsOf, openCorrectionSettings, removeName } from '../corrections';
import { useFocusReturn } from '../focus';
import { useComesInFirstTime } from '../comes-in';
import { canSuggestNames, suggestsNames } from '../names';
import { notForMe, notForMeVersion, setNotForMe } from '../../vocab/not-for-me';
import { nameSearchOf, startNameSearch } from '../name-search';
import { language, languageName, lastLooked, levels, panel, vocabularySeek, sayInPlace, showError, vocabFilter, vocabularyVersion, bookSplitting } from '../state';
import { hasFamilies } from '../../families/families';
import { FamilyTree, useFamiliesLoad } from './vocab/FamilyTree';
import { WordSheet } from './vocab/WordSheet';
import { useWordPageStack } from './vocab/use-word-page-stack';
import { PhraseView } from './vocab/PhraseView';
import { usePhraseForms } from './vocab/use-phrase-forms';
import { useCompactBar } from './vocab/use-fold';
import { useFoldingBars } from './vocab/use-folding-bars';
import { BARS_BESIDE_LIST, PHONE_UPRIGHT, SIDE_BY_SIDE, useMediaQuery } from '../use-media';
import { say } from '../announce';
import { levelSet } from '../../sound/feedback';
import { LevelFilter } from './vocab/LevelFilter';
import { ListEditLine, ListFilter } from './vocab/ListFilter';
import { deleteList, listsVersion, renameList, wordLists } from '../../vocab/word-lists';
import { levelTotal } from './vocab/LevelTotal';
import { ListNotices } from './vocab/ListNotices';
import { ChooseBar, KindRow, SearchField } from './vocab/TopBars';
import { namesOf, savedWordCount } from '../../vocab/word-count';
import type { PickOneOption } from './PickOne';
import { markedByVersion, wordsMarkedByHow, type MarkedHow } from '../../vocab/marked-by';
import { KnownNote, sortUnknown, unknownMetIn } from './vocab/KnownNote';
import { openBookBegan } from '../book-words';
import { dateSaid } from '../../diary/then-levels';
import { KnownTextShare } from './vocab/KnownTextShare';
import { stripOf } from '../chapter-strip';
import { PanelTapHint } from './vocab/PanelTapHint';
import { WordList, type RowProps } from './vocab/WordList';
import { PhraseList } from './vocab/PhraseList';
import { phraseStore, type SavedPhrase } from '../../phrases/store';
import { loadNotes, notes } from '../../notes/notes';
import { notesVersion } from '../../notes/store';
import { howToMarkAWord } from '../gesture-scheme';
import { lastInput, pointsWithMouse } from '../input-modality';
import { withBookText } from './BookText';

/** The key of the message about the whole list (round A): an Undo after changing many words, at the top of the list. */
export const ALL_ROWS = '*all';
/**
 * Rows rendered at first and added by each "Show more", or as the list is scrolled near its end. A few screens' worth:
 * 300 at once took a laptop at 4x slowdown about a second to style and lay out as Vocabulary opened (21 Dec 2026).
 */
const PAGE = 60;
/** How many rows show above the word Vocabulary opens on, so that it reads as a place in the list (story VT7). */
const ROWS_ABOVE = 3;

type Filter = 'all' | Level;

/** The orders offered: Most frequent only with a book open (VT3, VT12); phrases are not counted in a book. */
const ORDER_NAMES: Record<ListOrder, string> = { recent: 'Recent', frequent: 'Most frequent', az: 'A to Z' };

/** The way back to the open book from a word's or phrase's page: the book is named by its title. */
const backToBook = (book: Book | null): string => `Back to ${book ? titleOf(book) : 'Book'}`;

export function VocabPanel(): JSX.Element {
  const open = panel.value === 'vocab';
  const lang = language.value;
  const book = reader.book.value;
  const version = vocabularyVersion.value;
  // Closed, the panel keeps the list it showed last: a level given in the book does not build the list again behind
  // the reader's back, which slowed every level press after Vocabulary had been opened once. It is built afresh on opening.
  const shownVersion = useRef({ version, sittings: sittings.value });
  if (open) shownVersion.current = { version, sittings: sittings.value };
  const listVersion = shownVersion.current.version;
  const splitting = bookSplitting.value;
  const config = levels.value;

  // Words or saved phrases (the title row's pick-one); phrases are never counted with words.
  const [kind, setKind] = useState<'words' | 'phrases'>('words');
  const [search, setSearch] = useState('');
  // In state.ts, so that the bottom bar's counts can open the panel filtered.
  const filter = vocabFilter.value;
  const setFilter = (value: Filter) => (vocabFilter.value = value);
  // Recent by default (VT3); a choice is kept across closing and reopening: the panel stays mounted.
  const [chosenOrder, setOrder] = useState<ListOrder>('recent');
  const [limit, setLimit] = useState(PAGE);
  // The first row shown, past 0 only after a jump in A to Z (see jumpTo): the rows above it wait behind Show earlier.
  const [from, setFrom] = useState(0);
  // The word the list is opening on (story VT7), until the list has settled or the reader takes over.
  const [goingTo, setGoingTo] = useState<string | null>(null);
  // The row the keys are on (story W2), by its key: shown with a blue edge.
  const [focused, setFocused] = useState<string | null>(null);
  const { entries, entry, setEntry, setEntries, openLinked, openOver, stepBack, shownDefinition, startTab } = useWordPageStack();
  /**
   * The row of the word whose page the reader just came back from: it keeps a soft fill until the reader scrolls the
   * list, presses in it or uses a key, so the eye finds its place again (motion round 5, study 2B). Only the reader's
   * own scrolling lets go of it, not the list bringing that row on screen.
   */
  const [cameBackTo, setCameBackTo] = useState<string | null>(null);
  // Words given a new level while the panel is open stay listed until the list is rebuilt, so one that leaves the filter does not vanish.
  const [pinned, setPinned] = useState<ReadonlySet<string>>(new Set());
  const panelElement = useRef<HTMLDivElement>(null);
  // The first opening comes in as later ones do.
  useComesInFirstTime(open, panelElement);
  // No swipe down to close, and so no handle: Vocabulary is a whole page of lists, and a pull down meant as a scroll up
  // closed it (Ane, 10 Dec: "maybe only use the button for closing"). Close, the phone's back and Escape close it.
  // Opened, the panel's title takes focus, so that the list's keys work at once (↓ goes to the first row) and Tab
  // goes on to the search. Closing returns focus to the button that opened the panel.
  useFocusReturn(open, panelElement, (el) => el.querySelector<HTMLElement>('#vocab-panel-title'));
  // The phone's back and the browser's: one step from an entry to the list, then to the book (CF8).
  useBackCloses(open, () => (panel.value = null));
  // A phrase opened from the list (VT9): its id, shown in the same sheet as a word.
  const [openPhraseId, setOpenPhraseId] = useState<string | null>(null);
  // Choosing several words (VT8): the rows ticked, or null when not choosing; and whether Review before saving is up.
  const [chosen, setChosen] = useState<ReadonlySet<string> | null>(null);
  // Who marked the words (KW12): the reader, or the app in one of its ways; null shows them all.
  const [markedFilter, setMarkedFilter] = useState<MarkedFilter | null>(null);
  // Words with notes only (R16 V3), from the ⋯ menu.
  const [notesOnly, setNotesOnly] = useState(false);
  // One of the reader's lists (TP3), from the Lists button beside the level row: its id, or null for every word.
  const [listShown, setListShown] = useState<string | null>(null);
  // Renaming or deleting the list shown, from ⋯ (TP1).
  const [listEdit, setListEdit] = useState<'rename' | 'delete' | null>(null);
  void listsVersion.value;
  const readerLists = wordLists(lang);
  const shownList = listShown === null ? null : (readerLists.find((list) => list.id === listShown) ?? null);
  const onShownList = shownList ? new Set(shownList.items) : null;
  // The ignored words' list under the word list, and how often ⋯'s "Ignored words" asked for it (each time it is brought into view).
  const [ignoredOpen, setIgnoredOpen] = useState(false);
  const [ignoredAsked, setIgnoredAsked] = useState(0);
  const [reviewing, setReviewing] = useState(false);
  useBackCloses(open && chosen !== null && !reviewing, () => setChosen(null));
  useBackCloses(open && reviewing, () => setReviewing(false));
  useBackCloses(open && openPhraseId !== null, () => closePhrasePage());
  useBackCloses(open && entries.length > 0, stepBack);

  const scan = useBookScan(open, book, lang, splitting);
  const index = scan?.index ?? null;
  const bookWords = index?.words ?? null;
  // The open book's words when a book is open, all saved words when none is (VT1).
  const bookMode = book !== null;
  const order: ListOrder = chosenOrder === 'frequent' && (!bookMode || kind === 'phrases') ? 'recent' : chosenOrder;

  /**
   * Where the reader left the list (motion round 11, 1C): kept until the book is closed or another is opened, as the
   * place in the book is. Recorded as the reader scrolls the list itself, with no search, page or choosing over it.
   */
  const leftAt = useRef<{ book: typeof book; lang: string; kind: typeof kind; filter: Filter; order: ListOrder; narrowed: string; limit: number; top: number } | null>(null);
  /** The scroll top the list is going back to on opening, until its rows are there; null once there or let go of. */
  const returningTo = useRef<number | null>(null);
  /** The seek was acted on as the panel opened: the opening's own clearing leaves what it set. */
  const seekedOnOpening = useRef(false);
  const narrowed = `${markedFilter ?? ''}|${notesOnly}|${shownList?.id ?? ''}`;
  // On opening, and when the book or language changes while open: clear the search, close any word, and go to the
  // word looked at last, with no word panel open (VT7).
  useEffect(() => {
    setPinned((current) => (current.size === 0 ? current : new Set()));
    if (!open) return;
    setSearch('');
    // Going back to where the reader left the list keeps the rows that were shown then.
    if (returningTo.current === null) setLimit(PAGE);
    setChosen(null);
    setReviewing(false);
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
  }, [open, book, lang]);
  // A word pointed at in the book (story W5): the word list, cleared of a search that would hide it, finds its row.
  const seek = vocabularySeek.value;
  const seeking = useRef<string | null>(null);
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

  // A word given a new level while the panel is open stays listed (see pinned).
  useEffect(() => {
    if (!open) return;
    return vocabulary.subscribe((change) => {
      if (change.language !== lang || change.all || change.entries.length === 0) return;
      setPinned((current) => new Set([...current, ...change.entries.map((e) => e.word)]));
    });
  }, [open, lang]);

  // The cached dictionary forms; the missing ones of saved words are fetched for the rows on screen.
  const { lemmas, loaded: lemmasLoaded } = useLemmas(open, lang, panelElement);

  // Notes on words: listed with the saved words (a word needs no level to have one), and found by the search.
  const noteVer = notesVersion.value;
  useEffect(() => {
    if (open) void loadNotes(lang);
  }, [open, lang]);
  const noteQuery = search.trim().toLowerCase();
  // The notes that hold the text typed, found once per search; a row is looked up only when some note does.
  const notesFound = useMemo(() => (noteQuery ? notes.list(lang).filter((row) => row.text.toLowerCase().includes(noteQuery)).length : 0), [noteQuery, lang, noteVer]);
  const noteMatches = (word: string) => notesFound > 0 && (notes.get(lang, word)?.toLowerCase().includes(noteQuery) ?? false);

  // Names are not vocabulary: the book scan leaves them out, and saved words that are names are not listed. Matched on
  // the word a level belongs to, as every count of the reader's words leaves them out (namesOf, rule 8).
  const names = correctionsOf(lang).names;
  // As in CorrectionSettings, which offers the search.
  const findNames = book !== null && suggestsNames(lang);
  // A book's rows are its own words: a word pinned, named or noted adds none to them, so those are left out of what
  // lists them again (the notes coming in on opening grouped the whole book's list again for nothing).
  const words = useMemo<WordLevel[]>(() => {
    if (!bookMode) {
      // A pinned word set back to unknown is no longer saved, but stays listed.
      const saved = vocabulary.saved(lang);
      const listed = new Set(saved.map((w) => w.word));
      const extra = [...pinned, ...notes.list(lang).map((row) => row.word)];
      const all = [...saved];
      for (const word of extra) {
        if (listed.has(word)) continue;
        listed.add(word);
        all.push({ word, level: vocabulary.level(lang, word) });
      }
      const nameSet = namesOf(lang);
      return nameSet ? all.filter((w) => !nameSet.has(vocabulary.levelWord(lang, w.word))) : all;
    }
    return bookWords ? Array.from(bookWords.keys(), (word) => ({ word, level: vocabulary.level(lang, word) })) : [];
  }, [bookMode, bookWords, lang, listVersion, bookMode ? null : pinned, bookMode ? null : names, bookMode ? null : noteVer]);
  // The reader's words in the language, counted once for the search field and the level totals (rule 8).
  const wordCount = useMemo(() => savedWordCount(lang, config), [lang, listVersion, names, config]);

  // Saved phrases of this language, newest first (loaded when the panel opens).
  const phrases = useSavedPhrases({ open, lang, search, filter, config, order });
  const { saved: savedPhrases, visible: visiblePhrases, query: phraseQuery, missingOnly } = phrases;
  // Each saved phrase as a dictionary lists it (Ane, 10 Dec): "dejar caer" for "dejó caer".
  const phraseForm = usePhraseForms(open, lang, savedPhrases);
  const showingPhrases = kind === 'phrases';
  // A search under Words also says how many saved phrases it finds, one press from them (R18 walkthrough).
  const phrasesFound = phrases.found;

  const query = normalizeWord(search, lang);
  // Found by the search fold (src/text/word-key.ts): "embucado" finds "embuçado" (R17, Sofia), "lodz" finds "łódź",
  // Arabic typed without vowel marks finds the word.
  const foldedQuery = searchFold(search, lang);
  // In A to Z, what is typed is where the list goes, as in a dictionary: the whole list stays, at the first word that
  // starts with it (back-after-a-break round, letter jump 2D, 9 Dec: 102 simulated readers, best average rank; a
  // flick through 20,000 words went from "a" to "aco", R22 mats-6). The other orders still filter.
  const jumping = order === 'az' && kind === 'words' && search.trim() !== '';
  // Every row, grouped before the search so that a row keeps all its forms whatever is typed.
  const { allGroups, byName } = useAllGroups(words, lemmas, lang, bookMode);
  const levelOfGroup = (group: WordGroup) => displayLevel(config, groupLevel(lang, group));
  const isPinned = (group: WordGroup) => pinned.has(group.key) || group.words.some((w) => pinned.has(w.word));
  const { foldOf, foldsOfRow } = useSearchFolds(open, lang, allGroups);
  // A word typed in full is found by any of its forms (R22 hana-1: "skolen" found nothing once it was joined under
  // skole): the row of the word whose level it shows.
  const queryKey = query !== '' ? vocabulary.levelWord(lang, query) : null;
  const rowSearch: RowSearch = { query, foldedQuery, queryKey, noteQuery, jumping, foldsOfRow, noteMatches };
  // With a book open, a search also finds the reader's words met in the sentences that hold the text typed (VT5).
  const sentenceWords = useMemo(() => (index && search.trim() && !jumping ? wordsInSentencesWith(index, search) : null), [index, search, lang, jumping]);
  // Each row's date and whether it was never marked, as first shown (VT3, R19 Q2).
  const shown = useShownRows(open, book, lang, seeking);
  const { diaryDates } = shown;
  // The words the app marked, by how (KW12): the row of choices is there only when it marked any.
  const markedVersion = markedByVersion.value;
  const marked = useMemo(() => wordsMarkedByHow(vocabulary, lang), [lang, listVersion, markedVersion]);
  const anyMarked = MARKED_HOW.some((how) => marked[how].size > 0);
  const unknownWords = useMemo(() => (book ? unknownMetIn(lang, bookIdOf(book)) : new Set<string>()), [book, lang, listVersion, shownVersion.current.sittings]);
  useEffect(() => {
    if (!anyMarked && markedFilter !== null) setMarkedFilter(null);
  }, [anyMarked, markedFilter]);
  // Most frequent: from the chapter shown (reader.position() read the scroll, laying the book out at each render).
  const placeSection = book ? reader.sectionIndex.value : 0;
  const fromHere = useMemo(() => (index && order === 'frequent' ? index.countsFrom(placeSection) : null), [index, order, placeSection]);
  const countFrom = (group: WordGroup) => group.words.reduce((sum, w) => sum + (fromHere?.get(w.word) ?? 0), 0);
  // A word's page opened from the word panel (the seek about to be acted on, or acted on and not yet left) covers the
  // list: the list is not worked out until the reader goes back to it, so the page comes up without waiting for it
  // (Open in Vocabulary, frame by frame, 10 Dec: the list took most of the press's first frame).
  const cardPageComing = open && seek !== null && seek.page === true && seek.fromCard === true && seek.language === lang && sought.current !== seek;
  // On a wide computer the open word or phrase stands beside the list (VT10), which stays in use; elsewhere it covers it.
  const sideBySide = useMediaQuery(SIDE_BY_SIDE);
  // Only where the page covers the list: beside it, the list read "No words match the current filters" (Ane, 18 Dec).
  const pageOnly = !sideBySide && (cardPageComing || (entries.length > 0 && openedFromCard.current));
  const view = useMemo(
    () =>
      pageOnly ? { ...listView({ rows: [], levelOf: levelOfGroup, matchesText: () => true, spellingRank: () => 0, sentenceWords: null, filter, order, dateOf: shown.dateOf, countFrom, pinned: isPinned, hideUnmarked: false, neverMarked: shown.neverMarked, compareNames: byName }) } :
      listView({
        rows: (markedFilter && marked ? allGroups.filter((group) => markedAs(marked, markedFilter, lang, vocabulary.levelWord(lang, group.key))) : allGroups).filter(
          (group) =>
            (!notesOnly || [group.key, ...group.words.map((w) => w.word)].some((word) => notes.get(lang, word) !== null)) &&
            (!onShownList || onShownList.has(vocabulary.levelWord(lang, group.key))),
        ),
        levelOf: levelOfGroup,
        matchesText: (group) => matchesText(rowSearch, group),
        spellingRank: (group) => spellingRank(rowSearch, group),
        sentenceWords,
        filter,
        order,
        dateOf: shown.dateOf,
        countFrom,
        pinned: isPinned,
        hideUnmarked: bookMode && ((!query && !noteQuery) || jumping) && !notesOnly && !onShownList,
        neverMarked: shown.neverMarked,
        compareNames: byName,
      }),
    // goingTo: a word pointed at in the book is read afresh (useShownRows).
    [pageOnly, allGroups, config, listVersion, query, noteQuery, noteVer, sentenceWords, filter, order, diaryDates, fromHere, pinned, lang, goingTo, markedFilter, marked, notesOnly, jumping, shownList],
  );
  const groups = view.rows;
  // Counted as the bottom bar counts it, worked out again when a level is left out of practice too (known-share.ts).
  const coverage = useCoverageOf(bookMode ? bookWords : null, lang, listVersion);
  // A filter for a level that was removed falls back to All; so does Known in Most frequent, which leaves Known out.
  useEffect(() => {
    if (filter !== 'all' && !config.some((level) => level.id === filter)) setFilter('all');
  }, [config, filter]);
  useEffect(() => {
    if (order === 'frequent' && filter === KNOWN && !showingPhrases) setFilter('all');
  }, [order, filter, showingPhrases]);
  const entryGroup = entry === null ? null : (allGroups.find((group) => group.key === entry) ?? { key: entry, words: [{ word: entry, level: vocabulary.level(lang, entry) }] });
  // Where the reader is, for the Family tab: read once for each word's page, not at each render of the list.
  const position = useMemo(() => (book && entry !== null ? reader.position() : null), [book, entry]);
  // The open phrase as stored now, so that a level picked in its sheet shows at once; gone once forgotten.
  const openPhrase =
    openPhraseId === null ? null : (savedPhrases.find((p) => p.id === openPhraseId) ?? (unsavedPhrase?.id === openPhraseId ? unsavedPhrase : null));
  const openPhraseSaved = openPhrase !== null && savedPhrases.some((p) => p.id === openPhrase.id);
  /** Something is open over the list: the list and its bars are left alone until it closes. */
  const covered = !sideBySide && (entryGroup !== null || openPhrase !== null);
  const wordBeside = sideBySide && (entryGroup !== null || openPhrase !== null);
  /** Open a phrase in its sheet (VT9); the list keeps it as the row pointed at. */
  const showPhrase = (id: string) => {
    if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur();
    setShownPhrase(id);
    phraseFromBook.current = false;
    setOpenPhraseId(id);
    // A phrase picked in the list takes the page's place: a word's page open beside the list (a laptop) closes, or
    // the phrase showed only a click later (R19).
    setEntries([]);
  };
  const families = useFamiliesLoad(lang);
  // The words the reader has met: those of the open book (by the forms they show too), and every saved word.
  const met = useMemo(() => {
    const seen = new Set<string>();
    for (const word of bookWords?.keys() ?? []) {
      seen.add(word);
      seen.add(vocabulary.levelWord(lang, word));
      const lemma = lemmas.get(word);
      if (lemma) seen.add(lemma);
    }
    return seen;
  }, [bookWords, lemmas, lang]);
  const isMet = (word: string) => met.has(word) || vocabulary.level(lang, word) !== 0;
  const groupOf = (word: string): WordGroup => allGroups.find((group) => group.key === word) ?? { key: word, words: [{ word, level: vocabulary.level(lang, word) }] };
  // Each day's heading in Recent names the chapters read in the open book that day (VT3).
  const lengths = reader.sectionLengths.value;
  const story = openStory.value;
  const chapterOf = useMemo(() => (book ? chapterNamer(book.toc, measuredChapters(book.toc, lengths, story)) : null), [book, lengths, story]);
  // With no book open (Vocabulary from the start page), a word's page finds its sentences in the book of this language
  // opened last on this device (R21, hana-11, priya-17); Open in book opens it.
  const shelfRead = useShelfBook(open && !book && entryGroup !== null, lang);
  const wordBook = book ?? shelfRead?.book ?? null;
  // A book not open is numbered by the chapters kept with its reading record when it was last open and measured.
  const keptChapters = shelfRead ? (bookReading.value[shelfRead.entry.id]?.chapters ?? null) : null;
  const wordChapterOf = useMemo(() => (book ? chapterOf : wordBook ? chapterNamer(wordBook.toc, keptChapters) : null), [book, chapterOf, wordBook, keptChapters]);
  // Words marked all at once on a day, for its stack, and the chapters read that day (vocab/use-day-stacks.ts).
  const { atOnce, dayLine } = useDayStacks(lang, book, chapterOf, shownVersion.current.sittings, (word) => MARKED_HOW.some((how) => marked[how].has(word)));

  /** Apply level changes; returns the previous levels, or [] when saving failed. */
  async function save(changes: WordLevel[]): Promise<WordLevel[]> {
    // Kept listed from the press on, before the change is saved and told (design rule 2): under a level filter the row
    // would otherwise leave for a moment.
    setPinned((current) => new Set([...current, ...changes.map((change) => change.word)]));
    try {
      return await vocabulary.set(lang, changes);
    } catch (error) {
      console.error('[vocab] saving levels failed:', error);
      showError('Could not save that change. Please try again.');
      return [];
    }
  }

  /** Change what is listed and go back to the first page. */
  function refilter(change: () => void): void {
    setGoingTo(null);
    change();
    setLimit(PAGE);
    setFrom(0);
    // With nothing marked since the list was shown, its rows' dates and marks are as they were read: the same empty set
    // and the dates kept, or each key typed in the search built the whole list again and read every row's date afresh.
    if (pinned.size === 0) return;
    setPinned(new Set());
    shown.forget();
  }

  // Opening on the word looked at last (story VT7): its row in view, a few rows below the top. The rows change while
  // the book is read and dictionary forms load, so it goes there again until then.
  const listScroll = useRef<HTMLDivElement>(null);
  // The panel stays mounted while closed, and Words and Phrases share one scroller: each opening, and each switch
  // between the two, starts the list at its top, title in view (R21: graham-19, stefan-12, rosa-15). The word looked
  // at last, or a phrase pointed at, then brings its row into view from there.
  // Opened again on the same book, the list is where the reader left it (motion round 11, 1C): its rows, and the
  // place among them. Only a word pointed at in the book takes it elsewhere (the seek below).
  const wasOpen = useRef(false);
  useLayoutEffect(() => {
    const opening = open && !wasOpen.current;
    wasOpen.current = open;
    const scroller = listScroll.current;
    if (!open || !scroller) return;
    const left = leftAt.current;
    if (opening && left && left.book === book && left.lang === lang && left.kind === kind && left.filter === filter && left.order === chosenOrder && left.narrowed === narrowed) {
      returningTo.current = left.top;
      setLimit(left.limit);
      scroller.scrollTop = left.top;
      return;
    }
    returningTo.current = null;
    scroller.scrollTop = 0;
  }, [open, book, lang, kind]);
  const settled = !bookMode || (index !== null && lemmasLoaded);
  useLayoutEffect(() => {
    if (!open || goingTo === null || showingPhrases) return;
    const at = groups.findIndex((group) => group.key === goingTo || group.words.some((w) => w.word === goingTo));
    if (at < 0) {
      // A word pointed at in the book that the level filter hides is found among all of them (not so on opening:
      // a filter chosen to open the list keeps).
      if (seeking.current === goingTo) {
        // A word never marked is listed behind the Unknown filter (R19 Q2).
        const unmarked = neverMarked(lang, goingTo);
        // The rows are read afresh, so that a word marked by the same click is listed where it now belongs.
        const seekIn = (value: Filter) => {
          shown.forget();
          setFilter(value);
        };
        if (filter === 'all' && unmarked && view.unmarked > 0) return seekIn(0);
        if (filter !== 'all' && !(filter === 0 && unmarked)) return seekIn('all');
      }
      if (settled) setGoingTo(null);
      return;
    }
    const key = groups[at]!.key;
    // Only the rows around the word are drawn, the rows before it behind Show earlier (use-held-rows.ts).
    const start = Math.max(0, at - ROWS_ABOVE);
    if (at >= limit || at < from) return void ((earlierHeld.current = start > 0), setFrom(start), setLimit(start + PAGE));
    const scroller = listScroll.current;
    const rows = [...(scroller?.querySelectorAll<HTMLElement>('.vb-row') ?? [])];
    const row = rows.find((r) => r.dataset.key === key);
    if (scroller && row && seeking.current !== goingTo && row.getBoundingClientRect().bottom - scroller.getBoundingClientRect().top + scroller.scrollTop <= scroller.clientHeight) {
      // On opening, a row already on the first screen leaves the list at its top, title in view (R19 Q2).
      scroller.scrollTop = 0;
    } else if (scroller && row) {
      const first = rows[Math.max(0, rows.indexOf(row) - ROWS_ABOVE)] ?? row;
      const heading = first.closest('.vt-day')?.querySelector<HTMLElement>('.vt-day-head')?.offsetHeight ?? 0;
      const firstTop = first.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop;
      scroller.scrollTop = Math.max(0, firstTop - heading);
    }
    if (seeking.current === goingTo) setFocused(key);
    if (settled) setGoingTo(null);
  }, [open, goingTo, groups, filter, limit, settled, showingPhrases, view.unmarked]);

  useFocusedRowDrawn({ open: open && !showingPhrases, rows: groups, focused, seeking: goingTo !== null, first: view.lead.length, from, limit }, setGoingTo);
  // Back where the reader left it: again as rows arrive, until the list reaches that place or is fully read.
  useLayoutEffect(() => {
    const scroller = listScroll.current;
    const to = returningTo.current;
    if (!open || to === null || !scroller) return;
    scroller.scrollTop = to;
    if (settled && (scroller.scrollTop >= to - 1 || scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 1)) returningTo.current = null;
  }, [open, groups, limit, settled]);
  // A to Z goes where the search says (jumping): the first word that starts with it, else the word after where it would
  // stand. Its row comes a few rows below the top, the rows before it behind Show earlier, so a jump to "z" does not
  // draw 19,000 rows; the row the keys are on is the word found.
  const jumpCollator = useMemo(() => new Intl.Collator(lang), [lang]);
  const jumpedTo = useMemo(() => {
    if (!jumping || foldedQuery === '') return null;
    const starts = groups.findIndex((group) => foldsOfRow(group).some((folded) => folded.startsWith(foldedQuery)));
    if (starts >= 0) return { at: starts, found: true };
    const after = groups.findIndex((group) => jumpCollator.compare(foldOf(group.key), foldedQuery) > 0);
    return { at: after >= 0 ? after : Math.max(0, groups.length - 1), found: false };
  }, [jumping, foldedQuery, groups]);
  useLayoutEffect(() => {
    if (!open || jumpedTo === null || groups.length === 0) return;
    const start = Math.max(0, jumpedTo.at - ROWS_ABOVE);
    setFrom(start);
    setLimit(start + PAGE);
    // The word found wears the soft fill of a row come back to (not the keys' focus, which would take the typing).
    setCameBackTo(jumpedTo.found ? groups[jumpedTo.at]!.key : null);
    say(jumpedTo.found ? `The list moved to ${groups[jumpedTo.at]!.key}.` : `No word starts with ${search.trim()}. The list moved to the nearest word, ${groups[jumpedTo.at]!.key}.`);
  }, [open, jumpedTo]);

  // Show earlier (after a jump): the rows above come back, and the rows on screen stay where they were.
  const showEarlier = useRef<HTMLButtonElement>(null);
  const { held: earlierHeld, moved: listMoved, letGo: letGoOfEarlier } = useHeldRows();
  const keptRow = useRef<{ key: string; top: number } | null>(null);
  const earlier = () => {
    const scroller = listScroll.current;
    const first = scroller?.querySelector<HTMLElement>('.vocab-list .vb-row');
    if (scroller && first?.dataset.key) keptRow.current = { key: first.dataset.key, top: first.getBoundingClientRect().top };
    setFrom((now) => Math.max(0, now - PAGE));
  };
  useLayoutEffect(() => {
    const kept = keptRow.current;
    const scroller = listScroll.current;
    if (!kept || !scroller) return;
    keptRow.current = null;
    const row = [...scroller.querySelectorAll<HTMLElement>('.vocab-list .vb-row')].find((r) => r.dataset.key === kept.key);
    if (row) scroller.scrollTop += row.getBoundingClientRect().top - kept.top;
  }, [from]);
  useEffect(() => {
    const button = showEarlier.current;
    if (!open || from === 0 || !button || typeof IntersectionObserver === 'undefined') return;
    // Not while the reader types in the search: the rows above would push the field away under their fingers.
    const typing = () => document.activeElement?.classList.contains('vocab-search') === true;
    const near = new IntersectionObserver((seen) => seen.some((entry) => entry.isIntersecting) && !typing() && !earlierHeld.current && earlier(), { root: listScroll.current, rootMargin: '300px 0px 0px 0px' });
    near.observe(button);
    return () => near.disconnect();
  }, [open, from, listMoved]);

  /** The reader scrolls the list: remember where they are, and stop taking them back to where they were. */
  const onListScroll = () => {
    const scroller = listScroll.current;
    if (!open || !scroller || returningTo.current !== null) return;
    if (search !== '' || entries.length > 0 || openPhraseId !== null || chosen !== null) return;
    leftAt.current = { book, lang, kind, filter, order: chosenOrder, narrowed, limit, top: scroller.scrollTop };
  };
  const letGoOfReturn = () => (returningTo.current = null);

  // The list grows as the reader scrolls near its end (a long book's list took a dozen presses to reach it); "Show
  // more" stays for keys and screen readers.
  const showMore = useRef<HTMLButtonElement>(null);
  const more = groups.length > limit;
  useEffect(() => {
    const button = showMore.current;
    if (!open || !more || !button || typeof IntersectionObserver === 'undefined') return;
    const near = new IntersectionObserver((seen) => seen.some((entry) => entry.isIntersecting) && setLimit((now) => now + PAGE), {
      root: listScroll.current,
      rootMargin: '0px 0px 600px 0px',
    });
    near.observe(button);
    return () => near.disconnect();
  }, [open, more, limit, showingPhrases]);

  /**
   * Start choosing words (VT8). Wherever the bars fold with the list, the title row and the choose bar then stay above the list, so
   * the row at the top of the screen is kept where it was (no jump under the finger).
   */
  const keepRow = useRef<{ key: string; top: number } | null>(null);
  function startChoosing(): void {
    const scroller = listScroll.current;
    const box = scroller?.getBoundingClientRect();
    const row = box ? [...scroller!.querySelectorAll<HTMLElement>('.vb-row')].find((r) => r.getBoundingClientRect().bottom > box.top + 80) : undefined;
    keepRow.current = row?.dataset.key ? { key: row.dataset.key, top: row.getBoundingClientRect().top } : null;
    setEntries([]);
    setChosen(new Set());
  }
  useLayoutEffect(() => {
    const kept = keepRow.current;
    const scroller = listScroll.current;
    keepRow.current = null;
    if (!kept || !scroller || chosen === null) return;
    const row = [...scroller.querySelectorAll<HTMLElement>('.vb-row')].find((r) => r.dataset.key === kept.key);
    if (row) scroller.scrollTop += row.getBoundingClientRect().top - kept.top;
  }, [chosen !== null]);
  function toggleChosen(key: string): void {
    setChosen((now) => {
      const next = new Set(now ?? []);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }
  /** Save the review (VT8): one level for every chosen row, or ignore them all; an Undo stays at the top of the list. */
  async function finishChoosing(rows: readonly WordGroup[], level: Level | 'ignore'): Promise<void> {
    setReviewing(false);
    setChosen(null);
    const count = `${formatCount(rows.length)} ${rows.length === 1 ? 'word' : 'words'}`;
    try {
      const undo = level === 'ignore' ? await ignoreRows(lang, rows) : await giveLevel(lang, rows, level);
      const said = `${count} ${rows.length === 1 ? 'is' : 'are'} now ${level === 'ignore' ? 'ignored' : levelNameOf(level)}`;
      sayInPlace('vocab-row', ALL_ROWS, said, undo);
      say(said);
    } catch {
      showError('Could not save that change. Please try again.');
    }
  }

  /** The reader moves on in the list: the row they came back to lets go of its fill. */
  const letGoOfCameBack = () => {
    if (cameBackTo !== null && entries.length === 0) setCameBackTo(null);
  };

  /** Open a row's word, and remember it as the word looked at last. */
  function openWord(key: string): void {
    // The search field lets go of the keyboard, or iOS leaves its selection and autocorrect bubble over the word's page.
    if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur();
    setGoingTo(null);
    setFocused(key);
    lastLooked.value = { language: lang, word: key };
    setEntry(key);
  }

  // The list's keys (story W2): vocab/use-list-keys.ts. A phrase's page is an entry too: Escape goes back from it to
  // the list (R19), as from a word's.
  const keyRows = showingPhrases ? [] : groups.slice(from, limit).map((group) => group.key);
  useListKeys(open, {
    view: { rows: keyRows, focused, peeked: null, entry: entryGroup !== null || openPhrase !== null },
    search,
    clearSearch: () => setSearch(''),
    act(action) {
      switch (action.kind) {
        case 'focus':
          setGoingTo(null);
          setFocused(action.key);
          break;
        case 'peek':
        case 'entry':
          openWord(action.key);
          break;
        case 'back':
          if (openPhrase !== null) closePhrasePage();
          // The word's page opened from a computer's word card (WP12): Escape goes back to the book, the card open again.
          else if (entries.length === 1 && openedFromCard.current) panel.value = null;
          else stepBack();
          break;
        case 'close-peek':
        case 'close':
          panel.value = null;
          break;
        case 'search':
          panelElement.current?.querySelector<HTMLInputElement>('.vocab-search')?.focus();
          break;
        case 'level': {
          const chosen = shownLevels.value[action.index]?.id;
          const group = action.key === null ? entryGroup : groups.find((g) => g.key === action.key);
          if (chosen === undefined || !group) return false;
          void save([...new Set([group.key, ...group.words.map((w) => w.word)])].map((word) => ({ word, level: chosen })));
          break;
        }
      }
      return true;
    },
  });
  // The row in focus takes the keyboard's focus and comes on screen; an entry opened from it gives focus to its Back.
  const showingEntry = entryGroup !== null || openPhrase !== null;
  useEffect(() => {
    if (!open || focused === null) return;
    if (showingEntry) return void panelElement.current?.querySelector<HTMLElement>('.vt-word-back')?.focus({ preventScroll: true });
    const row = [...(listScroll.current?.querySelectorAll<HTMLElement>('.vb-row') ?? [])].find((r) => r.dataset.key === focused);
    const button = row?.querySelector<HTMLElement>('.vb-row-btn');
    button?.focus({ preventScroll: true });
    button?.scrollIntoView?.({ block: 'nearest' });
  }, [open, focused, showingEntry]);

  /** "Open in book" (vocab/open-in-book.ts). With no book open, the chapter is named from the book of the sentences. */
  function readThere(occurrence: Place): void {
    openInBook(occurrence, book, shelfRead, book ? chapterOf : wordChapterOf);
  }

  /** A phrase's level, picked in its sheet: saved at once, with the sound and the spoken line a word's gets. */
  async function choosePhraseLevel(row: SavedPhrase, level: Level): Promise<void> {
    const saved = phraseStore.get(row.language, row.id) ? row.saved : new Date().toISOString();
    await phraseStore.put({ ...row, level, saved });
    levelSet(level);
    say(`${row.text}: ${levelNameOf(level)}`);
  }
  /** Forget this phrase: the sheet closes, and the top of the list says so with Undo. */
  async function forgetPhrase(row: SavedPhrase): Promise<void> {
    setOpenPhraseId(null);
    const removed = await phraseStore.remove(row.language, row.id);
    if (removed) sayInPlace('vocab-row', ALL_ROWS, `“${removed.text}” is no longer saved.`, () => phraseStore.put(removed));
  }

  const close = () => (panel.value = null);
  // Wherever the bars sit above the list, phone or computer (VT17; Ane 8 Dec, laptop): the title row stays at the top
  // of the list, and search, share line and order scroll away under it, so the list gets almost the whole panel.
  // In a window too short for that the bars sit beside the list instead (S5). While words are being chosen, the title
  // row and the choose bar stay above the list.
  const barsBeside = useMediaQuery(BARS_BESIDE_LIST);
  const inScroll = !barsBeside && chosen === null;
  // A phone held upright: search, ⋯ and Words / Phrases sit at the bottom above the levels, where a thumb reaches them;
  // at the top they were out of reach of the hand holding the phone (ergonomics round 3, 9 Dec, study C). The order
  // stays at the top of the list, as a pick-one row, and scrolls away with it.
  const searchBelow = useMediaQuery(PHONE_UPRIGHT) && inScroll;
  // A search being typed keeps them in sight.
  const barsFolded = useFoldingBars(listScroll, open && searchBelow && search === '');
  const shortcuts = useRef<HTMLSpanElement>(null);
  useCompactBar(listScroll, shortcuts, open && inScroll && !searchBelow);
  const reading = bookMode && scan && !index ? (scan.progress > 0 ? `Reading through the book… ${percentText(scan.progress)}` : 'Reading through the book…') : '';
  const shareShown = !showingPhrases && !search;
  const shareWaiting = shareShown && bookMode && coverage === null;
  const shareLine = shareShown && (shareWaiting || (coverage && coverage.total > 0)) ? <ShareRoom coverage={coverage} book={book} reading={reading} /> : null;
  const orders: ListOrder[] = bookMode && !showingPhrases ? ['recent', 'frequent', 'az'] : ['recent', 'az'];
  const rows = keyRows;
  const rowProps: RowProps = {
    language: lang,
    levelOf: levelOfGroup,
    focused,
    cameBackTo,
    // The list's one Tab stop (roving tabindex): the row the keys are on, else the first row.
    tabStop: focused !== null && rows.includes(focused) ? focused : (rows[0] ?? null),
    // A row reached with Tab is the row the keys are on, so that ↑, ↓, Enter and the digits go on from it.
    onFocusRow: (key) => {
      if (lastInput() === 'keyboard' && key !== focused) setFocused(key);
    },
    onOpen: chosen ? toggleChosen : openWord,
    hasNote: (word) => notes.get(lang, word) !== null,
    ...(order === 'frequent' && { timesOf: countFrom }),
    chosen,
  };
  /** The rows chosen, in the list's order, wherever the list has moved since. */
  const chosenRows = chosen ? allGroups.filter((group) => chosen.has(group.key)) : [];
  // Words / Phrases: the tab look, sideways in the title row (shared parts SP2): a 22 px icon beside the word, the soft
  // pill around both on the one chosen.
  // The count lives in the search field, not in the level row (one thing per cell, SP2): "Search 1,335 words". With one
  // level shown the field names the level instead, so it never disagrees with the list (GV2): "Search Learning words".
  // With a book open the search looks through every word of the book, the ones never marked too, and the field says
  // so, with no count: "Search 7,745 words" beside about 3,900 saved read as a count of the reader's words, and the
  // book's count does not fit a phone's field beside its name (R21).
  // Words at no level (a note kept on a word set back to Unknown) are listed but are not the reader's saved words.
  // With nothing typed and no filter on, the reader's own list says the one count of their words (savedWordCount, rule 8),
  // the number Forget, Practice and a backup say; a search or a filter says the rows it finds.
  const searchedOrFiltered = search.trim() !== '' || markedFilter !== null || notesOnly || shownList !== null;
  const listed =
    !showingPhrases && !bookMode && !searchedOrFiltered
      ? wordCount.total
      : [...(showingPhrases ? phrases.levelCounts : view.counts)].reduce((sum, [level, n]) => sum + (showingPhrases || level !== UNKNOWN ? n : 0), 0);
  const noun = showingPhrases ? (listed === 1 ? 'phrase' : 'phrases') : listed === 1 ? 'word' : 'words';
  const wholeBook = bookMode && !showingPhrases && markedFilter === null && !notesOnly && shownList === null;
  // The language is named with the count, as Practice names it ("240 Norwegian words are due"): a reader of several
  // languages sees which list this is (R23 nina-2). The book's own words are that book's.
  const tongue = languageName(lang);
  const searchHint =
    filter !== 'all'
      ? // With a book open the list holds that book's words at the level, not the language's (B-010). The level is
        // pressed in the row just above, so the hint leaves it out and fits a 320 px search field (design check F-14).
        bookMode && !showingPhrases
        ? 'Search words in this book'
        : `Search ${levelNameOf(filter)} ${showingPhrases ? 'phrases' : 'words'}`
      : wholeBook
        ? 'Search words in this book'
        : listed > 0
          ? `Search ${formatCount(listed)} ${tongue} ${noun}`
          : `Search your ${noun}`;
  /** The title row and the bar under it (search, share line, order); wherever they sit above the list they scroll with it. */
  const menuActions: MenuAction[] = [
    // Choose several (VT8): tick several words, then give them one level or ignore them, with one Undo.
    ...(showingPhrases ? [] : [{ label: 'Select', icon: 'check' as const, run: () => startChoosing() }]),
    // Words with notes (R16 V3): offered once any word has one.
    ...(showingPhrases || notesOnly || notes.list(lang).length === 0 ? [] : [{ label: 'Words with notes', icon: 'tab-note' as const, run: () => refilter(() => setNotesOnly(true)) }]),
    // Who marked the words (KW12) and "Sort this book's unknown words" (PG4) are used now and then, not on every
    // visit: they wait in ⋯, so the list starts near the top (design guidelines 12 and 14).
    ...(showingPhrases || !anyMarked || markedFilter !== null
      ? []
      : MARKED_FILTERS.filter((f) => f.value === 'you' || marked[f.value].size > 0).map((f) => ({
          label: MARKED_MENU[f.value],
          icon: MARKED_ICON[f.value],
          run: () => refilter(() => setMarkedFilter(f.value)),
        }))),
    ...(showingPhrases || !book || unknownWords.size === 0
      ? []
      : [{ label: 'Sort unknown words seen in this book', icon: 'sort' as const, run: () => sortUnknown(book, unknownWords) }]),
    // The ignored words, to put one back (Ane, 10 Dec): Ignore in the book has no Undo, so the list is one step away.
    ...(showingPhrases || ignoredCount(lang, names) === 0
      ? []
      : [{ label: 'Ignored words', icon: 'name' as const, run: () => (setIgnoredOpen(true), setIgnoredAsked((n) => n + 1)) }]),
    // The list shown (TP1): renamed or deleted here, where its words are in view.
    ...(showingPhrases || !shownList
      ? []
      : [
          { label: 'Rename this list', icon: 'tab-fix' as const, run: () => setListEdit('rename') },
          { label: 'Delete this list', icon: 'lists' as const, run: () => setListEdit('delete') },
        ]),
    { label: 'Back up now', icon: 'share', run: () => void import('../backup').then((m) => m.saveCopy()) },
  ];
  const searchRow = (
    <div class="vt-search-row">
      <SearchField search={search} hint={searchHint} phrases={showingPhrases} onSearch={(text) => refilter(() => setSearch(text))} />
      {/* ⋯ beside the search, away from Close (SP4): Choose several (VT8) and Back up now. */}
      <ActionMenu name="More" actions={menuActions} class="vt-more" />
    </div>
  );
  const kindRow = <KindRow kind={kind} covered={covered} onPick={(value) => refilter(() => setKind(value))} />;
  const topParts = (
    <>
      <div class="vocab-header frame-head vt-bar">
        <h2 id="vocab-panel-title" class={'panel-title frame-title'} tabIndex={-1}>
          Vocabulary
        </h2>
        {/* Once the search field has scrolled under the title row, Search (and Choose) fade in where room was kept. */}
        {inScroll && !searchBelow && (
          <span ref={shortcuts} class="vt-shortcuts" style={{ opacity: 0, visibility: 'hidden' }} inert={covered}>
            <ActionMenu name="More" actions={menuActions} class="vt-fold-more" />
            <button
              type="button"
              class="btn btn-secondary btn-small vt-search-shortcut"
              aria-label="Search"
              title="Search"
              onClick={() => {
                listScroll.current?.scrollTo({ top: 0, behavior: smoothScroll() });
                panelElement.current?.querySelector<HTMLInputElement>('.vocab-search')?.focus({ preventScroll: true });
              }}
            >
              <Icon name="search" size={18} />
            </button>
          </span>
        )}
        {!searchBelow && kindRow}
      </div>
      {chosen && (
        <ChooseBar
          count={chosen.size}
          reviewing={reviewing}
          covered={covered}
          onSelectAll={() => setChosen(new Set(groups.map((group) => group.key)))}
          onCancel={() => setChosen(null)}
        />
      )}
      <div class="vt-top vt-bar" inert={covered} hidden={chosen !== null}>
        {!searchBelow && searchRow}
        {!inScroll && shareLine}
        {/* While A to Z goes where the search says, the order stays in sight, so the list reads as whole, not filtered. */}
        {(!search || jumping) && (
          <div class="joined-row icon-cells one-line-names vt-orders" role="group" aria-label="Order">
            {orders.map((value) => (
              <button key={value} type="button" aria-pressed={order === value} onClick={() => order !== value && refilter(() => setOrder(value))}>
                {ORDER_NAMES[value]}
              </button>
            ))}
          </div>
        )}
        <ListNotices
          config={config}
          lang={lang}
          what={showingPhrases ? 'phrases' : 'words'}
          shown={groups.length}
          markedSaid={markedFilter === null ? null : MARKED_SAID[markedFilter]}
          notesOnly={notesOnly}
          level={filter === 'all' ? null : filter}
          levelCount={() => (filter === 'all' ? 0 : showingPhrases ? levelTotal(config, savedPhrases, filter) : (wordCount.byLevel.get(filter) ?? 0))}
          // With a book open and nothing typed, the list under the total is this book's words at the level: said apart.
          inBook={bookMode && !showingPhrases && !searchedOrFiltered && filter !== 'all' ? (view.counts.get(filter) ?? 0) : null}
          // A to Z going to the word (jumping) lists every word: nothing "matches", so nothing is said about matches.
          phrasesFound={jumping ? 0 : phrasesFound}
          search={jumping ? '' : search}
          bySentence={view.bySentence}
          frequentFromHere={order === 'frequent'}
          reading={shareWaiting ? '' : reading}
          onMoveAll={groups.length > 0 && chosen === null ? () => setChosen(new Set(groups.map((group) => group.key))) : null}
          onShowAllMarked={() => refilter(() => setMarkedFilter(null))}
          onShowAllNotes={() => refilter(() => setNotesOnly(false))}
          listName={showingPhrases ? null : (shownList?.name ?? null)}
          onShowAllList={() => refilter(() => (setListShown(null), setListEdit(null)))}
          onShowAllLevels={() => refilter(() => setFilter('all'))}
          onShowPhrases={() => refilter(() => setKind('phrases'))}
        />
        {shownList && listEdit && !showingPhrases && (
          <ListEditLine
            key={`${shownList.id}-${listEdit}`}
            list={shownList}
            edit={listEdit}
            onRename={(name) => (renameList(lang, shownList.id, name), setListEdit(null))}
            onDelete={() => refilter(() => (deleteList(lang, shownList.id), setListShown(null), setListEdit(null)))}
            onCancel={() => setListEdit(null)}
          />
        )}
      </div>
    </>
  );

  return (
    <div
      ref={panelElement}
      id="vocab-panel"
      class={'vocab-panel frame frame-page frame-footline-closes' + (open ? ' open' : '') + (entryGroup ? ' showing-entry' : '') + (wordBeside ? ' side-by-side' : '')}
      inert={!open}
      role="region"
      aria-labelledby="vocab-panel-title"
    >
      {!inScroll && topParts}
      {/* Kept while an entry is shown, so that Back finds the list scrolled where it was. */}
      <div ref={listScroll} class="vocab-scroll vt-paper" inert={covered} onScroll={onListScroll} onWheel={() => (letGoOfCameBack(), letGoOfReturn(), letGoOfEarlier())} onTouchMove={() => (letGoOfCameBack(), letGoOfReturn(), letGoOfEarlier())} onPointerDown={() => (letGoOfCameBack(), letGoOfReturn(), letGoOfEarlier())} onKeyDown={() => (letGoOfCameBack(), letGoOfReturn(), letGoOfEarlier())}>
        {inScroll && topParts}
        {inScroll && shareLine && <div class="vt-share-item">{shareLine}</div>}
        {/* A right-to-left book's words run and align right. */}
        <div class="vocab-list book-lang" dir={reader.rtl.value ? 'rtl' : undefined}>
          
          <PlacedMessage place="vocab-row" itemKey={ALL_ROWS} class="vb-row-message vb-all-message" />
          {showingPhrases && (phrases.missingCount > 0 || missingOnly) && (
            <MissingFilter
              count={phrases.missingCount}
              on={missingOnly !== null}
              onPick={(on) => refilter(() => phrases.showMissing(on))}
            />
          )}
          {showingPhrases ? (
            visiblePhrases.length === 0 ? (
              <div class="vb-empty" dir="ltr">{missingOnly && !phraseQuery ? 'Every phrase has a definition.' : phraseEmpty(savedPhrases.length, filter, phraseQuery, book !== null)}</div>
            ) : (
              <PhraseList phrases={visiblePhrases} formOf={phraseForm} language={lang} onOpen={(row) => showPhrase(row.id)} shown={shownPhrase} missingView={missingOnly !== null} />
            )
          ) : groups.length === 0 && view.unmarked > 0 ? (
            // Nothing marked in this book yet: its words wait behind the underlined "Aa" of the level row (GV1).
            <div class="vb-empty vt-none-marked" dir="ltr"><EmptyPlace text="You have not marked any words in this book yet." hasBook /></div>
          ) : groups.length === 0 ? (
            <div class="vb-empty" dir="ltr">
              {emptyMessage(bookMode, scan, words.length, filter, query, book !== null, filter !== 'all' || markedFilter !== null || notesOnly)}
              {/* A search or a level that finds nothing there may find words at the others (round finding; design check,
                  17 Dec: a level with no words had no way on): one press widens it. */}
              {filter !== 'all' && words.length > 0 && (
                <button type="button" class="btn btn-secondary vb-search-all" onClick={() => refilter(() => setFilter('all'))}>
                  Show all levels
                </button>
              )}
            </div>
          ) : (
            <>
              {/* A click or tap on a row's word marks it, as in the book, while the › opens the row (promise B-036). */}
              <PanelTapHint />
              {view.lead.length > 0 && view.lead.length < groups.length ? (
                // Words spelled like the search, above those found in its sentences or by a note (R21).
                <section class="vt-day vt-found" aria-label={`Words that match “${search.trim()}”`}>
                  <h3 class="vt-day-head">
                    <span class="vt-day-name" dir="ltr">
                      Words that match “<bdi>{search.trim()}</bdi>”
                    </span>
                    <span class="vt-day-count">{formatCount(view.lead.length)}</span>
                  </h3>
                  <WordList groups={view.lead.slice(0, limit)} {...rowProps} />
                </section>
              ) : (
                view.lead.length > 0 && <WordList groups={view.lead.slice(0, limit)} {...rowProps} />
              )}
              {from > view.lead.length && (
                <button ref={showEarlier} type="button" class="btn btn-secondary vb-show-more vb-show-earlier" onClick={earlier}>
                  Show earlier words
                </button>
              )}
              {view.days ? (
                <DayList days={view.days} from={Math.max(0, from - view.lead.length)} limit={limit - view.lead.length} rowProps={rowProps} dayLine={dayLine} atOnce={atOnce} />
              ) : (
                <WordList groups={groups.slice(Math.max(view.lead.length, from), limit)} {...rowProps} />
              )}
              {groups.length > limit && (
                <button ref={showMore} type="button" class="btn btn-secondary vb-show-more" dir="ltr" onClick={() => setLimit(limit + PAGE)}>
                  Show more ({formatCount(groups.length - limit)} remaining)
                </button>
              )}
            </>
          )}
        </div>
        {/* Shown once the words above it are listed, so that it never moves from under a finger. */ !showingPhrases && findNames && book && !reading && (
          <div class="vocab-names-row">
            <FindNames book={book} lang={lang} />
          </div>
        )}
        {!showingPhrases && <IgnoredRow lang={lang} names={names} open={ignoredOpen} asked={ignoredAsked} onToggle={() => setIgnoredOpen(!ignoredOpen)} />}
      </div>
      {(
        <div class="vt-bottom vt-bar" inert={covered || reviewing}>
          {chosen ? (
            <>
              <ReasonLine reason={chosen.size === 0 ? 'Tick words in the list first' : null} />
              <button type="button" class="btn btn-primary vt-give-level" disabled={chosen.size === 0} onClick={() => setReviewing(true)}>
                Give them a level…
              </button>
            </>
          ) : (
          <>
          {searchBelow && (
            <div class={barsFolded ? 'vt-thumb-bars vt-thumb-bars-folded' : 'vt-thumb-bars'} inert={barsFolded}>
              <div class="vt-thumb-bars-inner">
                {searchRow}
                {kindRow}
              </div>
            </div>
          )}
          <LevelFilter
            config={config}
            what={showingPhrases ? 'phrases' : 'words'}
            counts={showingPhrases ? phrases.levelCounts : view.counts}
            inBook={bookMode && !showingPhrases}
            filter={filter}
            onFilter={(value) => refilter(() => setFilter(value))}
            knownLeftOut={!showingPhrases && order === 'frequent'}
            lists={showingPhrases ? undefined : <ListFilter lists={readerLists} shown={shownList?.id ?? null} onShow={(id) => refilter(() => (setListShown(id), setListEdit(null)))} />}
          />
          </>
          )}
        </div>
      )}
      {/* The one Close, at the bottom where ⋯ was, with the step back beside it in an entry (round E, CF2, CF3). On a
          computer with a book open the footline's Close does it (Frame A): the row is not drawn there (panel-frame.css). */}
      <FrameLastRow onClose={close} back={null} closeName="Close vocabulary" />
      {reviewing && chosenRows.length > 0 && (
        <ReviewSheet
          rows={chosenRows}
          language={lang}
          levelOf={levelOfGroup}
          onSave={(level) => void finishChoosing(chosenRows, level)}
          onIgnore={() => void finishChoosing(chosenRows, 'ignore')}
          onCancel={() => setReviewing(false)}
        />
      )}
      {!entryGroup && openPhrase && (
        <>
          <PhraseView
            row={openPhrase}
            form={phraseForm(openPhrase)}
            onChoose={(level) => void choosePhraseLevel(openPhrase, level)}
            onOpenWord={(word) => setEntries([word])}
            onForget={openPhraseSaved ? () => void forgetPhrase(openPhrase) : null}
            onBack={closePhrasePage}
            book={wordBook}
            chapterOf={wordChapterOf}
            backLabel={phraseFromBook.current ? backToBook(book) : 'Back to Vocabulary'}
            onReadThere={readThere}
          />
        </>
      )}
      {entryGroup && (
        <>
          <WordSheet
            key={entries.length > 1 ? entryGroup.key : 'word'}
            group={entryGroup}
            language={lang}
            book={wordBook}
            findingBook={!book && shelfRead?.reading === true}
            splitting={splitting}
            chapterOf={wordChapterOf}
            onReadThere={readThere}
            family={
              // A language without family data has no Family tab at all (story Q7). A language with it has the tab from
              // the start, while its file still loads, so the tabs do not move under a finger on its way to Forms.
              hasFamilies(lang) && families !== null ? (definition) => !families ? <p class="vt-word-empty">Looking up…</p> : (
                <FamilyTree
                  definition={definition}
                  data={families}
                  word={entryGroup.key}
                  language={lang}
                  book={book}
                  splitting={splitting}
                  position={position}
                  // A family file writes a word as Wiktionary does (German Haus); the reader's words are kept by key (haus).
                  isMet={(word) => isMet(wordKeyOf(word, lang))}
                  groupOf={(word) => groupOf(wordKeyOf(word, lang))}
                  onOpenEntry={(word, definition) => openLinked(wordKeyOf(word, lang), 'family', definition)}
                />
              ) : null
            }
            // Opened from the word panel while reading, the word's page goes back where the reader came from, the book
            // (Ane, 9 Dec): "Back to list" led to a list they never opened.
            backLabel={entries.length > 1 ? `Back to ${entries.at(-2)}` : openPhrase ? `Back to ${openPhrase.text}` : openedFromCard.current ? backToBook(book) : 'Back to Vocabulary'}
            onBack={() => {
              if (entries.length === 1 && openPhrase === null && openedFromCard.current) return void (panel.value = null);
              if (entries.length === 1) setCameBackTo(entries[0]!);
              stepBack();
            }}
            onOpenWord={(word, definition) => openLinked(word, 'history', definition)}
            shownDefinition={shownDefinition}
            startTab={startTab}
          />
        </>
      )}
      {/* Last in the panel, so that opening it puts focus on its first control, not on the edge. With a word open beside
          the list (VT10) the edge sets that wider width, kept apart from the list's alone (vocab-panel.css --vt-wide). */}
      {wordBeside ? (
        <PanelResizer key="word" panel={panelElement} place={VOCAB_WORD_PLACE} property="--hl-vocab-word-width" />
      ) : (
        <PanelResizer key="list" panel={panelElement} />
      )}
    </div>
  );

  function levelNameOf(level: Level): string {
    return config.find((l) => l.id === level)?.name ?? '';
  }
}

/** How much of this book's text the reader has marked Known, and when they began (story GT3); then the note (PG4). */
/** The share's room while the book is counted: drawn hidden, at the size it will have. */
const NOTHING_COUNTED: Coverage = { total: 0, shares: [] };

/**
 * The share of the book marked Known, or its room while the book is still being read through (the panel opened right
 * after the book): the share then fades in there once counted. Before, the list was drawn at the top and pushed 139 px
 * down a moment later (launch checklist F4 and F6, 20 Dec 2026).
 */
function ShareRoom({ coverage, book, reading }: { coverage: Coverage | null; book: Book | null; reading: string }): JSX.Element {
  const waited = useRef(false);
  if (coverage) {
    return (
      <div class={waited.current ? 'hl-arrived' : undefined}>
        <ShareLine coverage={coverage} book={book} />
      </div>
    );
  }
  waited.current = true;
  return (
    <div class="vt-share-waiting">
      <div class="vt-share-ghost" aria-hidden="true" inert>
        <ShareLine coverage={NOTHING_COUNTED} book={book} waiting />
      </div>
      {/* "Reading through the book…" in the share's room, not on a line of its own above it: a quick read added the
          line and took it away a frame later, moving everything under it twice. */}
      {reading && <p class="vt-info vocab-scan-status hl-wait-words">{reading}</p>}
    </div>
  );
}

function ShareLine({ coverage, book, waiting = false }: { coverage: Coverage; book: Book | null; waiting?: boolean }): JSX.Element {
  // Dated (R21 B): "40% on 4 October", the day the book was first opened; a book kept before that was says "when you began".
  // Waiting (hidden, keeping the room), the day is not known yet but its line will be there once the book is counted.
  const began = openBookBegan() ?? (waiting ? { start: { known: 0 }, at: null } : null);
  return (
    <KnownTextShare known={knownShare(coverage)} before={began && { share: began.start.known, when: began.at === null ? 'when you began' : `on ${dateSaid(began.at)}` }} strip={stripOf(book, null)}>
      {book && <KnownNote book={book} />}
    </KnownTextShare>
  );
}

/** Recent's days (VT3): a heading per day that sticks while its words scroll, with the day, its count and the chapters read. */
function DayList(props: {
  days: DayPart<WordGroup>[];
  /** The rows before this many are behind Show earlier: days wholly before it are left out, the day it falls in keeps its heading. */
  from: number;
  limit: number;
  rowProps: RowProps;
  dayLine: (day: string) => string;
  atOnce: (group: WordGroup, day: string | null) => boolean;
}): JSX.Element {
  const { days, from, limit, rowProps, dayLine, atOnce } = props;
  let skip = from;
  let left = limit - from;
  const now = Date.now();
  return (
    <>
      {days.map((part) => {
        if (left <= 0) return null;
        const skipped = Math.min(skip, part.items.length);
        skip -= skipped;
        if (skipped === part.items.length) return null;
        const items = part.items.slice(skipped, skipped + left);
        left -= items.length;
        const line = part.day === null ? '' : dayLine(part.day);
        return (
          <section key={part.day ?? 'earlier'} class="vt-day" aria-label={dayTitle(part, now)}>
            <h3 class="vt-day-head">
              {/* The app's words keep their own order in a right-to-left book's list (R23 youssef-13), the book's in them theirs. */}
              <span class="vt-day-name" dir="ltr">
                {dayTitle(part, now)}
              </span>
              {part.unmarked ? <span class="vt-day-count">{formatCount(part.items.length)}</span> : <DayCount count={countByHow(part.items, (group) => atOnce(group, part.day))} />}
              {line && (
                <span class="vt-day-line" dir="ltr">
                  {withBookText(line)}
                </span>
              )}
            </h3>
            <WordList groups={items} {...rowProps} />
          </section>
        );
      })}
    </>
  );
}

/**
 * A day's count (R21 B, graham-21): the words marked one by one, then those marked all at once, in words: "6 words, plus
 * 74 marked all at once", or "74 marked all at once" alone (B-025: readers could not read the stack icon of "6 ≡ 74"). The phrase is
 * History's own. A day with only words marked one by one shows the number alone.
 */
function DayCount({ count }: { count: { oneByOne: number; atOnce: number } }): JSX.Element {
  const { oneByOne, atOnce } = count;
  if (atOnce === 0) return <span class="vt-day-count">{formatCount(oneByOne)}</span>;
  return (
    <span class="vt-day-count">
      {oneByOne > 0 && <>{formatCount(oneByOne)} {oneByOne === 1 ? 'word' : 'words'}, plus </>}
      {formatCount(atOnce)} marked all at once
    </span>
  );
}

/** A word never given a level: Unknown, with no date its level was set. */
function neverMarked(language: string, word: string): boolean {
  return vocabulary.level(language, word) === 0 && vocabulary.changedAt(language, vocabulary.levelWord(language, word)) === undefined;
}

/** "Today", "Yesterday", "Thursday 3 December", "Earlier" for saved words with no date, "Not marked yet" for the rest. */
function dayTitle(part: DayPart<unknown>, now: number): string {
  if (part.unmarked) return 'Not marked yet';
  if (part.day === null || part.at === null) return 'Earlier';
  if (part.day === dayOf(now)) return 'Today';
  if (part.day === dayOf(now - 24 * 60 * 60 * 1000)) return 'Yesterday';
  return dayName(part.at, now);
}

/**
 * A row's level: its dictionary form's. A form the panel grouped under a dictionary form the saved levels do not
 * follow (yet) has a level of its own: the row then takes the first form's with a level.
 */

/** "All | No translation (N)" above the phrase list (PD6): two joined buttons, N the phrases with none. */
function MissingFilter({ count, on, onPick }: { count: number; on: boolean; onPick(on: boolean): void }): JSX.Element {
  return (
    <div class="joined-row vb-missing-filter" role="group" aria-label="Show phrases">
      <button type="button" aria-pressed={!on} onClick={() => on && onPick(false)}>
        <span class="cell-label">All</span>
      </button>
      <button type="button" aria-pressed={on} onClick={() => !on && onPick(true)}>
        <span class="cell-label">No definition ({count})</span>
      </button>
    </div>
  );
}

/**
 * "Find names in this book": runs the search here (the one Settings runs,
 * names.ts) and shows its progress; the names found are confirmed in Settings
 * → Word corrections, which the result opens. Without the Chinese word data
 * the search cannot run, and the button opens Settings, which says why.
 */
/** How many words are ignored: kept as names, or ignored in a sort. */
function ignoredCount(lang: string, names: readonly string[]): number {
  void notForMeVersion.value;
  return names.length + notForMe(lang).size;
}

/**
 * Every ignored word in one list (one Ignore, Ane 6 Dec): those ignored from the reading panel, kept as names with
 * their capitals, and those ignored in a sort (story SP11). "3 words ignored", or "Ignored words" in ⋯, opens the
 * list; Stop ignoring takes a word back to the levels as unknown.
 */
function IgnoredRow({ lang, names, open, asked, onToggle }: { lang: string; names: readonly string[]; open: boolean; asked: number; onToggle(): void }): JSX.Element | null {
  void notForMeVersion.value;
  const list = useRef<HTMLUListElement>(null);
  // Opened, the list is brought into view: it sits under the word list, at the panel's foot.
  useEffect(() => {
    if (open) list.current?.scrollIntoView?.({ block: 'nearest' });
  }, [open, asked]);
  const words: { text: string; stop(): void }[] = [
    ...names.map((name) => ({ text: name, stop: () => removeName(lang, name, name) })),
    ...[...notForMe(lang)].map((word) => ({ text: word, stop: () => setNotForMe(lang, [word], false) })),
  ].sort((a, b) => a.text.localeCompare(b.text, lang));
  if (words.length === 0) return null;
  return (
    <div class="vocab-names-row vocab-aside">
      <button type="button" class="vb-show-more vocab-names-btn" aria-expanded={open} onClick={onToggle}>
        {formatCount(words.length)} {words.length === 1 ? 'word' : 'words'} ignored
      </button>
      {open && (
        <ul ref={list} class="vocab-aside-list">
          {words.map((word) => (
            <li key={word.text}>
              <span class="book-lang" lang={lang}>
                {word.text}
              </span>
              <button
                type="button"
                class="btn-secondary btn-small"
                onClick={() => {
                  word.stop();
                  keepInView(list.current);
                }}
              >
                Stop ignoring
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * Keep the ignored list in view while the word list fills again after Stop ignoring (the word goes back into it), so
 * the next word can be taken back without scrolling down again. Watches for a short while, as the list fills late.
 */
function keepInView(element: HTMLElement | null): void {
  if (!element) return;
  const until = performance.now() + 800;
  const check = () => {
    if (!element.isConnected) return;
    const box = element.getBoundingClientRect();
    const view = scrollerOf(element)?.getBoundingClientRect() ?? { top: 0, bottom: innerHeight };
    if (box.bottom < view.top || box.top > view.bottom) element.scrollIntoView?.({ block: 'nearest' });
    if (performance.now() < until) requestAnimationFrame(check);
  };
  requestAnimationFrame(check);
}

/** The nearest ancestor that scrolls up and down. */
function scrollerOf(element: HTMLElement): HTMLElement | null {
  for (let at = element.parentElement; at; at = at.parentElement) if (/(auto|scroll)/.test(getComputedStyle(at).overflowY)) return at;
  return null;
}

function FindNames({ book, lang }: { book: Book; lang: string }): JSX.Element {
  const search = nameSearchOf(book, lang);
  // Shown as it runs; said (from a region there from the start of the search) when it starts and when it ends.
  const live = (text: string, said: string) => (
    <>
      <span class="vocab-names-status">{text}</span>
      <LiveRegion text={said} />
    </>
  );
  if (search.kind === 'running') return live(`Scanning the book for names… ${percentText(search.progress)}`, 'Scanning the book for names…');
  if (search.kind === 'done') {
    const n = search.names.length;
    if (n === 0) return live('HiLight found no likely names in this book.', 'HiLight found no likely names in this book.');
    return (
      <button type="button" class="vb-show-more vocab-find-names-btn" title="Check the names in Settings, under Language" onClick={openCorrectionSettings}>
        {`Check ${formatCount(n)} likely ${n === 1 ? 'name' : 'names'}`}
      </button>
    );
  }
  const runHere = canSuggestNames(lang);
  return (
    <button
      type="button"
      class="vb-show-more vocab-find-names-btn"
      title={runHere ? 'Scan this book for character and place names' : 'Open Settings, under Language, to look through this book for names'}
      onClick={() => (runHere ? startNameSearch(book, lang) : openCorrectionSettings())}
    >
      Find names in this book
    </button>
  );
}

/** Why the phrase list is empty. */
function phraseEmpty(total: number, filter: Filter, query: string, hasBook: boolean): JSX.Element | string {
  if (total === 0) return <EmptyPlace drawing="phrases" text={`No phrases yet. ${pointsWithMouse() ? 'Drag across words in the book' : 'Hold a word in the book and slide along the line'}, then give the phrase a level.`} hasBook={hasBook} />;
  if (query) return `No phrases match “${query}” with these filters.`;
  if (filter === 0) return 'A phrase is saved only once you give it a level, so no phrase is Unknown.';
  return 'No phrases match the current filters.';
}

/**
 * An empty list with nothing to filter (rule B5): the shared empty page, as Practice, Sort words and the Reading log
 * have it (a drawing, one line, one button; design check, 17 Dec, F-2), with the way back to the book when one is open.
 */
function EmptyPlace({ text, hasBook, drawing = 'vocabulary' }: { text: string; hasBook: boolean; drawing?: EmptyDrawing }): JSX.Element {
  return <EmptyPage drawing={drawing} line={text} button={hasBook ? { label: 'Back to the book', onClick: () => (panel.value = null) } : null} />;
}

function emptyMessage(inBook: boolean, scan: Scan | null, total: number, filter: Filter, query: string, hasBook = true, filtered = filter !== 'all'): JSX.Element | string {
  if (inBook && scan && !scan.index) return 'Listing the words in the book…';
  if (inBook && total === 0) {
    return (
      <>
        No readable words were found in this book.
        <br />
        Close the book to see all your saved words.
      </>
    );
  }
  if (total === 0) return <EmptyPlace text={`No words yet. While you read, ${howToMarkAWord()}.`} hasBook={hasBook} />;
  if (filter === 0 && !inBook) {
    // Unknown words are listed only with a book open, from its text.
    return hasBook
      ? 'Unknown words are not saved in your vocabulary list.'
      : 'Unknown words are not saved in your vocabulary list. Open a book to browse the unknown words in it.';
  }
  // With a book open the list holds that book's words: a word saved from another book is not among them (R21, graham-3).
  if (query && !filtered) return inBook ? `No words in this book match “${query}”.` : `No words match “${query}”.`;
  if (query) return `No words match “${query}” with these filters.`;
  return 'No words match the current filters.';
}

// ─── Who marked the words (story KW12) ────────────────────────────────

type MarkedFilter = 'you' | MarkedHow;
const MARKED_HOW: readonly MarkedHow[] = ['read-past', 'rest-of-chapter', 'copy'];
const MARKED_FILTERS: readonly PickOneOption<MarkedFilter>[] = [
  { value: 'you', label: 'By you' },
  { value: 'read-past', label: 'By turning the page', title: 'Marked when you turned the page' },
  { value: 'rest-of-chapter', label: 'Rest of chapter', title: 'Marked with the rest of a chapter' },
  { value: 'copy', label: 'Backup', title: 'Came from a backup' },
];
/** The ⋯ menu's rows that show only the words marked one way. */
const MARKED_MENU: Record<MarkedFilter, string> = {
  you: 'Only words you marked',
  'read-past': 'Only words marked when you turned the page',
  'rest-of-chapter': 'Only words marked with the rest of a chapter',
  copy: 'Only words from a backup',
};
const MARKED_ICON: Record<MarkedFilter, IconName> = { you: 'check', 'read-past': 'open-book', 'rest-of-chapter': 'mark-known', copy: 'copies' };
const MARKED_SAID: Record<MarkedFilter, string> = {
  you: 'you marked',
  'read-past': 'marked when you turned the page',
  'rest-of-chapter': 'marked with the rest of a chapter',
  copy: 'that came from a backup',
};


function markedAs(marked: Record<MarkedHow, Set<string>>, filter: MarkedFilter, lang: string, word: string): boolean {
  if (filter !== 'you') return marked[filter].has(word);
  return vocabulary.level(lang, word) !== 0 && !MARKED_HOW.some((how) => marked[how].has(word));
}

