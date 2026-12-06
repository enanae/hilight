/** The slide-in vocabulary panel: a notebook of the reader's words, those of the open book or all saved, by dictionary form. */
import { PlacedMessage } from './PlacedMessage';
import { percentText } from '../percent';
import { ROW_DWELL_MS } from './vocab/meaning';
import { LiveRegion } from './LiveRegion';
import type { JSX } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { fetchLemmas } from '../../dictionary/lookup';
import { normalizeWord } from '../../text/tokenizer';
import { displayLevel, type LevelConfig } from '../../levels/config';
import type { Book, Level, WordLevel } from '../../types';
import { scanBookWords } from '../../vocab/book-scan';
import { getLemmas, putLemmas } from '../../vocab/db';
import { groupWords, type CountOrder, type WordGroup } from '../../vocab/groups';
import { bookCoverage } from '../../vocab/coverage';
import type { Occurrence } from '../../vocab/occurrences';
import { formatCount } from '../format';
import { offPath, shownLevels } from '../level-order';
import { digitOf } from '../popup-keys';
import { listKeyAction } from './vocab/list-keys';
import { Icon } from './Icon';
import { PanelResizer } from './PanelResizer';
import { FrameBackButton, FrameHandle, FrameLastRow, shownBack, type FrameBack } from './frame/FrameParts';
import { useBackCloses } from '../back-closes';
import { InkPill, type PillOption } from './InkPill';
import { undoSet, vocabulary } from '../../vocab/vocabulary';
import { reader } from '../actions';
import { openBookStart } from '../book-words';
import { correctionsOf, openCorrectionSettings, removeName } from '../corrections';
import { useFocusReturn } from '../focus';
import { focusMenuItem, menuButtonKeyDown, menuKeyDown, type MenuFocus } from '../menu-keys';
import { canSuggestNames, suggestsNames } from '../names';
import { notForMe, notForMeVersion, setNotForMe } from '../../vocab/not-for-me';
import { nameSearchOf, startNameSearch } from '../name-search';
import { definition, language, languageName, lastLooked, levels, modal, panel, vocabularySeek, showError, showUndo, vocabFilter, vocabularyVersion, wordSplitting } from '../state';
import { CoverageBand, LevelKey } from './vocab/CoverageBand';
import { hasFamilies } from '../../families/families';
import { FamilyTree, useFamilies } from './vocab/FamilyTree';
import { WordEntry } from './vocab/WordEntry';
import { WordList } from './vocab/WordList';
import { WordPeek } from './vocab/WordPeek';
import { PhraseList } from './vocab/PhraseList';
import { phraseStore, phrasesVersion, type SavedPhrase } from '../../phrases/store';
import { forms } from '../../phrases/forms';
import { openSavedPhrase } from '../../phrases/selection';
import { lacksDefinition } from '../../phrases/definition';
import { notes } from '../../notes/notes';
import { notesVersion } from '../../notes/store';
import { useSwipeDownToClose } from '../swipe-close';
import { howToMarkAWord } from '../gesture-scheme';
import { pointsWithMouse } from '../input-modality';

/** Rows rendered at first and added by each "Show more". */
/** Where a change to many words of the list at once is said: at the top of the list (MA4). */
const ALL_ROWS = "*all";

const PAGE = 300;
/** The most dictionary forms looked up in one visit of the panel, and how many at a time (the dictionary refuses bursts). */
const LEMMA_BUDGET = 30;
const LEMMA_BATCH = 2;
/** How many rows show above the word Vocabulary opens on, so that it reads as a place in the list (frame 2A). */
const ROWS_ABOVE = 3;
/** Below this window width the panel covers the book: "Read there" closes it to show the place. */
const COVERS_BOOK_PX = 700;

type Filter = 'all' | Level;

/** How long "Forget all" waits for its confirmation. */
const CONFIRM_MS = 5000;

/** What the list shows. Placeholder text, for the writer. */
const IN_BOOK: PillOption<'book' | 'saved' | 'phrases'> = { value: 'book', label: 'Words in this book' };
const SCOPES: readonly PillOption<'book' | 'saved' | 'phrases'>[] = [
  { value: 'saved', label: 'All my words' },
  { value: 'phrases', label: 'My phrases' },
];
const ORDERS: readonly PillOption<CountOrder>[] = [
  { value: 'frequency', label: 'Most frequent' },
  { value: 'alphabetical', label: 'A to Z' },
];

/** A scan of one book in one language with one word splitting: each word's occurrences; `words` is null while it runs. */
interface Scan {
  book: Book;
  language: string;
  splitting: number;
  progress: number;
  words: Map<string, number> | null;
}

/**
 * The slide-in vocabulary panel, a notebook of the reader's words (stories
 * V1 to V4): the band of how much of the book is known, whose key filters the
 * list; the list, each row opening a peek in place; and a word's full entry,
 * which replaces the list until Back, which finds the list as it was left.
 * Always mounted; visible while `panel.value === 'vocab'`.
 */
export function VocabPanel(): JSX.Element {
  const open = panel.value === 'vocab';
  const lang = language.value;
  const book = reader.book.value;
  const version = vocabularyVersion.value;
  const splitting = wordSplitting.value.count;
  const config = levels.value;

  // Words or saved phrases; phrases are never counted with words.
  const [kind, setKind] = useState<'words' | 'phrases'>('words');
  const [search, setSearch] = useState('');
  // In state.ts, so that the bottom bar's counts can open the panel filtered.
  const filter = vocabFilter.value;
  const setFilter = (value: Filter) => (vocabFilter.value = value);
  const [inBook, setInBook] = useState(false);
  // A to Z by default (story W3); a choice is kept across closing and reopening: the panel stays mounted.
  const [order, setOrder] = useState<CountOrder>('alphabetical');
  const [limit, setLimit] = useState(PAGE);
  // The row whose peek is open, by its key; and the entries opened, the one shown last: a relative's entry opened from a family goes back to the word it was opened from.
  const [peeked, setPeeked] = useState<string | null>(null);
  // The word the list is opening on (story W3), until the list has settled or the reader takes over.
  const [goingTo, setGoingTo] = useState<string | null>(null);
  // The row the keys are on (story W2), by its key: shown with a blue edge.
  const [focused, setFocused] = useState<string | null>(null);
  // Whether the sentence open was opened by the reader, not by the list opening on it (W3): Escape goes back over it.
  const [peekedByReader, setPeekedByReader] = useState(false);
  const [entries, setEntries] = useState<readonly string[]>([]);
  const entry = entries.at(-1) ?? null;
  const setEntry = (word: string | null) => setEntries(word === null ? [] : [word]);
  const [lemmas, setLemmas] = useState<ReadonlyMap<string, string | null>>(new Map());
  const [scanState, setScan] = useState<Scan | null>(null);
  // Words given a new level while the panel is open stay listed until the list is rebuilt, so one that leaves the filter does not vanish.
  const [pinned, setPinned] = useState<ReadonlySet<string>>(new Set());
  // "Forget all" asks first: true while its question is shown, for CONFIRM_MS.
  const [confirming, setConfirming] = useState(false);
  // The header's More menu: the two Forget buttons.
  const [menuOpen, setMenuOpen] = useState(false);
  // The list has scrolled under the search and scope (the overview above them gone), which then show a line below them.
  const [scrolled, setScrolled] = useState(false);
  const panelElement = useRef<HTMLDivElement>(null);
  useSwipeDownToClose(panelElement, () => (panel.value = null));
  // Opening moves focus to the panel's first control (the close button on the start page); closing returns it to the button that opened the panel.
  // Opened, the panel's title takes focus, so that the list's keys work at once (↓ goes to the first row) and Tab
  // goes on to ⋯ and the search.
  useFocusReturn(open, panelElement, (el) => shownBack(el) ?? el.querySelector<HTMLElement>('#vocab-panel-title'));
  // The phone's back and the browser's: one step from an entry to the list, then to the book (CF8).
  useBackCloses(open, () => (panel.value = null));
  useBackCloses(open && entries.length > 0, () => setEntries((now) => now.slice(0, -1)));

  // A scan of another book or language, or made before an analyser was loaded or unloaded, is stale.
  const scan =
    scanState?.book === book && scanState.language === lang && scanState.splitting === splitting ? scanState : null;
  const bookWords = scan?.words ?? null;
  // Stays off while no book is open, whatever the choice last said.
  const bookMode = inBook && book !== null;

  function startScan(target: Book): void {
    const isCurrent = (s: Scan | null): s is Scan => s?.book === target && s.language === lang && s.splitting === splitting;
    setScan({ book: target, language: lang, splitting, progress: 0, words: null });
    scanBookWords(target, lang, (progress) => setScan((s) => (isCurrent(s) ? { ...s, progress } : s)))
      .catch(() => new Map<string, number>())
      .then((words) => setScan((s) => (isCurrent(s) ? { ...s, words } : s)));
  }

  // On opening, and when the book or language changes while open: clear the search and show the book's words.
  useEffect(() => {
    setPinned(new Set());
    if (!open) return;
    setSearch('');
    setLimit(PAGE);
    setPeeked(null);
    setFocused(null);
    setPeekedByReader(false);
    setShownPhrase(null);
    setInBook(book !== null);
    // Opens on the word looked at last, with its sentence open (story W3); at the top when there is none.
    const last = lastLooked.peek();
    setGoingTo(last?.language === lang ? last.word : null);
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
  useEffect(() => {
    if (!open || !seek || seek.language !== lang) return;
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
    setFocused(null);
    setPeekedByReader(true);
    seeking.current = seek.word;
    setGoingTo(seek.word);
  }, [seek]);
  // Another book or language has other words: its entry is not this one.
  useEffect(() => setEntry(null), [book, lang]);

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

  // The question goes away by itself, and when the panel closes or the language changes.
  useEffect(() => {
    if (!confirming) return;
    if (!open) return setConfirming(false);
    const timer = setTimeout(() => setConfirming(false), CONFIRM_MS);
    return () => clearTimeout(timer);
  }, [confirming, open]);
  useEffect(() => setConfirming(false), [lang]);
  // The menu closes with the panel, and its question with the menu.
  useEffect(() => {
    if (!open) setMenuOpen(false);
  }, [open]);
  useEffect(() => {
    if (!menuOpen) setConfirming(false);
  }, [menuOpen]);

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
  const visiblePhrases = useMemo(
    () =>
      savedPhrases.filter(
        (p) => (filter === 'all' || displayLevel(config, p.level) === filter) && phraseMatches(p) && (!missingOnly || missingOnly.has(p.id) || lacksDefinition(p)),
      ),
    [savedPhrases, filter, phraseQuery, config, missingOnly],
  );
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

  const query = normalizeWord(search, lang);
  // Found without its accents too: "embucado" finds "embuçado" (R17, Sofia).
  const foldedQuery = foldAccents(query);
  const counts = bookMode ? bookWords : null;
  // Every row, grouped before the search so that a row keeps all its forms whatever is typed.
  const allGroups = useMemo(() => {
    // The forms the saved levels follow group words too, where the panel's own lemmas do not know them.
    const known = new Map(lemmas);
    for (const w of words) {
      const key = vocabulary.levelWord(lang, w.word);
      if (key !== w.word && !known.get(w.word)) known.set(w.word, key);
    }
    return groupWords(words, known, counts ? { counts, order } : undefined, lang);
  }, [words, lemmas, counts, order, lang]);
  // Every row the search finds, by its word or any of its forms, at every level: the filter picks among them, and the band counts them.
  const found = useMemo(
    () =>
      query || noteQuery
        ? allGroups.filter((group) => [group.key, ...group.words.map((w) => w.word)].some((w) => (query && foldAccents(w).includes(foldedQuery)) || noteMatches(w)))
        : allGroups,
    [allGroups, query, foldedQuery, noteQuery, noteVer],
  );
  const levelOfGroup = (group: WordGroup) => displayLevel(config, groupLevel(lang, group));
  // The number on each key of the band: the rows listed with that level (design rule 3).
  const rowCounts = useMemo(() => {
    const tally = new Map<Level, number>();
    for (const group of found) tally.set(levelOfGroup(group), (tally.get(levelOfGroup(group)) ?? 0) + 1);
    return tally;
  }, [found, config, version]);
  const isPinned = (group: WordGroup) => pinned.has(group.key) || group.words.some((w) => pinned.has(w.word));
  const groups = useMemo(
    () => (filter === 'all' ? found : found.filter((group) => levelOfGroup(group) === filter || isPinned(group))),
    [found, filter, pinned, config, version],
  );
  // A word changed while listed stays listed under the filter in use, so that filter's number counts it too (design rule 3).
  const keyCounts = filter === 'all' ? rowCounts : new Map(rowCounts).set(filter, groups.length);
  const coverage = useMemo(() => (bookMode && bookWords ? bookCoverage(bookWords, (word) => vocabulary.level(lang, word), config, offPath.value) : null), [bookMode, bookWords, lang, config, version]);
  // A filter for a level that was removed falls back to All.
  useEffect(() => {
    if (filter !== 'all' && !config.some((level) => level.id === filter)) setFilter('all');
  }, [config, filter]);
  const entryGroup = entry === null ? null : (found.find((group) => group.key === entry) ?? { key: entry, words: [{ word: entry, level: vocabulary.level(lang, entry) }] });
  const position = book ? reader.position() : null;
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
  const groupOf = (word: string): WordGroup => found.find((group) => group.key === word) ?? { key: word, words: [{ word, level: vocabulary.level(lang, word) }] };

  /** Apply level changes; returns the previous levels, or [] when saving failed. */
  async function save(entries: WordLevel[]): Promise<WordLevel[]> {
    try {
      return await vocabulary.set(lang, entries);
    } catch (error) {
      console.error('[vocab] saving levels failed:', error);
      showError('Could not save that change. Please try again.');
      return [];
    }
  }

  async function setLevels(entries: WordLevel[], message: (n: number) => string): Promise<void> {
    const previous = await save(entries);
    // Said at the top of the list the words left (MA4).
    if (previous.length > 0) showUndo(message(previous.length), undoSet(vocabulary, lang, previous), { place: 'vocab-row', key: ALL_ROWS });
  }

  function forget(inBookOnly: boolean): void {
    setConfirming(false);
    const saved = vocabulary.saved(lang).filter((w) => !inBookOnly || bookWords?.has(w.word));
    const entries = saved.map((w) => ({ word: w.word, level: 0 as const }));
    // Forgotten words leave the list: they are not kept listed as words changed while it is open.
    void setLevels(entries, (n) => `Set ${formatCount(n)} ${n === 1 ? 'word' : 'words'}${inBookOnly ? ' in this book' : ''} back to unknown`).then(() => setPinned(new Set()));
  }

  /** Change what is listed and go back to the first page. */
  function refilter(change: () => void): void {
    setGoingTo(null);
    change();
    setLimit(PAGE);
    setPinned(new Set());
  }

  // Opening on the word looked at last (story W3): its row, its sentence open, a few rows below the search. The rows
  // change while the book's words are counted and their dictionary forms load, so it goes there again until then.
  const listScroll = useRef<HTMLDivElement>(null);
  const settled = !bookMode || (bookWords !== null && lemmasLoaded);
  useLayoutEffect(() => {
    if (!open || goingTo === null || showingPhrases) return;
    const index = groups.findIndex((group) => group.key === goingTo || group.words.some((w) => w.word === goingTo));
    if (index < 0) {
      // A word pointed at in the book that the level filter hides is found among all of them (not so on opening, W3:
      // a filter chosen to open the list keeps).
      if (seeking.current === goingTo && filter !== 'all' && found.some((group) => group.key === goingTo || group.words.some((w) => w.word === goingTo))) {
        setFilter('all');
        return;
      }
      if (settled) setGoingTo(null);
      return;
    }
    const key = groups[index]!.key;
    if (index >= limit) return setLimit(Math.ceil((index + 1) / PAGE) * PAGE);
    if (peeked !== key) return setPeeked(key);
    const scroller = listScroll.current;
    const row = [...(scroller?.querySelectorAll<HTMLElement>('.vb-row') ?? [])].find((r) => r.dataset.key === key);
    if (scroller && row) {
      let first: HTMLElement = row;
      for (let i = 0; i < ROWS_ABOVE && first.previousElementSibling instanceof HTMLElement; i++) first = first.previousElementSibling;
      const sticky = scroller.querySelector<HTMLElement>('.vocab-filters')?.offsetHeight ?? 0;
      const firstTop = first.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop;
      scroller.scrollTop = Math.max(0, firstTop - sticky);
    }
    if (settled) setGoingTo(null);
  }, [open, goingTo, groups, found, filter, limit, peeked, settled, showingPhrases]);

  // The list's keys (story W2). Taken before the page's shortcuts, while nothing lies over the list (the word card, a
  // dialog, a menu) and focus is not in a field; from the search, ↓ goes into the list.
  const keyState = useRef({ rows: [] as string[], focused, peeked, entry: entryGroup !== null, peekedByReader });
  keyState.current = { rows: showingPhrases ? [] : groups.slice(0, limit).map((group) => group.key), focused, peeked, entry: entryGroup !== null, peekedByReader };
  const keyActions = useRef<(event: KeyboardEvent) => boolean>(() => false);
  keyActions.current = (event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (definition.value || modal.value || menuOpen || target?.closest('.hl-popup, [role="menu"], select, textarea')) return false;
    if (target?.closest('[aria-haspopup]')) return false;
    const inSearch = target?.matches('input') ?? false;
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
        setPeeked(action.key);
        setPeekedByReader(true);
        lastLooked.value = { language: lang, word: action.key };
        break;
      case 'entry':
        setEntry(action.key);
        break;
      case 'back':
        setEntries(entries.slice(0, -1));
        break;
      case 'close-peek':
        setPeeked(null);
        break;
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
  const showingEntry = entryGroup !== null;
  useEffect(() => {
    if (!open || focused === null) return;
    if (showingEntry) return void (panelElement.current && shownBack(panelElement.current))?.focus();
    const row = [...(listScroll.current?.querySelectorAll<HTMLElement>('.vb-row') ?? [])].find((r) => r.dataset.key === focused);
    const button = row?.querySelector<HTMLElement>('.vb-row-btn');
    button?.focus({ preventScroll: true });
    button?.scrollIntoView?.({ block: 'nearest' });
  }, [open, focused, showingEntry]);

  /** "Read there": the book at that sentence, the panel closed where it covers the book. */
  function readThere(occurrence: Occurrence): void {
    if (window.innerWidth < COVERS_BOOK_PX) panel.value = null;
    void reader.revealWord({ sectionIndex: occurrence.sectionIndex, word: occurrence.word, nth: occurrence.nth });
  }

  let status = '';
  if (!book) status = 'No book open';
  else if (scan && !scan.words) status = scan.progress > 0 ? `Scanning ${percentText(scan.progress)}` : 'Scanning book…';

  /** The entry's one step back: to the list, or to the word it was opened from (CF3). */
  const back: FrameBack | null = entryGroup
    ? entries.length > 1
      ? { label: entries.at(-2), lang, onBack: () => setEntries(entries.slice(0, -1)) }
      : { label: 'Vocabulary', onBack: () => setEntries(entries.slice(0, -1)) }
    : null;
  const close = () => (panel.value = null);

  return (
    <div
      ref={panelElement}
      id="vocab-panel"
      class={'vocab-panel frame frame-page frame-footline-closes' + (open ? ' open' : '') + (entryGroup ? ' showing-entry' : '')}
      inert={!open}
      role="region"
      aria-labelledby="vocab-panel-title"
    >
      <FrameHandle />
      <div class="vocab-header frame-head">
        {/* In the column on a computer the step back opens the title row (Frame A); on a phone it is in the last row. */}
        {back && <FrameBackButton back={back} class="frame-head-back" />}
        <h2 id="vocab-panel-title" class={entryGroup ? 'visually-hidden' : 'panel-title frame-title'} tabIndex={-1}>
          Vocabulary
        </h2>
        <div class="vocab-header-actions">
          {!entryGroup && (
            <VocabMenu
              open={menuOpen}
              onOpen={setMenuOpen}
              confirming={confirming}
              saved={vocabulary.saved(lang).length}
              inBookDisabled={!bookWords || bookWords.size === 0}
              onForgetInBook={() => forget(true)}
              onAsk={() => setConfirming(true)}
              onForgetAll={() => {
                setMenuOpen(false);
                forget(false);
              }}
              onCancel={() => setConfirming(false)}
            />
          )}
        </div>
      </div>
      {entryGroup && (
        <div key={entryGroup.key} class="vocab-entry-scroll">
          <WordEntry
            group={entryGroup}
            language={lang}
            book={book}
            splitting={splitting}
            position={position}
            note={notes.get(lang, entryGroup.key)}
            onReadThere={readThere}
            family={
              // A language without family data has no family section at all, not an empty one (story Q7).
              hasFamilies(lang) &&
              families && (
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
              )
            }
          />
        </div>
      )}
      {/* Kept while an entry is shown, so that Back finds the list scrolled where it was, with its peek open. */}
      <div ref={listScroll} class={'vocab-scroll' + (scrolled ? ' scrolled' : '')} hidden={entryGroup !== null} onScroll={(e) => setScrolled(e.currentTarget.scrollTop > (e.currentTarget.querySelector<HTMLElement>('.vocab-overview')?.offsetHeight ?? 0))}>
        {/* The overview and level filters scroll away with the list, so that a peek or a long list gets the room (Ane, 2026-12-03); the search and scope stay. */}
        <div class="vocab-overview">
          {!showingPhrases && (
            <CoverageBand config={config} coverage={coverage} startKnown={bookMode ? (openBookStart()?.known ?? null) : null} rows={keyCounts} filter={filter} onFilter={(value) => refilter(() => setFilter(value))} />
          )}
          {showingPhrases && (
            <PhraseFilters config={config} counts={phraseLevelCounts} filter={filter} onFilter={(value) => refilter(() => setFilter(value))} />
          )}
        </div>
        <div class="vocab-filters">
          <div class="vocab-search-field">
            <Icon name="search" size={18} />
            <input
              type="search"
              class="vocab-search input-full"
              placeholder={showingPhrases ? 'Search your phrases' : 'Search your words'}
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
          <div class="vocab-book-row">
            {/* Placeholder text, for the writer. */}
            <InkPill
              class="vocab-scope"
              name="Show"
              question="Which words?"
              value={showingPhrases ? 'phrases' : bookMode ? 'book' : 'saved'}
              options={book ? [IN_BOOK, ...SCOPES] : SCOPES}
              shown={scopeText(showingPhrases ? 'phrases' : bookMode ? 'book' : 'saved', showingPhrases ? visiblePhrases.length : groups.length)}
              onChange={(value) => {
                refilter(() => {
                  setKind(value === 'phrases' ? 'phrases' : 'words');
                  setInBook(value === 'book');
                });
                if (value === 'book' && book && !scan) startScan(book);
              }}
            />
            {status && <span class="vocab-scan-status">{status}</span>}
            {bookMode && (
              <InkPill class="vocab-order" name="Order" question="In which order?" value={order} options={ORDERS} onChange={(value) => refilter(() => setOrder(value))} />
            )}
          </div>
        </div>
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
              <PhraseList phrases={visiblePhrases} language={lang} onOpen={openSavedPhrase} shown={shownPhrase} missingView={missingOnly !== null} />
            )
          ) : groups.length === 0 ? (
            <div class="vb-empty">
              {emptyMessage(bookMode, scan, words.length, filter, query, book !== null)}
              {/* A search typed under a status finds nothing there but may elsewhere (round finding): one press widens it. */}
              {query && filter !== 'all' && found.length > 0 && (
                <button type="button" class="vb-link vb-search-all" onClick={() => refilter(() => setFilter('all'))}>
                  Show {formatCount(found.length)} {found.length === 1 ? 'word' : 'words'} in all statuses
                </button>
              )}
            </div>
          ) : (
            <>
              <WordList
                groups={groups.slice(0, limit)}
                language={lang}
                levelOf={levelOfGroup}
                open={peeked}
                focused={focused}
                onToggle={(key) => {
                  setGoingTo(null);
                  setFocused(null);
                  setPeekedByReader(true);
                  setPeeked(peeked === key ? null : key);
                  if (peeked !== key) lastLooked.value = { language: lang, word: key };
                }}
                hasNote={(word) => notes.get(lang, word) !== null}
                peek={(group) => (
                  <WordPeek
                    group={group}
                    language={lang}
                    book={book}
                    splitting={splitting}
                    position={position}
                    onOpenEntry={() => setEntry(group.key)}
                    onReadThere={readThere}
                  />
                )}
              />
              {groups.length > limit && (
                <button type="button" class="vb-show-more" onClick={() => setLimit(limit + PAGE)}>
                  Show more ({formatCount(groups.length - limit)} remaining)
                </button>
              )}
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
      {/* The one Close, at the bottom where ⋯ was, with the step back beside it in an entry (round E, CF2, CF3). On a
          computer with a book open the footline's Close does it (Frame A): the row is not drawn there (panel-frame.css). */}
      <FrameLastRow onClose={close} back={back} closeName="Close vocabulary" />
      {/* Last in the panel, so that opening it puts focus on its first control, not on the edge. */}
      <PanelResizer panel={panelElement} />
    </div>
  );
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

/** The level filters of the phrase list: All, then each level with the number of phrases it lists. */
function PhraseFilters({ config, counts, filter, onFilter }: { config: LevelConfig; counts: ReadonlyMap<Level, number>; filter: Filter; onFilter: (filter: Filter) => void }): JSX.Element {
  return (
    <div class="joined-row vb-band-keys" role="group" aria-label="Show phrases at level">
      {[...config].reverse().sort((a, b) => Number(offPath.value.has(a.id)) - Number(offPath.value.has(b.id))).map((level) => (
        <LevelKey
          key={level.id}
          config={config}
          level={level.id}
          count={counts.get(level.id) ?? 0}
          pressed={filter === level.id}
          onPress={() => onFilter(filter === level.id ? 'all' : level.id)}
        />
      ))}
    </div>
  );
}

interface VocabMenuProps {
  open: boolean;
  onOpen(open: boolean): void;
  confirming: boolean;
  /** The number of saved words in this language, which "Forget all" would forget. */
  saved: number;
  inBookDisabled: boolean;
  onForgetInBook(): void;
  onAsk(): void;
  onForgetAll(): void;
  onCancel(): void;
}

/**
 * The header's More button and its menu (the toolbar's menu classes): the
 * actions that change many words at once, the two Forget buttons. Back up and
 * Open a backup live on Settings' Data page, and marking a chapter's other
 * words known at the chapter's end (stories DD4, DD6). A click outside or
 * Escape closes it. "Forget all" asks first, in the menu, in place of the two
 * Forget buttons: "Set all 1,534 words back to unknown?" with Yes and Cancel,
 * until an answer or for a few seconds. The focus goes to Cancel while it
 * asks, back to "Forget all" after, or to the More button when the menu has
 * closed.
 */
function VocabMenu(props: VocabMenuProps): JSX.Element {
  const wrap = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const forgetRow = useRef<HTMLDivElement>(null);
  const asked = useRef(false);
  const { open, onOpen } = props;
  /** Which item takes focus when the menu opens from the keyboard (menu-keys.ts). */
  const focusOnOpen = useRef<MenuFocus | null>(null);
  useLayoutEffect(() => {
    const which = focusOnOpen.current;
    focusOnOpen.current = null;
    if (open && which) focusMenuItem(list.current, which);
  }, [open]);
  const close = (refocus: boolean) => {
    if (refocus) button.current?.focus({ preventScroll: true });
    onOpen(false);
  };

  useEffect(() => {
    if (!open) return;
    // The path as it was when clicked: "Forget all" and Cancel are replaced by the time the click reaches the document.
    const onClick = (event: MouseEvent) => {
      if (!(wrap.current && event.composedPath().includes(wrap.current))) onOpen(false);
    };
    // Captured before the shortcut handler, so that this Escape only closes the menu, not the panel.
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      if (wrap.current?.contains(document.activeElement)) button.current?.focus();
      onOpen(false);
    };
    document.addEventListener('click', onClick);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('click', onClick);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [open]);

  useEffect(() => {
    // A removed button leaves the focus on the body; focus the reader moved elsewhere stays there.
    const focusLost = document.activeElement === document.body || (wrap.current?.contains(document.activeElement) ?? false);
    if (props.confirming) forgetRow.current?.querySelector<HTMLButtonElement>('.vocab-forget-cancel')?.focus();
    else if (asked.current && focusLost) {
      if (open) forgetRow.current?.querySelector<HTMLButtonElement>('.vocab-forget-all')?.focus();
      else button.current?.focus();
    }
    asked.current = props.confirming;
  }, [props.confirming]);

  /** A menu item's handler that also closes the menu, leaving the focus on the More button. */
  const item = (run: () => void) => () => {
    button.current?.focus();
    onOpen(false);
    run();
  };

  const words = `${formatCount(props.saved)} ${props.saved === 1 ? 'word' : 'words'}`;
  return (
    <div class="vocab-menu-wrap" ref={wrap}>
      <button
        ref={button}
        type="button"
        class="toolbar-btn vocab-more-btn"
        title="More options"
        aria-label="More"
        aria-expanded={open}
        aria-controls="vocab-menu"
        aria-haspopup="menu"
        onClick={(event) => {
          // From the keyboard (Enter or Space: a click without a pointer) the first item takes focus.
          if (!open && event.detail === 0) focusOnOpen.current = 'first';
          onOpen(!open);
        }}
        onKeyDown={(event) =>
          menuButtonKeyDown(event, (which) => {
            if (open) return focusMenuItem(list.current, which);
            focusOnOpen.current = which;
            onOpen(true);
          })
        }
      >
        <Icon name="more" />
      </button>
      <div ref={list} id="vocab-menu" class={open ? 'overflow-menu vocab-menu open' : 'overflow-menu vocab-menu'} role="menu" aria-label="More" onKeyDown={(event) => menuKeyDown(event, list.current, close)}>
        <div ref={forgetRow} class="vocab-forget">
          {/* The question is said from a region that is there before it. */}
          <LiveRegion text={props.confirming ? `Set all ${words} back to unknown?` : null} />
          {props.confirming ? (
            <>
              <span class="vocab-forget-question">
                Set all {words} back to unknown?
              </span>
              <span class="vocab-forget-answers">
                <button type="button" class="btn-danger vocab-forget-btn vocab-forget-yes" role="menuitem" tabIndex={-1} onClick={props.onForgetAll}>
                  Yes, forget
                </button>
                <button type="button" class="btn-secondary vocab-forget-cancel" role="menuitem" tabIndex={-1} onClick={props.onCancel}>
                  Cancel
                </button>
              </span>
            </>
          ) : (
            <>
              <p class="ink-menu-question" aria-hidden="true">
                Start your levels over?
              </p>
              <button
                type="button"
                class="overflow-item overflow-danger"
                role="menuitem"
                tabIndex={-1}
                title="Set all saved words from this book back to unknown"
                disabled={props.inBookDisabled}
                onClick={item(props.onForgetInBook)}
              >
                Forget this book’s words
              </button>
              <button
                type="button"
                class="overflow-item overflow-danger vocab-forget-all"
                role="menuitem"
                tabIndex={-1}
                title={`Set all saved words in ${languageName(language.value)} back to unknown`}
                disabled={props.saved === 0}
                onClick={props.onAsk}
              >
                Forget all my words
              </button>
            </>
          )}
        </div>
      </div>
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
      <button type="button" class="vb-show-more vocab-find-names-btn" title="Check the names in Settings, under When something looks wrong" onClick={openCorrectionSettings}>
        {`Check ${formatCount(n)} likely ${n === 1 ? 'name' : 'names'}`}
      </button>
    );
  }
  const runHere = canSuggestNames(lang);
  return (
    <button
      type="button"
      class="vb-show-more vocab-find-names-btn"
      title={runHere ? 'Scan this book for character and place names' : 'Open Settings, under When something looks wrong, to look through this book for names'}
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

/** The scope as the row under the search shows it, with the rows listed: "16 words in this book", as in the locked mockup. */
function scopeText(scope: 'book' | 'saved' | 'phrases', rows: number): string {
  const n = formatCount(rows);
  if (scope === 'book') return `${n} ${rows === 1 ? 'word' : 'words'} in this book`;
  if (scope === 'saved') return `${n} saved ${rows === 1 ? 'word' : 'words'}`;
  return `${n} saved ${rows === 1 ? 'phrase' : 'phrases'}`;
}

function emptyMessage(inBook: boolean, scan: Scan | null, total: number, filter: Filter, query: string, hasBook = true): JSX.Element | string {
  if (inBook && scan && !scan.words) return 'Reading through the book to list its words…';
  if (inBook && total === 0) {
    return (
      <>
        No readable words were found in this book.
        <br />
        Choose “All my words” above to see all your saved words.
      </>
    );
  }
  if (total === 0) return <EmptyPlace text={`No words yet. While you read, ${howToMarkAWord()}.`} hasBook={hasBook} />;
  if (filter === 0 && !inBook) {
    // Without a book there are no "Words in this book" to choose. Placeholder text, for the writer's review.
    return hasBook
      ? 'Unknown words are not saved in your vocabulary list. Choose “Words in this book” above to browse unknown words from this book.'
      : 'Unknown words are not saved in your vocabulary list. Open a book to browse its unknown words.';
  }
  if (query) return `No words matching “${query}” in this filter.`;
  return 'No words match the current filters.';
}

/**
 * A word without the accents on its Latin letters (é → e, ç → c, å → a), for a search that need not type them. Other
 * scripts are left whole: a Hangul syllable or a kana's voicing mark is part of the letter.
 */
function foldAccents(word: string): string {
  return word.normalize('NFD').replace(/(\p{Script=Latin})\p{M}+/gu, '$1').normalize('NFC');
}
