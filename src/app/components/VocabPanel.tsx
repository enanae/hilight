/**
 * Vocabulary (stories VT1 to VT16): the reader's words, those of the open book or all saved when none is open, by
 * dictionary form. Two surfaces: a top bar and a bottom bar that stay put on the desk tone, and the list between them
 * on paper, which alone scrolls (VT16). The top bar holds the title with Words / Phrases, the search with Choose, the
 * share of the book's text known, and the order (Recent, Most frequent, A to Z); the bottom bar the level row and Close.
 */
import { PlacedMessage } from './PlacedMessage';
import { percentText } from '../percent';
import { ROW_DWELL_MS } from './vocab/meaning';
import { LiveRegion } from './LiveRegion';
import type { JSX } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { fetchLemmas } from '../../dictionary/lookup';
import { normalizeWord } from '../../text/tokenizer';
import { displayLevel } from '../../levels/config';
import { KNOWN, UNKNOWN, type Book, type Level, type WordLevel } from '../../types';
import { countsFrom, scanBookIndex, withoutAccents, wordsInSentencesWith, type BookIndex } from '../../vocab/book-scan';
import { getLemmas, putLemmas } from '../../vocab/db';
import { groupWords, type WordGroup } from '../../vocab/groups';
import { giveLevel, ignoreRows } from '../choose-words';
import { ReviewSheet } from './vocab/ReviewSheet';
import { bookCoverage, knownShare, type Coverage } from '../../vocab/coverage';
import { listView, type ListOrder } from '../../vocab/list-view';
import type { DayPart } from '../../vocab/recent';
import type { Occurrence } from '../../vocab/occurrences';
import { dayName, dayOf, dayReading, lastChangeDates } from '../../diary/sittings';
import { bookIdOf, sittings } from '../diary';
import { chapterNamer, dayChaptersText } from '../chapter-names';
import { storyChapters } from '../chapter-place';
import { openStory } from '../story-range';
import { formatCount } from '../format';
import { offPath, shownLevels } from '../level-order';
import { digitOf } from '../popup-keys';
import { listKeyAction } from './vocab/list-keys';
import { Icon } from './Icon';
import { ActionMenu, type MenuAction } from './ActionMenu';
import { PanelResizer } from './PanelResizer';
import { FrameHandle, FrameLastRow } from './frame/FrameParts';
import { useBackCloses } from '../back-closes';
import { vocabulary } from '../../vocab/vocabulary';
import { reader } from '../actions';
import { correctionsOf, openCorrectionSettings, removeName } from '../corrections';
import { useFocusReturn } from '../focus';
import { canSuggestNames, suggestsNames } from '../names';
import { notForMe, notForMeVersion, setNotForMe } from '../../vocab/not-for-me';
import { nameSearchOf, startNameSearch } from '../name-search';
import { definition, language, lastLooked, levels, modal, panel, vocabularySeek, sayInPlace, showError, vocabFilter, vocabularyVersion, wordSplitting } from '../state';
import { hasFamilies } from '../../families/families';
import { FamilyTree, useFamilies } from './vocab/FamilyTree';
import { WordSheet, type WordSteps } from './vocab/WordSheet';
import { PhraseView } from './vocab/PhraseView';
import { useCompactBar } from './vocab/use-fold';
import { PHONE_UPRIGHT, SIDE_BY_SIDE, useMediaQuery } from '../use-media';
import { say } from '../announce';
import { levelSet } from '../../sound/feedback';
import { LevelFilter } from './vocab/LevelFilter';
import { PickOne, type PickOneOption } from './PickOne';
import { markedByVersion, wordsMarked, type MarkedHow } from '../../vocab/marked-by';
import { KnownNote } from './vocab/KnownNote';
import { levelName } from './LevelMark';
import { openBookStart } from '../book-words';
import { WordList, type RowProps } from './vocab/WordList';
import { PhraseList } from './vocab/PhraseList';
import { phraseStore, phrasesVersion, type SavedPhrase } from '../../phrases/store';
import { forms } from '../../phrases/forms';
import { lacksDefinition } from '../../phrases/definition';
import { notes } from '../../notes/notes';
import { notesVersion } from '../../notes/store';
import { useSwipeDownToClose } from '../swipe-close';
import { howToMarkAWord } from '../gesture-scheme';
import { pointsWithMouse } from '../input-modality';

/** The key of the message about the whole list (round A): an Undo after changing many words, at the top of the list. */
export const ALL_ROWS = '*all';
/** Rows rendered at first and added by each "Show more". */
const PAGE = 300;
/** The most dictionary forms looked up in one visit of the panel, and how many at a time (the dictionary refuses bursts). */
const LEMMA_BUDGET = 30;
const LEMMA_BATCH = 2;
/** How many rows show above the word Vocabulary opens on, so that it reads as a place in the list (story VT7). */
const ROWS_ABOVE = 3;
/** Below this window width the panel covers the book: "Open in book" closes it to show the place. */
const COVERS_BOOK_PX = 700;

type Filter = 'all' | Level;

/** The orders offered: Most frequent only with a book open (VT3, VT12); phrases are not counted in a book. */
const ORDER_NAMES: Record<ListOrder, string> = { recent: 'Recent', frequent: 'Most frequent', az: 'A to Z' };

/** One read of one book in one language with one word splitting (book-scan.ts); `index` is null while it runs. */
interface Scan {
  book: Book;
  language: string;
  splitting: number;
  progress: number;
  index: BookIndex | null;
}

export function VocabPanel(): JSX.Element {
  const open = panel.value === 'vocab';
  const lang = language.value;
  const book = reader.book.value;
  const version = vocabularyVersion.value;
  const splitting = wordSplitting.value.count;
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
  // The word the list is opening on (story VT7), until the list has settled or the reader takes over.
  const [goingTo, setGoingTo] = useState<string | null>(null);
  // The row the keys are on (story W2), by its key: shown with a blue edge.
  const [focused, setFocused] = useState<string | null>(null);
  // The entries opened, the one shown last: a relative's entry opened from a family goes back to the word it was opened from.
  const [entries, setEntries] = useState<readonly string[]>([]);
  const entry = entries.at(-1) ?? null;
  const setEntry = (word: string | null) => setEntries(word === null ? [] : [word]);
  const [lemmas, setLemmas] = useState<ReadonlyMap<string, string | null>>(new Map());
  const [scanState, setScan] = useState<Scan | null>(null);
  // Words given a new level while the panel is open stay listed until the list is rebuilt, so one that leaves the filter does not vanish.
  const [pinned, setPinned] = useState<ReadonlySet<string>>(new Set());
  const panelElement = useRef<HTMLDivElement>(null);
  useSwipeDownToClose(panelElement, () => (panel.value = null));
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
  const [reviewing, setReviewing] = useState(false);
  useBackCloses(open && chosen !== null && !reviewing, () => setChosen(null));
  useBackCloses(open && reviewing, () => setReviewing(false));
  useBackCloses(open && openPhraseId !== null, () => setOpenPhraseId(null));
  useBackCloses(open && entries.length > 0, () => setEntries((now) => now.slice(0, -1)));

  // A read of another book or language, or made before an analyser was loaded or unloaded, is stale.
  const scan = scanState?.book === book && scanState.language === lang && scanState.splitting === splitting ? scanState : null;
  const index = scan?.index ?? null;
  const bookWords = index?.words ?? null;
  // The open book's words when a book is open, all saved words when none is (VT1).
  const bookMode = book !== null;
  const order: ListOrder = chosenOrder === 'frequent' && (!bookMode || kind === 'phrases') ? 'recent' : chosenOrder;

  function startScan(target: Book): void {
    const isCurrent = (s: Scan | null): s is Scan => s?.book === target && s.language === lang && s.splitting === splitting;
    setScan({ book: target, language: lang, splitting, progress: 0, index: null });
    scanBookIndex(target, lang, (progress) => setScan((s) => (isCurrent(s) ? { ...s, progress } : s)))
      .catch((): BookIndex => ({ words: new Map(), sections: [], sentences: [] }))
      .then((found) => setScan((s) => (isCurrent(s) ? { ...s, index: found } : s)));
  }

  // On opening, and when the book or language changes while open: clear the search, close any word, and go to the
  // word looked at last, with no word panel open (VT7).
  useEffect(() => {
    setPinned(new Set());
    if (!open) return;
    setSearch('');
    setLimit(PAGE);
    setFocused(null);
    setEntries([]);
    setShownPhrase(null);
    setOpenPhraseId(null);
    setChosen(null);
    setReviewing(false);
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
  // The seek last acted on: a seek set just before the panel opens (openVocabularyAt) is acted on once it is open.
  const sought = useRef<typeof seek>(null);
  useEffect(() => {
    if (!open || !seek || seek.language !== lang || sought.current === seek) return;
    sought.current = seek;
    setEntries([]);
    setFocused(null);
    if (seek.phraseId) {
      refilter(() => {
        setKind('phrases');
        setFilter('all');
        setSearch('');
      });
      setShownPhrase(seek.phraseId);
      return;
    }
    setShownPhrase(null);
    setKind('words');
    setSearch('');
    seeking.current = seek.word;
    setGoingTo(seek.word);
    // A tap on a word outside the book opens its page too (R18 Q5).
    if (seek.page) setEntry(seek.word);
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

  useEffect(() => {
    if (open && book && !scan) startScan(book);
  }, [open, book, lang, splitting]);
  // Load the cached dictionary forms; the missing ones of saved words are fetched for the rows on screen (below).
  const [lemmasLoaded, setLemmasLoaded] = useState(false);
  const lemmasNow = useRef(lemmas);
  lemmasNow.current = lemmas;
  useEffect(() => {
    setLemmasLoaded(false);
    if (!open) return;
    let stale = false;
    setLemmas(new Map());
    getLemmas(lang)
      .catch(() => new Map<string, string | null>())
      .then((cached) => {
        if (stale) return;
        setLemmas(cached);
        setLemmasLoaded(true);
      });
    return () => void (stale = true);
  }, [open, lang]);

  // The dictionary forms of the saved words on screen, a few at a time, at most LEMMA_BUDGET a visit; stopped when the panel closes.
  useEffect(() => {
    if (!open || !lemmasLoaded) return;
    const root = panelElement.current?.querySelector<HTMLElement>('.vocab-scroll');
    if (!root) return;
    const controller = new AbortController();
    const asked = new Set<string>();
    const queue: string[] = [];
    let running = false;
    let spent = 0;
    const pump = async () => {
      if (running) return;
      running = true;
      while (queue.length > 0 && spent < LEMMA_BUDGET && !controller.signal.aborted && navigator.onLine) {
        const batch = queue.splice(0, Math.min(LEMMA_BATCH, LEMMA_BUDGET - spent));
        spent += batch.length;
        const found = await fetchLemmas(lang, batch, { signal: controller.signal }).catch(() => new Map<string, string | null>());
        if (controller.signal.aborted) break;
        if (found.size === 0) continue;
        putLemmas(lang, found).catch(() => {});
        // The saved levels follow the forms found (vocabulary.ts).
        for (const [word, lemma] of found) if (lemma) forms.learn(lang, word, lemma);
        setLemmas((current) => new Map([...current, ...found]));
      }
      running = false;
    };
    const want = (row: Element) => {
      const word = (row as HTMLElement).dataset.word;
      if (!word || asked.has(word) || lemmasNow.current.has(word) || vocabulary.level(lang, word) === 0) return;
      asked.add(word);
      queue.push(word);
    };
    const rows = () => root.querySelectorAll('.vb-row[data-word]');
    if (typeof IntersectionObserver === 'undefined') {
      // No way to tell what is on screen: the first rows.
      [...rows()].slice(0, LEMMA_BUDGET).forEach(want);
      void pump();
      return () => controller.abort();
    }
    // A row is asked for once it has stayed on screen a moment (ROW_DWELL_MS), so that rows flicked past are not.
    const dwelling = new Map<Element, ReturnType<typeof setTimeout>>();
    const seen = new IntersectionObserver(
      (entries) => {
        for (const item of entries) {
          clearTimeout(dwelling.get(item.target));
          dwelling.delete(item.target);
          if (!item.isIntersecting) continue;
          dwelling.set(
            item.target,
            setTimeout(() => {
              dwelling.delete(item.target);
              want(item.target);
              void pump();
            }, ROW_DWELL_MS),
          );
        }
      },
      { root },
    );
    const watched = new WeakSet<Element>();
    const watch = () => {
      for (const row of rows()) {
        if (watched.has(row)) continue;
        watched.add(row);
        seen.observe(row);
      }
    };
    watch();
    // Rows added later (another filter, "Show more") are watched too.
    const added = new MutationObserver(watch);
    added.observe(root, { childList: true, subtree: true });
    return () => {
      controller.abort();
      for (const timer of dwelling.values()) clearTimeout(timer);
      seen.disconnect();
      added.disconnect();
    };
  }, [open, lang, lemmasLoaded]);

  // Notes on words: listed with the saved words (a word needs no level to have one), and found by the search.
  const noteVer = notesVersion.value;
  useEffect(() => {
    if (open) void notes.load(lang).then(() => notesVersion.value++);
  }, [open, lang]);
  const noteQuery = search.trim().toLowerCase();
  const noteMatches = (word: string) => noteQuery !== '' && (notes.get(lang, word)?.toLowerCase().includes(noteQuery) ?? false);

  // Names are not vocabulary: the book scan leaves them out, and saved words that are names are not listed.
  const names = correctionsOf(lang).names;
  // As in CorrectionSettings, which offers the search.
  const findNames = book !== null && suggestsNames(lang);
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
      if (names.length === 0) return all;
      const nameSet = new Set(names);
      return all.filter((w) => !nameSet.has(w.word));
    }
    return bookWords ? Array.from(bookWords.keys(), (word) => ({ word, level: vocabulary.level(lang, word) })) : [];
  }, [bookMode, bookWords, lang, version, pinned, names, noteVer]);

  // Saved phrases of this language, newest first (loaded when the panel opens).
  const phraseVer = phrasesVersion.value;
  useEffect(() => {
    if (open) void phraseStore.load(lang).then(() => phrasesVersion.value++);
  }, [open, lang]);
  const phraseQuery = search.trim().toLowerCase();
  const phraseMatches = (p: SavedPhrase) =>
    !phraseQuery || [p.text, p.translation, p.definition?.text, p.definition?.head, p.sentence, p.note].some((t) => t?.toLowerCase().includes(phraseQuery));
  const savedPhrases = useMemo(() => phraseStore.list(lang), [lang, phraseVer]);
  // "All | No translation" (PD6): the phrases with none, and those filled in while this view is on, so that a row just
  // filled stays under the finger.
  const [missingOnly, setMissingOnly] = useState<ReadonlySet<string> | null>(null);
  const missingCount = useMemo(() => savedPhrases.filter(lacksDefinition).length, [savedPhrases]);
  const visiblePhrases = useMemo(() => {
    const shown = savedPhrases.filter(
      (p) => (filter === 'all' || displayLevel(config, p.level) === filter) && phraseMatches(p) && (!missingOnly || missingOnly.has(p.id) || lacksDefinition(p)),
    );
    // Recent: newest first, as the store keeps them; A to Z by the phrase.
    if (order !== 'az') return shown;
    const collator = new Intl.Collator(lang);
    return [...shown].sort((a, b) => collator.compare(a.text, b.text));
  }, [savedPhrases, filter, phraseQuery, config, missingOnly, order, lang]);
  const phraseLevelCounts = useMemo(() => {
    const tally = new Map<Level, number>();
    for (const p of savedPhrases) {
      if (!phraseMatches(p) || (missingOnly && !missingOnly.has(p.id) && !lacksDefinition(p))) continue;
      const shown = displayLevel(config, p.level);
      tally.set(shown, (tally.get(shown) ?? 0) + 1);
    }
    return tally;
  }, [savedPhrases, phraseQuery, config, missingOnly]);
  const showingPhrases = kind === 'phrases';
  // A search under Words also says how many saved phrases it finds, one press from them (R18 walkthrough).
  const phrasesFound = phraseQuery ? savedPhrases.filter(phraseMatches).length : 0;

  const query = normalizeWord(search, lang);
  // Found without its accents too: "embucado" finds "embuçado" (R17, Sofia), "lodz" finds "łódź".
  const foldedQuery = withoutAccents(query);
  // Every row, grouped before the search so that a row keeps all its forms whatever is typed.
  const allGroups = useMemo(() => {
    // The forms the saved levels follow group words too, where the panel's own lemmas do not know them.
    const known = new Map(lemmas);
    for (const w of words) {
      const key = vocabulary.levelWord(lang, w.word);
      if (key !== w.word && !known.get(w.word)) known.set(w.word, key);
    }
    return groupWords(words, known, undefined, lang);
  }, [words, lemmas, lang]);
  const levelOfGroup = (group: WordGroup) => displayLevel(config, groupLevel(lang, group));
  const isPinned = (group: WordGroup) => pinned.has(group.key) || group.words.some((w) => pinned.has(w.word));
  const matchesText = (group: WordGroup) =>
    (!query && !noteQuery) || [group.key, ...group.words.map((w) => w.word)].some((w) => (query !== '' && withoutAccents(w).includes(foldedQuery)) || noteMatches(w));
  // With a book open, a search also finds the reader's words met in the sentences that hold the text typed (VT5).
  const sentenceWords = useMemo(() => (index && search.trim() ? wordsInSentencesWith(index, search) : null), [index, search]);
  // When each row's level was last set (VT3): the vocabulary's own date, else the reading diary's.
  const diaryDates = useMemo(() => (open ? lastChangeDates(sittings.value, lang) : new Map<string, number>()), [open, lang, sittings.value]);
  // Each row's date is read once while the list is shown, so that a word given a level does not jump to Today under
  // the finger (design rule 2); the list takes the new order when it is rebuilt (opened again, another filter or order).
  const datesShown = useRef(new Map<string, number | undefined>());
  // Likewise whether each row was never marked, so that a row marked under "Not marked yet" stays there (R19 Q2).
  const unmarkedShown = useRef(new Map<string, boolean>());
  const neverMarkedRow = (group: WordGroup) => {
    const seen = unmarkedShown.current.get(group.key);
    // A word pointed at in the book is read afresh: the click that points at it may have marked it.
    const sought = seeking.current !== null && (group.key === seeking.current || group.words.some((w) => w.word === seeking.current));
    if (seen !== undefined && !sought) return seen;
    if (sought) datesShown.current.delete(group.key);
    const now = groupLevel(lang, group) === 0 && dateOf(group) === undefined;
    unmarkedShown.current.set(group.key, now);
    return now;
  };
  const datesFor = useRef<unknown[]>([]);
  if (datesFor.current[0] !== open || datesFor.current[1] !== book || datesFor.current[2] !== lang) {
    datesFor.current = [open, book, lang];
    datesShown.current = new Map();
    unmarkedShown.current = new Map();
  }
  const dateOf = (group: WordGroup) => {
    if (datesShown.current.has(group.key)) return datesShown.current.get(group.key);
    const at = dateNow(group);
    datesShown.current.set(group.key, at);
    return at;
  };
  const dateNow = (group: WordGroup) => {
    let newest: number | undefined;
    for (const word of [group.key, ...group.words.map((w) => w.word)]) {
      const key = vocabulary.levelWord(lang, word);
      const at = vocabulary.changedAt(lang, key) ?? diaryDates.get(key) ?? diaryDates.get(word);
      if (at !== undefined && (newest === undefined || at > newest)) newest = at;
    }
    return newest;
  };
  // The words the app marked, by how (KW12): the row of choices is there only when it marked any.
  const markedVersion = markedByVersion.value;
  const marked = useMemo(() => appMarked(lang), [lang, version, markedVersion]);
  const anyMarked = MARKED_HOW.some((how) => marked[how].size > 0);
  useEffect(() => {
    if (!anyMarked && markedFilter !== null) setMarkedFilter(null);
  }, [anyMarked, markedFilter]);
  // Most frequent: how often each word comes up from the reader's place to the end of the book.
  const position = book ? reader.position() : null;
  const placeSection = position?.sectionIndex ?? 0;
  const fromHere = useMemo(() => (index && order === 'frequent' ? countsFrom(index, placeSection) : null), [index, order, placeSection]);
  const countFrom = (group: WordGroup) => group.words.reduce((sum, w) => sum + (fromHere?.get(w.word) ?? 0), 0);
  const view = useMemo(
    () =>
      listView({
        rows: markedFilter && marked ? allGroups.filter((group) => markedAs(marked, markedFilter, lang, vocabulary.levelWord(lang, group.key))) : allGroups,
        levelOf: levelOfGroup,
        matchesText,
        sentenceWords,
        filter,
        order,
        dateOf,
        countFrom,
        pinned: isPinned,
        hideUnmarked: bookMode && !query && !noteQuery,
        neverMarked: neverMarkedRow,
        collator: new Intl.Collator(lang),
      }),
    // goingTo: a word pointed at in the book is read afresh (neverMarkedRow).
    [allGroups, config, version, query, noteQuery, noteVer, sentenceWords, filter, order, diaryDates, fromHere, pinned, lang, goingTo, markedFilter, marked],
  );
  const groups = view.rows;
  const coverage = useMemo(() => (bookMode && bookWords ? bookCoverage(bookWords, (word) => vocabulary.level(lang, word), config, offPath.value) : null), [bookMode, bookWords, lang, config, version]);
  // A filter for a level that was removed falls back to All; so does Known in Most frequent, which leaves Known out.
  useEffect(() => {
    if (filter !== 'all' && !config.some((level) => level.id === filter)) setFilter('all');
  }, [config, filter]);
  useEffect(() => {
    if (order === 'frequent' && filter === KNOWN && !showingPhrases) setFilter('all');
  }, [order, filter, showingPhrases]);
  const entryGroup = entry === null ? null : (allGroups.find((group) => group.key === entry) ?? { key: entry, words: [{ word: entry, level: vocabulary.level(lang, entry) }] });
  // The open phrase as stored now, so that a level picked in its sheet shows at once; gone once forgotten.
  const openPhrase = openPhraseId === null ? null : (savedPhrases.find((p) => p.id === openPhraseId) ?? null);
  /** Something is open over the list: the list and its bars are left alone until it closes. */
  // On a wide computer the open word or phrase stands beside the list (VT10), which stays in use; elsewhere it covers it.
  const sideBySide = useMediaQuery(SIDE_BY_SIDE);
  const covered = !sideBySide && (entryGroup !== null || openPhrase !== null);
  /** Open a phrase in its sheet (VT9); the list keeps it as the row pointed at. */
  const showPhrase = (id: string) => {
    if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur();
    setShownPhrase(id);
    setOpenPhraseId(id);
    // A phrase picked in the list takes the page's place: a word's page open beside the list (a laptop) closes, or
    // the phrase showed only a click later (R19).
    setEntries([]);
  };
  const families = useFamilies(lang);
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
  const chapterOf = useMemo(() => (book ? chapterNamer(book.toc, lengths && story ? storyChapters(book.toc, lengths, story) : null) : null), [book, lengths, story]);
  const dayLine = (day: string): string => {
    if (!book || !chapterOf) return '';
    const read = dayReading(sittings.value, bookIdOf(book), day);
    return read ? dayChaptersText(chapterOf(read.from), chapterOf(read.to), chapterOf(read.last)) : '';
  };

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
    setPinned(new Set());
    datesShown.current = new Map();
    unmarkedShown.current = new Map();
  }

  // Opening on the word looked at last (story VT7): its row in view, a few rows below the top. The rows change while
  // the book is read and dictionary forms load, so it goes there again until then.
  const listScroll = useRef<HTMLDivElement>(null);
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
          datesShown.current = new Map();
          unmarkedShown.current = new Map();
          setFilter(value);
        };
        if (filter === 'all' && unmarked && view.unmarked > 0) return seekIn(0);
        if (filter !== 'all' && !(filter === 0 && unmarked)) return seekIn('all');
      }
      if (settled) setGoingTo(null);
      return;
    }
    const key = groups[at]!.key;
    if (at >= limit) return setLimit(Math.ceil((at + 1) / PAGE) * PAGE);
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

  /**
   * Start choosing words (VT8). On a phone held upright the title row and the choose bar then stay above the list, so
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
      const said = level === 'ignore' ? `${count} ignored` : `${count} ${rows.length === 1 ? 'is' : 'are'} now ${levelNameOf(level)}`;
      sayInPlace('vocab-row', ALL_ROWS, said, undo);
      say(said);
    } catch {
      showError('Could not save that change. Please try again.');
    }
  }

  /** Open a row's word, and remember it as the word looked at last. */
  function openWord(key: string): void {
    // The search field lets go of the keyboard, or iOS leaves its selection and autocorrect bubble over the word's page.
    if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur();
    setGoingTo(null);
    setFocused(key);
    lastLooked.value = { language: lang, word: key };
    setEntry(key);
  }

  // The list's keys (story W2). Taken before the page's shortcuts, while nothing lies over the list (the word card, a
  // dialog, a menu) and focus is not in a field; from the search, ↓ goes into the list.
  const keyState = useRef({ rows: [] as string[], focused, peeked: null as string | null, entry: entryGroup !== null });
  // A phrase's page is an entry too: Escape goes back from it to the list (R19), as from a word's.
  keyState.current = { rows: showingPhrases ? [] : groups.slice(0, limit).map((group) => group.key), focused, peeked: null, entry: entryGroup !== null || openPhrase !== null };
  const keyActions = useRef<(event: KeyboardEvent) => boolean>(() => false);
  keyActions.current = (event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (definition.value || modal.value || target?.closest('.hl-popup, [role="menu"], select, textarea')) return false;
    if (target?.closest('[aria-haspopup]')) return false;
    const inSearch = target?.matches('input') ?? false;
    // Escape in the search goes back one step, as everywhere else (R19): it clears what was typed, then leaves the
    // field; it closes Vocabulary only from the list.
    if (inSearch && event.key === 'Escape' && !event.ctrlKey && !event.metaKey && !event.altKey) {
      if (search) setSearch('');
      else (target as HTMLInputElement).blur();
      return true;
    }
    if (inSearch && event.key !== 'ArrowDown') return false;
    // Enter on another button of the panel presses that button.
    if (event.key === 'Enter' && target?.closest('button, a') && !target.closest('.vb-row-btn')) return false;
    if (event.ctrlKey || event.metaKey || event.altKey) return false;
    const action = listKeyAction(event.key, digitOf(event), keyState.current);
    if (!action) return false;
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
        if (openPhrase !== null) setOpenPhraseId(null);
        else setEntries(entries.slice(0, -1));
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
  };
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (!keyActions.current(event)) return;
      event.preventDefault();
      event.stopPropagation();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open]);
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

  /** "Open in book": the book at that sentence, the panel closed where it covers the book. */
  function readThere(occurrence: Occurrence): void {
    if (window.innerWidth < COVERS_BOOK_PX) panel.value = null;
    // The place left is kept, with Back to my place, as a jump from Contents keeps it (R19: it was lost).
    const name = chapterOf?.(occurrence.sectionIndex)?.title ?? null;
    // Loaded when used: back-to-place watches the reader from the moment it loads.
    void import('../back-to-place').then(({ goKeepingPlace }) =>
      goKeepingPlace(() => reader.revealWord({ sectionIndex: occurrence.sectionIndex, word: occurrence.word, nth: occurrence.nth }), name),
    );
  }

  /** The phrases before and after the open one, as for a word. */
  const phraseAt = openPhrase ? visiblePhrases.findIndex((p) => p.id === openPhrase.id) : -1;
  const phraseSteps: WordSteps = {
    previous: phraseAt > 0 ? visiblePhrases[phraseAt - 1]!.text : null,
    next: phraseAt >= 0 && phraseAt < visiblePhrases.length - 1 ? visiblePhrases[phraseAt + 1]!.text : null,
    orderName: ORDER_NAMES[order],
    onStep: (text) => {
      const row = visiblePhrases.find((p) => p.text === text);
      if (row) showPhrase(row.id);
    },
  };
  /** A phrase's level, picked in its sheet: saved at once, with the sound and the spoken line a word's gets. */
  async function choosePhraseLevel(row: SavedPhrase, level: Level): Promise<void> {
    await phraseStore.put({ ...row, level });
    levelSet(level);
    say(`${row.text}: ${levelNameOf(level)}`);
  }
  /** Forget this phrase: the sheet closes, and the top of the list says so with Undo. */
  async function forgetPhrase(row: SavedPhrase): Promise<void> {
    setOpenPhraseId(null);
    const removed = await phraseStore.remove(row.language, row.id);
    if (removed) sayInPlace('vocab-row', ALL_ROWS, `Forgot “${removed.text}”`, () => phraseStore.put(removed));
  }

  /** The words before and after the open one in the list's order (VT6): "‹ prohibido" and "asentir ›". */
  const at = entryGroup ? groups.findIndex((group) => group.key === entryGroup.key) : -1;
  const steps: WordSteps = {
    previous: at > 0 ? groups[at - 1]!.key : null,
    next: at >= 0 && at < groups.length - 1 ? groups[at + 1]!.key : null,
    orderName: ORDER_NAMES[order],
    onStep: (word) => {
      setFocused(word);
      lastLooked.value = { language: lang, word };
      setEntries([word]);
    },
  };
  const close = () => (panel.value = null);
  // A phone held upright (VT17): the title row stays at the top of the list; search, share line and order scroll away under it.
  const upright = useMediaQuery(PHONE_UPRIGHT);
  // While words are being chosen, the title row and the choose bar stay above the list.
  const inScroll = upright && chosen === null;
  const shortcuts = useRef<HTMLSpanElement>(null);
  useCompactBar(listScroll, shortcuts, open && inScroll);
  const shareLine = !showingPhrases && !search && coverage && coverage.total > 0 ? <ShareLine coverage={coverage} book={book} /> : null;
  const orders: ListOrder[] = bookMode && !showingPhrases ? ['recent', 'frequent', 'az'] : ['recent', 'az'];
  const shownCount = showingPhrases ? visiblePhrases.length : groups.length;
  const rowProps: RowProps = {
    language: lang,
    levelOf: levelOfGroup,
    focused,
    onOpen: chosen ? toggleChosen : openWord,
    hasNote: (word) => notes.get(lang, word) !== null,
    ...(order === 'frequent' && { timesOf: countFrom }),
    chosen,
  };
  /** The rows chosen, in the list's order, wherever the list has moved since. */
  const chosenRows = chosen ? allGroups.filter((group) => chosen.has(group.key)) : [];
  const reading = bookMode && scan && !index ? (scan.progress > 0 ? `Reading through the book… ${percentText(scan.progress)}` : 'Reading through the book…') : '';
  // The book's words never marked, left out of the list with no level picked (R19 Q2): one press lists them.
  const unmarkedNote = (
    <div class="vt-unmarked">
      <p>
        {formatCount(view.unmarked)} {view.unmarked === 1 ? 'word' : 'words'} in this book not marked yet
      </p>
      <button type="button" class="btn btn-secondary btn-small" onClick={() => refilter(() => setFilter(0))}>
        Show them
      </button>
    </div>
  );
  // Words / Phrases: the tab look, sideways in the title row (shared parts SP2): a 22 px icon beside the word, the soft
  // pill around both on the one chosen.
  const kindRow = (
          <div class="place-tabs place-tabs-sideways vt-kind" role="group" aria-label="Show" inert={covered}>
            {(['words', 'phrases'] as const).map((value) => (
              <button key={value} type="button" class="place-tab" aria-pressed={kind === value} onClick={() => kind !== value && refilter(() => setKind(value))}>
                <Icon name={value === 'words' ? 'tab-word' : 'tab-phrase'} size={22} />
                {/* The bold width is kept for both, so that the other button does not move when one is picked (design rule 2). */}
                <span class="vt-kind-label" data-label={value === 'words' ? 'Words' : 'Phrases'}>
                  {value === 'words' ? 'Words' : 'Phrases'}
                </span>
              </button>
            ))}
          </div>
        );
  // The count lives in the search field, not in the level row (one thing per cell, SP2): "Search 1,335 words".
  const listed = [...(showingPhrases ? phraseLevelCounts : view.counts).values()].reduce((sum, n) => sum + n, 0);
  const noun = showingPhrases ? (listed === 1 ? 'phrase' : 'phrases') : listed === 1 ? 'word' : 'words';
  /** The title row and the bar under it (search, share line, order); on a phone held upright they scroll with the list. */
  const menuActions: MenuAction[] = [
    // Choose several (VT8): tick several words, then give them one level or ignore them, with one Undo.
    ...(showingPhrases ? [] : [{ label: 'Choose several', icon: 'check' as const, run: () => startChoosing() }]),
    { label: 'Export your words', icon: 'share', run: () => void import('../backup').then((m) => m.saveCopy()) },
  ];
  const topParts = (
    <>
      <div class="vocab-header frame-head vt-bar">
        <h2 id="vocab-panel-title" class={'panel-title frame-title'} tabIndex={-1}>
          Vocabulary
        </h2>
        {/* Once the search field has scrolled under the title row, Search (and Choose) fade in where room was kept. */}
        {inScroll && (
          <span ref={shortcuts} class="vt-shortcuts" style={{ opacity: 0, visibility: 'hidden' }} inert={covered}>
            <ActionMenu name="More" actions={menuActions} class="vt-fold-more" />
            <button
              type="button"
              class="btn btn-secondary btn-small vt-search-shortcut"
              aria-label="Search"
              title="Search"
              onClick={() => {
                listScroll.current?.scrollTo({ top: 0, behavior: 'smooth' });
                panelElement.current?.querySelector<HTMLInputElement>('.vocab-search')?.focus({ preventScroll: true });
              }}
            >
              <Icon name="search" size={18} />
            </button>
          </span>
        )}
        {kindRow}
      </div>
      {chosen && (
        <div class="vt-top vt-bar vt-choose-bar" inert={covered || reviewing}>
          <p class="vt-chosen-count" aria-live="polite">
            <b>
              {reviewing ? `${formatCount(chosen.size)} ${chosen.size === 1 ? 'word' : 'words'} chosen` : `${formatCount(chosen.size)} chosen`}
            </b>
          </p>
          {!reviewing && (
            <button type="button" class="btn btn-secondary btn-small" onClick={() => setChosen(new Set(groups.map((group) => group.key)))}>
              Select all
            </button>
          )}
          <button type="button" class="btn btn-secondary btn-small" onClick={() => setChosen(null)}>
            Cancel
          </button>
        </div>
      )}
      <div class="vt-top vt-bar" inert={covered} hidden={chosen !== null}>
        <div class="vt-search-row">
          <div class="vocab-search-field">
            <Icon name="search" size={18} />
            <input
              type="search"
              class="vocab-search input-full"
              placeholder={listed > 0 ? `Search ${formatCount(listed)} ${noun}` : showingPhrases ? 'Search your phrases' : 'Search your words'}
              aria-label={showingPhrases ? 'Search phrases' : 'Search words'}
              value={search}
              onInput={(e) => refilter(() => setSearch(e.currentTarget.value))}
            />
            {/* The same clear × on every device, while the field holds text (CS22). */}
            {search && (
              <button
                type="button"
                class="vocab-search-clear"
                aria-label="Clear the search"
                title="Clear the search"
                onClick={(e) => {
                  refilter(() => setSearch(''));
                  (e.currentTarget.parentElement?.querySelector('input') as HTMLInputElement | null)?.focus();
                }}
              >
                <Icon name="close" size={18} />
              </button>
            )}
          </div>
          {/* ⋯ beside the search, away from Close (SP4): Choose several (VT8) and Export your words. */}
          <ActionMenu name="More" actions={menuActions} class="vt-more" />
        </div>
        {!inScroll && shareLine}
        {!search && (
          <div class="joined-row icon-cells vt-orders" role="group" aria-label="Order">
            {orders.map((value) => (
              <button key={value} type="button" aria-pressed={order === value} onClick={() => order !== value && refilter(() => setOrder(value))}>
                {ORDER_NAMES[value]}
              </button>
            ))}
          </div>
        )}
        {!showingPhrases && !search && anyMarked && (
          <PickOne
            class="vt-marked-by"
            label="Marked"
            value={markedFilter}
            onChange={(value) => refilter(() => setMarkedFilter(markedFilter === value ? null : value))}
            options={MARKED_FILTERS.filter((f) => f.value === 'you' || marked[f.value].size > 0)}
          />
        )}
        {!showingPhrases && markedFilter !== null && (
          <p class="vt-showing">
            <span>
              Showing only words <b>{MARKED_SAID[markedFilter]}</b> · {formatCount(groups.length)} {unitOf(groups.length, false)}
            </span>
            {/* Move to…: every word shown, chosen at once, to give them another level or ignore them (VT8's review). */}
            {groups.length > 0 && chosen === null && (
              <button type="button" class="btn btn-secondary btn-small" onClick={() => setChosen(new Set(groups.map((group) => group.key)))}>
                Move to…
              </button>
            )}
            <button type="button" class="btn btn-secondary btn-small" onClick={() => refilter(() => setMarkedFilter(null))}>
              Show all
            </button>
          </p>
        )}
        {filter !== 'all' && (
          <p class="vt-showing">
            <span>
              {/* The list opened from a book holds that book's words only: the count says so (R20, updater-2: 572 here, 602 on the start page). */}
              Showing only <b>{levelNameOf(filter)}</b> · {formatCount(shownCount)} {unitOf(shownCount, showingPhrases)}
              {bookMode && !showingPhrases ? ' in this book' : ''}
            </span>
            <button type="button" class="btn btn-secondary btn-small" onClick={() => refilter(() => setFilter('all'))}>
              Show all
            </button>
          </p>
        )}
        {!showingPhrases && phrasesFound > 0 && (
          <p class="vt-info vt-phrases-too">
            <span>
              {formatCount(phrasesFound)} of your {phrasesFound === 1 ? 'phrases matches' : 'phrases match'} too
            </span>
            <button type="button" class="btn btn-secondary btn-small" onClick={() => refilter(() => setKind('phrases'))}>
              Show phrases
            </button>
          </p>
        )}
        {!showingPhrases && search && view.bySentence > 0 && (
          <p class="vt-info">
            {formatCount(view.bySentence)} of your {view.bySentence === 1 ? 'words is' : 'words are'} in sentences with “{search.trim()}”
          </p>
        )}
        {!showingPhrases && !search && order === 'frequent' && (
          <p class="vt-info">Unknown words, most frequent from your place on</p>
        )}
        {reading && <p class="vt-info vocab-scan-status">{reading}</p>}
      </div>
    </>
  );

  return (
    <div
      ref={panelElement}
      id="vocab-panel"
      class={'vocab-panel frame frame-page frame-footline-closes' + (open ? ' open' : '') + (entryGroup ? ' showing-entry' : '') + (sideBySide && (entryGroup || openPhrase) ? ' side-by-side' : '')}
      inert={!open}
      role="region"
      aria-labelledby="vocab-panel-title"
    >
      <FrameHandle />
      {!inScroll && topParts}
      {/* Kept while an entry is shown, so that Back finds the list scrolled where it was. */}
      <div ref={listScroll} class="vocab-scroll vt-paper" inert={covered}>
        {inScroll && topParts}
        {inScroll && shareLine && <div class="vt-share-item">{shareLine}</div>}
        {/* A right-to-left book's words run and align right. */}
        <div class="vocab-list book-lang" dir={reader.rtl.value ? 'rtl' : undefined}>
          
          <PlacedMessage place="vocab-row" itemKey={ALL_ROWS} class="vb-row-message vb-all-message" />
          {showingPhrases && (missingCount > 0 || missingOnly) && (
            <MissingFilter
              count={missingCount}
              on={missingOnly !== null}
              onPick={(on) => refilter(() => setMissingOnly(on ? new Set(savedPhrases.filter(lacksDefinition).map((p) => p.id)) : null))}
            />
          )}
          {showingPhrases ? (
            visiblePhrases.length === 0 ? (
              <div class="vb-empty">{missingOnly && !phraseQuery ? 'Every phrase has a definition.' : phraseEmpty(savedPhrases.length, filter, phraseQuery, book !== null)}</div>
            ) : (
              <PhraseList phrases={visiblePhrases} language={lang} onOpen={(row) => showPhrase(row.id)} shown={shownPhrase} missingView={missingOnly !== null} />
            )
          ) : groups.length === 0 && view.unmarked > 0 ? (
            unmarkedNote
          ) : groups.length === 0 ? (
            <div class="vb-empty">
              {emptyMessage(bookMode, scan, words.length, filter, query, book !== null)}
              {/* A search typed under a level finds nothing there but may elsewhere (round finding): one press widens it. */}
              {query && filter !== 'all' && (
                <button type="button" class="btn btn-secondary vb-search-all" onClick={() => refilter(() => setFilter('all'))}>
                  Look at every level
                </button>
              )}
            </div>
          ) : (
            <>
              {view.days ? (
                <DayList days={view.days} limit={limit} rowProps={rowProps} dayLine={dayLine} />
              ) : (
                <WordList groups={groups.slice(0, limit)} {...rowProps} />
              )}
              {groups.length > limit && (
                <button type="button" class="btn btn-secondary vb-show-more" onClick={() => setLimit(limit + PAGE)}>
                  Show more ({formatCount(groups.length - limit)} remaining)
                </button>
              )}
              {groups.length <= limit && view.unmarked > 0 && unmarkedNote}
            </>
          )}
        </div>
        {!showingPhrases && findNames && book && (
          <div class="vocab-names-row">
            <FindNames book={book} lang={lang} />
          </div>
        )}
        {!showingPhrases && <IgnoredRow lang={lang} names={names} />}
      </div>
      {(
        <div class="vt-bottom vt-bar" inert={covered || reviewing}>
          {chosen ? (
            <button type="button" class="btn btn-primary vt-give-level" disabled={chosen.size === 0} onClick={() => setReviewing(true)}>
              Give them a level…
            </button>
          ) : (
          <LevelFilter
            config={config}
            what={showingPhrases ? 'phrases' : 'words'}
            counts={showingPhrases ? phraseLevelCounts : view.counts}
            filter={filter}
            onFilter={(value) => refilter(() => setFilter(value))}
            knownLeftOut={!showingPhrases && order === 'frequent'}
          />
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
            steps={phraseSteps}
            onChoose={(level) => void choosePhraseLevel(openPhrase, level)}
            onOpenWord={(word) => setEntries([word])}
            onForget={() => void forgetPhrase(openPhrase)}
            onBack={() => setOpenPhraseId(null)}
          />
        </>
      )}
      {entryGroup && (
        <>
          <WordSheet
            key={entries.length > 1 ? entryGroup.key : 'word'}
            group={entryGroup}
            language={lang}
            book={book}
            splitting={splitting}
            note={notes.get(lang, entryGroup.key)}
            chapterOf={chapterOf}
            onReadThere={readThere}
            family={
              // A language without family data has no Family tab at all (story Q7).
              hasFamilies(lang) && families ? (
                <FamilyTree
                  data={families}
                  word={entryGroup.key}
                  language={lang}
                  book={book}
                  splitting={splitting}
                  position={position}
                  isMet={isMet}
                  groupOf={groupOf}
                  onOpenEntry={(word) => setEntries([...entries, word])}
                />
              ) : null
            }
            steps={steps}
            backLabel={entries.length > 1 ? `Back to ${entries.at(-2)}` : openPhrase ? `Back to ${openPhrase.text}` : 'Back to list'}
            onBack={() => setEntries(entries.slice(0, -1))}
          />
        </>
      )}
      {/* Last in the panel, so that opening it puts focus on its first control, not on the edge. */}
      <PanelResizer panel={panelElement} />
    </div>
  );

  function levelNameOf(level: Level): string {
    return config.find((l) => l.id === level)?.name ?? '';
  }
}

/** "word", "words", "phrase", "phrases". */
function unitOf(n: number, phrases: boolean): string {
  return phrases ? (n === 1 ? 'phrase' : 'phrases') : n === 1 ? 'word' : 'words';
}

/**
 * How much of this book's text the reader has marked Known, drawn (story GT3): a big "54%" with "of this book's text
 * you marked Known" beside it, a bar of Known over the Unknown tint with a thin ink notch and "40% when you began" under
 * it, and a key: "● Known" and an underlined "Aa" for "not marked yet". The label and key say what the number counts,
 * so no box explains it. Then how often the reader looks words up, and Sort this book's unknown words (story PG4).
 */
function ShareLine({ coverage, book }: { coverage: Coverage; book: Book | null }): JSX.Element {
  const known = knownShare(coverage);
  const start = openBookStart();
  const config = levels.value;
  return (
    <div class="vt-share">
      <p class="vt-share-line">
        <b>{percentText(known)}</b>
        <span>
          of this book’s text
          <br />
          you marked {levelName(config, KNOWN)}
        </span>
      </p>
      <div class="vt-share-track">
        <div class="vt-share-bar" aria-hidden="true">
          <i data-level={KNOWN} style={{ width: `${known * 100}%` }} />
        </div>
        {start && (
          <>
            <span class="vt-share-began" style={{ insetInlineStart: `${start.known * 100}%` }} aria-hidden="true" />
            <span class="vt-share-began-label" data-edge={labelEdge(start.known)} style={{ insetInlineStart: `${start.known * 100}%` }}>
              {percentText(start.known)} when you began
            </span>
          </>
        )}
      </div>
      <p class="vt-share-key">
        <span>
          <span class="vt-share-dot" aria-hidden="true" />
          {levelName(config, KNOWN)}
        </span>
        <span>
          <span class="level-mark vt-share-aa" data-level={UNKNOWN} aria-hidden="true">
            Aa
          </span>
          not marked yet
        </span>
      </p>
      {book && <KnownNote book={book} />}
    </div>
  );
}

/** Near an end of the bar the "when you began" label starts or ends at the notch, so it never runs off the panel. */
function labelEdge(share: number): 'start' | 'end' | undefined {
  return share < 0.2 ? 'start' : share > 0.8 ? 'end' : undefined;
}

/** Recent's days (VT3): a heading per day that sticks while its words scroll, with the day, its count and the chapters read. */
function DayList({ days, limit, rowProps, dayLine }: { days: DayPart<WordGroup>[]; limit: number; rowProps: RowProps; dayLine: (day: string) => string }): JSX.Element {
  let left = limit;
  const now = Date.now();
  return (
    <>
      {days.map((part) => {
        if (left <= 0) return null;
        const items = part.items.slice(0, left);
        left -= items.length;
        const line = part.day === null ? '' : dayLine(part.day);
        return (
          <section key={part.day ?? 'earlier'} class="vt-day" aria-label={dayTitle(part, now)}>
            <h3 class="vt-day-head">
              <span class="vt-day-name">{dayTitle(part, now)}</span>
              <span class="vt-day-count">{formatCount(part.items.length)}</span>
              {line && <span class="vt-day-line">{line}</span>}
            </h3>
            <WordList groups={items} {...rowProps} />
          </section>
        );
      })}
    </>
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
function groupLevel(language: string, group: WordGroup): Level {
  const own = vocabulary.level(language, group.key);
  if (own !== 0 || group.words.some((w) => w.word === group.key)) return own;
  return group.words.find((w) => w.level !== 0)?.level ?? 0;
}

/** "All | No translation (N)" above the phrase list (PD6): two joined buttons, N the phrases with none. */
function MissingFilter({ count, on, onPick }: { count: number; on: boolean; onPick(on: boolean): void }): JSX.Element {
  return (
    // Placeholder text, for the writer.
    <div class="joined-row vb-missing-filter" role="group" aria-label="Show phrases">
      <button type="button" aria-pressed={!on} onClick={() => on && onPick(false)}>
        <span class="cell-label">All</span>
      </button>
      <button type="button" aria-pressed={on} onClick={() => !on && onPick(true)}>
        <span class="cell-label">No translation ({count})</span>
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
/**
 * Every ignored word in one list (one Ignore, Ane 6 Dec): those ignored from the reading panel, kept as names with
 * their capitals, and those ignored in a sort (story SP11). "3 words ignored" opens the list; Stop ignoring takes a
 * word back to the levels as unknown.
 */
function IgnoredRow({ lang, names }: { lang: string; names: readonly string[] }): JSX.Element | null {
  void notForMeVersion.value;
  const [open, setOpen] = useState(false);
  const list = useRef<HTMLUListElement>(null);
  // Opened, the list is brought into view: it sits under the word list, at the panel's foot.
  useEffect(() => {
    if (open) list.current?.scrollIntoView?.({ block: 'nearest' });
  }, [open]);
  const words: { text: string; stop(): void }[] = [
    ...names.map((name) => ({ text: name, stop: () => removeName(lang, name, name) })),
    ...[...notForMe(lang)].map((word) => ({ text: word, stop: () => setNotForMe(lang, [word], false) })),
  ].sort((a, b) => a.text.localeCompare(b.text, lang));
  if (words.length === 0) return null;
  return (
    <div class="vocab-names-row vocab-aside">
      <button type="button" class="vb-show-more vocab-names-btn" aria-expanded={open} onClick={() => setOpen(!open)}>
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
    if (n === 0) return live('No likely names found.', 'No likely names found.');
    // Placeholder text, for the writer's review.
    return (
      <button type="button" class="vb-show-more vocab-find-names-btn" title="Check the names in Settings, under Edits" onClick={openCorrectionSettings}>
        {`Check ${formatCount(n)} likely ${n === 1 ? 'name' : 'names'}`}
      </button>
    );
  }
  const runHere = canSuggestNames(lang);
  return (
    <button
      type="button"
      class="vb-show-more vocab-find-names-btn"
      title={runHere ? 'Scan this book for character and place names' : 'Open Settings, under Edits, to look through this book for names'}
      onClick={() => (runHere ? startNameSearch(book, lang) : openCorrectionSettings())}
    >
      Find names in this book
    </button>
  );
}

/** Why the phrase list is empty. Placeholder text, for the writer. */
function phraseEmpty(total: number, filter: Filter, query: string, hasBook: boolean): JSX.Element | string {
  if (total === 0) return <EmptyPlace text={`No phrases yet. ${pointsWithMouse() ? 'Drag across words in the book' : 'Hold a word in the book and slide along the line'}, then give the phrase a level.`} hasBook={hasBook} />;
  if (query) return `No phrases matching “${query}” in this filter.`;
  if (filter === 0) return 'Phrases are not saved as unknown.';
  return 'No phrases match the current filters.';
}

/** An empty list with nothing to filter (rule B5): one sentence in the book's face, and the way back to the book when one is open. */
function EmptyPlace({ text, hasBook }: { text: string; hasBook: boolean }): JSX.Element {
  return (
    <>
      <p class="vb-empty-text">{text}</p>
      {hasBook && (
        <button type="button" class="btn btn-secondary vb-empty-back" onClick={() => (panel.value = null)}>
          Back to the book
          <Icon name="chevron-right" class="btn-arrow" />
        </button>
      )}
    </>
  );
}

function emptyMessage(inBook: boolean, scan: Scan | null, total: number, filter: Filter, query: string, hasBook = true): JSX.Element | string {
  if (inBook && scan && !scan.index) return 'Reading through the book to list its words…';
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
      : 'Unknown words are not saved in your vocabulary list. Open a book to browse its unknown words.';
  }
  if (query) return `No words matching “${query}” in this filter.`;
  return 'No words match the current filters.';
}

// ─── Who marked the words (story KW12) ────────────────────────────────

type MarkedFilter = 'you' | MarkedHow;
const MARKED_HOW: readonly MarkedHow[] = ['read-past', 'rest-of-chapter', 'copy'];
const MARKED_FILTERS: readonly PickOneOption<MarkedFilter>[] = [
  { value: 'you', label: 'By you' },
  { value: 'read-past', label: 'Turned page', title: 'Marked when you turned the page' },
  { value: 'rest-of-chapter', label: 'Rest of chapter', title: 'Marked with the rest of a chapter' },
  { value: 'copy', label: 'Backup', title: 'Came from a backup' },
];
const MARKED_SAID: Record<MarkedFilter, string> = {
  you: 'you marked',
  'read-past': 'marked when you turned the page',
  'rest-of-chapter': 'marked with the rest of a chapter',
  copy: 'that came from a backup',
};

function appMarked(lang: string): Record<MarkedHow, Set<string>> {
  return {
    'read-past': wordsMarked(vocabulary, lang, 'read-past'),
    'rest-of-chapter': wordsMarked(vocabulary, lang, 'rest-of-chapter'),
    copy: wordsMarked(vocabulary, lang, 'copy'),
  };
}

function markedAs(marked: Record<MarkedHow, Set<string>>, filter: MarkedFilter, lang: string, word: string): boolean {
  if (filter !== 'you') return marked[filter].has(word);
  return vocabulary.level(lang, word) !== 0 && !MARKED_HOW.some((how) => marked[how].has(word));
}
