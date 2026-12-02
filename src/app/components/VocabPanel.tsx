/** The slide-in vocabulary panel: saved words or every word of the open book with its count, grouped by dictionary form. */
import { LiveRegion } from './LiveRegion';
import type { JSX } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { fetchLemmas } from '../../dictionary/lookup';
import { normalizeWord } from '../../text/tokenizer';
import { displayLevel, nextLevel, type LevelConfig } from '../../levels/config';
import type { Book, Level, WordLevel } from '../../types';
import { scanBookWords } from '../../vocab/book-scan';
import { getLemmas, putLemmas } from '../../vocab/db';
import { groupWords, type CountOrder, type WordGroup } from '../../vocab/groups';
import { sectionNoun } from '../../reader/reader';
import { formatCount } from '../format';
import { Icon } from './Icon';
import { undoSet, vocabulary } from '../../vocab/vocabulary';
import { markChapterKnown, reader } from '../actions';
import { correctionsOf, openCorrectionSettings } from '../corrections';
import { BackupError, describeRestore, downloadBackup, NOT_A_BACKUP, restoreBackup } from '../backup';
import { useFocusReturn } from '../focus';
import { focusMenuItem, menuButtonKeyDown, menuKeyDown, type MenuFocus } from '../menu-keys';
import { canSuggestNames, suggestsNames } from '../names';
import { nameSearchOf, startNameSearch } from '../name-search';
import { language, languageName, levels, openPractice, panel, showError, showNotice, showUndo, vocabFilter, vocabularyVersion, wordSplitting } from '../state';
import { hasDefaultName, LevelMark, levelWord } from './LevelMark';
import { WordDetail } from './vocab/WordDetail';
import { WordList } from './vocab/WordList';
import { PhraseList } from './vocab/PhraseList';
import { phraseStore, phrasesVersion, type SavedPhrase } from '../../phrases/store';
import { forms } from '../../phrases/forms';
import { openSavedPhrase } from '../../phrases/selection';
import { notes } from '../../notes/notes';
import { notesVersion } from '../../notes/store';

/** Groups rendered at first and added by each "Show more". */
const PAGE = 300;
/** The most dictionary forms looked up in one visit of the panel, and how many at a time (the dictionary refuses bursts). */
const LEMMA_BUDGET = 30;
const LEMMA_BATCH = 2;

type Filter = 'all' | Level;

/** The tooltips of the default levels' filters, while they keep their default names. */
const FILTER_TITLES: Partial<Record<Level, string>> = {
  0: 'Unknown words (only shown when “In this book” is checked)',
  1: 'Words you are currently learning',
  2: 'Words you already know',
};

/** The status filters: All, then one per level, in order; each a name (wearing its words' mark) over the number of words listed with it. */
function filters(config: LevelConfig): { value: Filter; name: string; title: string }[] {
  return [
    { value: 'all', name: 'All', title: 'Show all words' },
    ...config.map((level) => ({
      value: level.id,
      name: level.name,
      // Placeholder text (a renamed or added level), for the writer's review.
      title: (hasDefaultName(config, level.id) ? FILTER_TITLES[level.id] : undefined) ?? `Words marked “${level.name}”`,
    })),
  ];
}

/** How long "Forget all" waits for its confirmation. */
const CONFIRM_MS = 5000;

/** A scan of one book in one language with one word splitting: each word's occurrences; `words` is null while it runs. */
interface Scan {
  book: Book;
  language: string;
  splitting: number;
  progress: number;
  words: Map<string, number> | null;
}

/** The slide-in vocabulary panel. Always mounted; visible while `panel.value === 'vocab'`. */
export function VocabPanel(): JSX.Element {
  const open = panel.value === 'vocab';
  const lang = language.value;
  const book = reader.book.value;
  const noun = sectionNoun(book);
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
  // Kept across closing and reopening: the panel stays mounted.
  const [order, setOrder] = useState<CountOrder>('frequency');
  const [limit, setLimit] = useState(PAGE);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [lemmas, setLemmas] = useState<ReadonlyMap<string, string | null>>(new Map());
  const [scanState, setScan] = useState<Scan | null>(null);
  // Words given a new status in the list stay listed until the list is rebuilt, so one that leaves the filter does not vanish.
  const [pinned, setPinned] = useState<ReadonlySet<string>>(new Set());
  // "Forget all" asks first: true while its question is shown, for CONFIRM_MS.
  const [confirming, setConfirming] = useState(false);
  // The header's More menu: Back up, Import and the two Forget buttons.
  const [menuOpen, setMenuOpen] = useState(false);
  // The list has scrolled under the search and filters, which then show a line below them.
  const [scrolled, setScrolled] = useState(false);
  const importInput = useRef<HTMLInputElement>(null);
  const panelElement = useRef<HTMLDivElement>(null);
  // Opening moves focus to the close button; closing returns it to the button that opened the panel.
  useFocusReturn(open, panelElement);

  // A scan of another book or language, or made before an analyser was loaded or unloaded, is stale.
  const scan =
    scanState?.book === book && scanState.language === lang && scanState.splitting === splitting ? scanState : null;
  const bookWords = scan?.words ?? null;
  // Stays off while no book is open, whatever the checkbox last said.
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
    setExpanded(null);
    setInBook(book !== null);
  }, [open, book, lang]);

  // Another book's or language's status filter could leave the new list looking empty. Not on mounting:
  // the panel is fetched when first opened, perhaps by a count in the bottom bar that set the filter.
  const shownFor = useRef({ book, lang });
  useEffect(() => {
    if (shownFor.current.book === book && shownFor.current.lang === lang) return;
    shownFor.current = { book, lang };
    setFilter('all');
  }, [book, lang]);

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
    const rows = () => root.querySelectorAll('.vb-item[data-word]');
    if (typeof IntersectionObserver === 'undefined') {
      // No way to tell what is on screen: the first rows.
      [...rows()].slice(0, LEMMA_BUDGET).forEach(want);
      void pump();
      return () => controller.abort();
    }
    const seen = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) if (entry.isIntersecting) want(entry.target);
        void pump();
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
    // Rows added later (another filter, "Show more", a group opened) are watched too.
    const added = new MutationObserver(watch);
    added.observe(root, { childList: true, subtree: true });
    return () => {
      controller.abort();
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
    !phraseQuery || [p.text, p.translation, p.sentence, p.note].some((t) => t?.toLowerCase().includes(phraseQuery));
  const savedPhrases = useMemo(() => phraseStore.list(lang), [lang, phraseVer]);
  const visiblePhrases = useMemo(
    () => savedPhrases.filter((p) => (filter === 'all' || displayLevel(config, p.level) === filter) && phraseMatches(p)),
    [savedPhrases, filter, phraseQuery, config],
  );
  const phraseLevelCounts = useMemo(() => {
    const tally = new Map<Level, number>();
    for (const p of savedPhrases) {
      if (!phraseMatches(p)) continue;
      const shown = displayLevel(config, p.level);
      tally.set(shown, (tally.get(shown) ?? 0) + 1);
    }
    return tally;
  }, [savedPhrases, phraseQuery, config]);
  const showingPhrases = kind === 'phrases';

  const query = normalizeWord(search, lang);
  // A word stored at a level the configuration does not have is listed under the level it is shown as.
  const visible = useMemo(
    () =>
      words.filter(
        (w) => (filter === 'all' || displayLevel(config, w.level) === filter || pinned.has(w.word)) && (!query || w.word.includes(query) || noteMatches(w.word)),
      ),
    [words, filter, query, noteQuery, pinned, config, noteVer],
  );
  // The number under each status filter: the words that match the search with that status, each word once
  // however many of its forms are listed (forms share their dictionary form's level, vocabulary.ts).
  const levelCounts = useMemo(() => {
    const tally = new Map<Level, number>();
    const counted = new Set<string>();
    for (const w of words) {
      if (query && !w.word.includes(query) && !noteMatches(w.word)) continue;
      const key = vocabulary.levelWord(lang, w.word);
      if (counted.has(key)) continue;
      counted.add(key);
      const shown = displayLevel(config, w.level);
      tally.set(shown, (tally.get(shown) ?? 0) + 1);
    }
    return tally;
  }, [words, query, noteQuery, config, lang, noteVer]);
  // A filter for a level that was removed falls back to All.
  useEffect(() => {
    if (filter !== 'all' && !config.some((level) => level.id === filter)) setFilter('all');
  }, [config, filter]);
  const counts = bookMode ? bookWords : null;
  const groups = useMemo(
    () => {
      // The forms the saved levels follow group words too, where the panel's own lemmas do not know them.
      const known = new Map(lemmas);
      for (const w of visible) {
        const key = vocabulary.levelWord(lang, w.word);
        if (key !== w.word && !known.get(w.word)) known.set(w.word, key);
      }
      return groupWords(visible, known, counts ? { counts, order } : undefined);
    },
    [visible, lemmas, counts, order, lang],
  );
  const groupCount = useMemo(() => groups.filter((g) => g.words.length > 1).length, [groups]);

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
    if (previous.length > 0) showUndo(message(previous.length), undoSet(vocabulary, lang, previous));
  }

  function pin(entries: WordLevel[]): void {
    setPinned((current) => new Set([...current, ...entries.map((w) => w.word)]));
  }

  function cycle(entry: WordLevel): void {
    const entries = [{ word: entry.word, level: nextLevel(config, entry.level) }];
    pin(entries);
    void save(entries);
  }

  function markGroup(group: WordGroup, level: Level): void {
    const entries = group.words.filter((w) => w.level !== level).map((w) => ({ word: w.word, level }));
    if (entries.length === 0) return;
    pin(entries);
    const status = levelWord(config, level);
    void setLevels(entries, (n) => `Marked ${n} ${n === 1 ? 'word' : 'words'} as ${status}`);
  }

  function forget(inBookOnly: boolean): void {
    setConfirming(false);
    const saved = vocabulary.saved(lang).filter((w) => !inBookOnly || bookWords?.has(w.word));
    const entries = saved.map((w) => ({ word: w.word, level: 0 as const }));
    setLevels(entries, (n) => `Set ${formatCount(n)} ${n === 1 ? 'word' : 'words'}${inBookOnly ? ' in this book' : ''} back to unknown`);
  }

  function rememberLemma(word: string, lemma: string | null): void {
    if (lemmas.get(word) === lemma && lemmas.has(word)) return;
    setLemmas((current) => new Map(current).set(word, lemma));
    putLemmas(lang, new Map([[word, lemma]])).catch(() => {});
    if (lemma) forms.learn(lang, word, lemma);
  }

  const exportWords = downloadBackup;

  async function importWords(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0];
    if (!file) return;
    try {
      let data: unknown;
      try {
        data = JSON.parse(await file.text());
      } catch {
        throw new BackupError(NOT_A_BACKUP);
      }
      showNotice(describeRestore(await restoreBackup(data)));
    } catch (error) {
      if (error instanceof BackupError) showError(error.message);
      else {
        console.error('[vocab] import failed:', error);
        showError('Could not restore that file. Nothing in your vocabulary was changed.');
      }
    }
    input.value = '';
  }

  /** Change a filter and go back to the first page. */
  function refilter(change: () => void): void {
    change();
    setLimit(PAGE);
    setPinned(new Set());
  }

  let status = '';
  if (!book) status = 'No book open';
  else if (scan && !scan.words) status = scan.progress > 0 ? `Scanning ${Math.round(scan.progress * 100)}%` : 'Scanning book…';
  else if (scan?.words) {
    const n = scan.words.size;
    status = n > 0 ? `${formatCount(n)} unique ${n === 1 ? 'word' : 'words'}` : 'No words found';
  }

  return (
    <div
      ref={panelElement}
      id="vocab-panel"
      class={'vocab-panel' + (open ? ' open' : '')}
      inert={!open}
      role="region"
      aria-labelledby="vocab-panel-title"
    >
      <div class="vocab-header">
        <h2 id="vocab-panel-title" class="panel-title">Vocabulary</h2>
        <div class="vocab-header-actions">
          {/* At the top, where it is seen without scrolling the list. Placeholder text, for the writer's review (story 22.1). */}
          <button type="button" class="btn-secondary vocab-practice-btn" title="Practise your saved words with cards (L)" aria-keyshortcuts="L" onClick={openPractice}>
            <Icon name="practice" size={18} />
            Practice
          </button>
          <VocabMenu
            open={menuOpen}
            onOpen={setMenuOpen}
            confirming={confirming}
            saved={vocabulary.saved(lang).length}
            inBookDisabled={!bookWords || bookWords.size === 0}
            onBackUp={() => void exportWords()}
            onImport={() => importInput.current?.click()}
            markKnownNoun={book ? noun : null}
            onMarkKnown={() => markChapterKnown()}
            onForgetInBook={() => forget(true)}
            onAsk={() => setConfirming(true)}
            onForgetAll={() => {
              setMenuOpen(false);
              forget(false);
            }}
            onCancel={() => setConfirming(false)}
          />
          <button type="button" class="toolbar-btn vocab-close-btn" aria-label="Close vocabulary" onClick={() => (panel.value = null)}>
            <Icon name="close" />
          </button>
        </div>
        <input
          ref={importInput}
          type="file"
          aria-label="Choose a backup or word list file to import"
          class="vocab-import-input"
          accept=".json"
          hidden
          onChange={(e) => importWords(e.currentTarget)}
        />
      </div>
      {/* Search and the status filters stay at the top while the rest scrolls under them. */}
      <div class={'vocab-scroll' + (scrolled ? ' scrolled' : '')} onScroll={(e) => setScrolled(e.currentTarget.scrollTop > 0)}>
      <div class="vocab-filters">
        {/* Placeholder text, for the writer. */}
        <div class="segmented vocab-level-btns vocab-kind" role="group" aria-label="Show">
          {(['words', 'phrases'] as const).map((k) => (
            <button
              type="button"
              key={k}
              class={'vocab-kind-btn' + (kind === k ? ' active' : '')}
              aria-pressed={kind === k}
              onClick={() => refilter(() => setKind(k))}
            >
              {k === 'words' ? 'Words' : 'Phrases'}
            </button>
          ))}
        </div>
        <input
          type="search"
          class="vocab-search input-full"
          placeholder={showingPhrases ? 'Search phrases…' : 'Search words…'}
          aria-label={showingPhrases ? 'Search phrases' : 'Search words'}
          value={search}
          onInput={(e) => refilter(() => setSearch(e.currentTarget.value))}
        />
        {/* With more than three levels the filters do not fit one row of a phone's panel: they wrap as chips (vocab-panel.css). */}
        <div class={config.length > 3 ? 'vocab-level-btns vocab-level-chips' : 'segmented vocab-level-btns'} role="group" aria-label="Filter by word status">
          {filters(config).map((f) => (
            <button
              type="button"
              key={f.value}
              class={'vocab-lvl-btn' + (filter === f.value ? ' active' : '')}
              title={f.title}
              aria-pressed={filter === f.value}
              onClick={() => refilter(() => setFilter(f.value))}
            >
              {f.value === 'all' ? (
                <span class="vocab-lvl-name">{f.name}</span>
              ) : (
                <>
                  <LevelMark level={f.value} class="vocab-lvl-name">
                    {f.name}
                  </LevelMark>{' '}
                  <span class="vocab-lvl-count">{formatCount((showingPhrases ? phraseLevelCounts : levelCounts).get(f.value) ?? 0)}</span>
                </>
              )}
            </button>
          ))}
        </div>
      </div>
      {/* Without a book (opened from the start screen) the row would only say so: it is left out. */}
      {book && !showingPhrases && (
      <div class="vocab-book-row">
          <label class="vocab-book-toggle">
            <input
              type="checkbox"
              class="switch vocab-book-cb"
              disabled={!book}
              checked={bookMode}
              onChange={(e) => {
                const checked = e.currentTarget.checked;
                refilter(() => setInBook(checked));
                if (checked && book && !scan) startScan(book);
              }}
            />
            <span class="vocab-book-label">In this book</span>
          </label>
          {bookMode && (
            <select
              class="vocab-order"
              aria-label="Order"
              value={order}
              onChange={(e) => {
                const value = e.currentTarget.value === 'alphabetical' ? 'alphabetical' : 'frequency';
                refilter(() => setOrder(value));
              }}
            >
              <option value="frequency">Most frequent</option>
              <option value="alphabetical">A to Z</option>
            </select>
          )}
          <span class="vocab-scan-status" title="Total unique words in this book">
            {status}
          </span>
      </div>
      )}
      {/* A right-to-left book's words run and align right, their counts on the left. */}
      <div class="vocab-list book-lang" dir={reader.rtl.value ? 'rtl' : undefined}>
        {showingPhrases ? (
          visiblePhrases.length === 0 ? (
            <div class="vb-empty">{phraseEmpty(savedPhrases.length, filter, phraseQuery)}</div>
          ) : (
            <PhraseList phrases={visiblePhrases} language={lang} onOpen={openSavedPhrase} />
          )
        ) : visible.length === 0 ? (
          <div class="vb-empty">{emptyMessage(bookMode, scan, words.length, filter, query, book !== null)}</div>
        ) : (
          <>
            <WordList
              groups={groups.slice(0, limit)}
              language={lang}
              counts={counts}
              expanded={expanded}
              onExpand={(word) => setExpanded(expanded === word ? null : word)}
              onCycle={cycle}
              onMark={markGroup}
              hasNote={(word) => notes.get(lang, word) !== null}
              detail={(word) => (
                <WordDetail language={lang} word={word} book={book} hasLemma={lemmas.has(word)} onLemma={rememberLemma} note={notes.get(lang, word)} />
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
      </div>
      {!showingPhrases && (names.length > 0 || findNames) && (
        <div class="vocab-names-row">
          {names.length > 0 && (
            <button type="button" class="vb-show-more vocab-names-btn" title="View or undo ignored names in Settings → Word corrections" onClick={openCorrectionSettings}>
              {formatCount(names.length)} {names.length === 1 ? 'name' : 'names'} set aside
            </button>
          )}
          {findNames && book && <FindNames book={book} lang={lang} />}
        </div>
      )}
      {/* The summary; Practice is in the header, Mark known, Back up, Import and Forget in its More menu. */}
      <div class="vocab-actions">
        <div class="vocab-summary" title="Words matching your current filters">
          {showingPhrases
            ? visiblePhrases.length > 0 && `Showing ${formatCount(visiblePhrases.length)} phrase${visiblePhrases.length === 1 ? '' : 's'}`
            : visible.length > 0 &&
            `Showing ${formatCount(visible.length)} word${visible.length === 1 ? '' : 's'}` +
              (groupCount > 0 ? ` · ${formatCount(groupCount)} group${groupCount === 1 ? '' : 's'}` : '')}
        </div>
      </div>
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
  /** "chapter" or "section" when a book is open, for "Mark unknown words in this chapter as known"; null hides it. */
  markKnownNoun: string | null;
  onMarkKnown(): void;
  onBackUp(): void;
  onImport(): void;
  onForgetInBook(): void;
  onAsk(): void;
  onForgetAll(): void;
  onCancel(): void;
}

/**
 * The header's More button and its menu (the toolbar's menu classes): Back up
 * and Import, then under a line the actions that change many words at once:
 * Mark known (with a book open) and the two Forget buttons. A click outside or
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
        <button
          type="button"
          class="overflow-item vocab-export-item"
          role="menuitem"
          tabIndex={-1}
          title="Save all your words, corrections, and settings to a backup file"
          onClick={item(props.onBackUp)}
        >
          <Icon name="back-up" /> Back up
        </button>
        <button type="button" class="overflow-item vocab-import-item" role="menuitem" tabIndex={-1} title="Restore a backup file or import a plain list of words" onClick={item(props.onImport)}>
          <Icon name="import" /> Import
        </button>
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
              {props.markKnownNoun && (
                <button
                  type="button"
                  class="overflow-item vocab-mark-page-btn"
                  role="menuitem"
                  tabIndex={-1}
                  title={`Mark every unknown word in this ${props.markKnownNoun} as known—words you are learning stay untouched (K)`}
                  onClick={item(props.onMarkKnown)}
                >
                  <Icon name="mark-known" /> Mark unknown words in this {props.markKnownNoun} as known
                </button>
              )}
              <button
                type="button"
                class="overflow-item overflow-danger"
                role="menuitem"
                tabIndex={-1}
                title="Set all saved words from this book back to unknown"
                disabled={props.inBookDisabled}
                onClick={item(props.onForgetInBook)}
              >
                <Icon name="undo" /> Forget in book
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
                <Icon name="undo" /> Forget all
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
function FindNames({ book, lang }: { book: Book; lang: string }): JSX.Element {
  const search = nameSearchOf(book, lang);
  // Shown as it runs; said (from a region there from the start of the search) when it starts and when it ends.
  const live = (text: string, said: string) => (
    <>
      <span class="vocab-names-status">{text}</span>
      <LiveRegion text={said} />
    </>
  );
  if (search.kind === 'running') return live(`Scanning the book for names… ${Math.round(search.progress * 100)}%`, 'Scanning the book for names…');
  if (search.kind === 'done') {
    const n = search.names.length;
    if (n === 0) return live('No likely names found.', 'No likely names found.');
    // Placeholder text, for the writer's review.
    return (
      <button type="button" class="vb-show-more vocab-find-names-btn" title="Confirm or dismiss each name in Settings → Word corrections" onClick={openCorrectionSettings}>
        {`Check ${formatCount(n)} likely ${n === 1 ? 'name' : 'names'}`}
      </button>
    );
  }
  const runHere = canSuggestNames(lang);
  return (
    <button
      type="button"
      class="vb-show-more vocab-find-names-btn"
      title={runHere ? 'Scan this book for character and place names' : 'Open Settings → Word corrections to scan this book for character and place names'}
      onClick={() => (runHere ? startNameSearch(book, lang) : openCorrectionSettings())}
    >
      Find names in this book
    </button>
  );
}

/** Why the phrase list is empty. Placeholder text, for the writer. */
function phraseEmpty(total: number, filter: Filter, query: string): string {
  if (total === 0) return 'No phrases saved yet. Select several words in the book and choose a status for the phrase.';
  if (query) return `No phrases matching “${query}” in this filter.`;
  if (filter === 0) return 'Phrases are not saved as unknown.';
  return 'No phrases match the current filters.';
}

/** Why the list is empty. */
function emptyMessage(inBook: boolean, scan: Scan | null, total: number, filter: Filter, query: string, hasBook = true): JSX.Element | string {
  if (inBook && scan && !scan.words) return 'Reading through the book to list its words…';
  if (inBook && total === 0) {
    return (
      <>
        No readable words were found in this book.
        <br />
        Uncheck “In this book” above to see all your saved words.
      </>
    );
  }
  if (total === 0) {
    return (
      <>
        No vocabulary saved yet.
        <br />
        Tap words while reading to mark them as learning or known.
      </>
    );
  }
  if (filter === 0 && !inBook) {
    // Without a book there is no "In this book" to check. Placeholder text, for the writer's review.
    return hasBook
      ? 'Unknown words are not saved in your vocabulary list. Check “In this book” above to browse unknown words from this book.'
      : 'Unknown words are not saved in your vocabulary list. Open a book to browse its unknown words.';
  }
  if (query) return `No words matching “${query}” in this filter.`;
  return 'No words match the current filters.';
}
