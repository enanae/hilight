/**
 * Vocabulary (stories VT1 to VT16): the reader's words, those of the open book or all saved when none is open, by
 * dictionary form. Two surfaces: a top bar and a bottom bar that stay put on the desk tone, and the list between them
 * on paper, which alone scrolls (VT16). The top bar holds the title with Words / Phrases, the search with Choose, the
 * share of the book's text known, and the order (Recent, Most frequent, A to Z); the bottom bar the level row and Close.
 */
import { ReasonLine } from './ReasonLine';
import { useBookScan } from './vocab/use-book-scan';
import { useLemmas } from './vocab/use-lemmas';
import { useSavedPhrases } from './vocab/use-saved-phrases';
import { percentText } from '../../percent';
import type { JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { smoothScroll } from '../../reader/axis';
import { KNOWN, type Book, type Level, type WordLevel } from '../../types';
import { ReviewSheet } from './vocab/ReviewSheet';
import { useCoverageOf } from '../book-coverage';
import { titleOf } from '../book-titles';
import { sittings } from '../diary';
import { shownLevels } from '../level-order';
import { useListKeys } from './vocab/use-list-keys';
import { ActionMenu } from './ActionMenu';
import { PanelResizer } from './PanelResizer';
import { VOCAB_WORD_PLACE } from '../panel-width';
import { FrameLastRow } from './frame/FrameParts';
import { useBackCloses } from '../back-closes';
import { vocabulary } from '../../vocab/vocabulary';
import { reader } from '../book-reader';
import { useDayStacks } from './vocab/use-day-stacks';
import { useFocusReturn } from '../focus';
import { useComesInFirstTime } from '../comes-in';
import { suggestsNames } from '../names';
import { language, lastLooked, levels, panel, showError, vocabularyVersion, bookSplitting } from '../state';
import { useWordPageStack } from './vocab/use-word-page-stack';
import { PhraseView } from './vocab/PhraseView';
import { usePhraseForms } from './vocab/use-phrase-forms';
import { useCompactBar } from './vocab/use-fold';
import { useFoldingBars } from './vocab/use-folding-bars';
import { BARS_BESIDE_LIST, PHONE_UPRIGHT, SIDE_BY_SIDE, useMediaQuery } from '../use-media';
import { LevelFilter } from './vocab/LevelFilter';
import { ListFilter } from './vocab/ListFilter';
import { KindRow, SearchField } from './vocab/TopBars';
import { type RowProps } from './vocab/WordList';
import { notes } from '../../notes/notes';
import { lastInput } from '../input-modality';
import { useChoosing } from './vocab/use-choosing';
import { PAGE, useListPosition } from './vocab/list-position';
import { useListChoices } from './vocab/use-list-choices';
import { useSoughtWord } from './vocab/use-sought-word';
import { useListedRows } from './vocab/use-listed-rows';
import { useListWaits } from './vocab/use-list-waits';
import { useListScroll } from './vocab/use-list-scroll';
import { useWordPage } from './vocab/use-word-page';
import { WordPage } from './vocab/WordPage';
import { ListTop } from './vocab/ListTop';
import { ListRows } from './vocab/ListRows';
import { AnkiSheet } from './vocab/AnkiSheet';
import { listMenu } from './vocab/list-menu';
import { searchHint } from './vocab/search-hint';
import { choosePhraseLevel, forgetPhrase } from './vocab/phrase-changes';
import { ShareRoom } from './vocab/ShareRoom';
import { IgnoredRow } from './vocab/IgnoredRow';
import { FindNames } from './vocab/FindNames';
import { MARKED_HOW } from './vocab/marked-filter';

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
  const levelNameOf = (level: Level) => config.find((l) => l.id === level)?.name ?? '';

  // The open book's words when a book is open, all saved words when none is (VT1).
  const bookMode = book !== null;
  const choices = useListChoices(lang, bookMode);
  const { kind, setKind, showingPhrases, search, setSearch, filter, setFilter, order, readerLists, shownList, setListShown, setListEdit } = choices;
  const position = useListPosition();
  const { limit, setLimit, from, setFrom, setGoingTo, focused, setFocused, cameBackTo, setCameBackTo, listScroll } = position;
  const pages = useWordPageStack();
  const { entries, entry, setEntry, setEntries, stepBack } = pages;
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
  const choosing = useChoosing({ open, book, lang, levelNameOf }, position, setEntries);
  const { chosen, setChosen, reviewing, setReviewing } = choosing;
  // Another opening, book or language builds the list again, so nothing need stay listed.
  useEffect(() => setPinned((current) => (current.size === 0 ? current : new Set())), [open, book, lang]);
  const sought = useSoughtWord({ open, book, lang }, choices, position, pages, refilter);
  const { openPhraseId, setOpenPhraseId, setShownPhrase, openedFromCard, phraseFromBook, closePhrasePage } = sought;
  // The phone's back and the browser's: one step from an entry to the list, then to the book (CF8).
  useBackCloses(open, () => (panel.value = null));
  // The ignored words' list under the word list, and how often ⋯'s "Ignored words" asked for it (each time it is brought into view).
  const [ignoredOpen, setIgnoredOpen] = useState(false);
  const [ignoredAsked, setIgnoredAsked] = useState(0);
  useBackCloses(open && chosen !== null && !reviewing, () => setChosen(null));
  useBackCloses(open && reviewing, () => setReviewing(false));
  const [exporting, setExporting] = useState(false);
  useBackCloses(open && exporting, () => setExporting(false));
  useBackCloses(open && openPhraseId !== null, closePhrasePage);
  useBackCloses(open && entries.length > 0, stepBack);

  const scan = useBookScan(open, book, lang, splitting);
  const index = scan?.index ?? null;
  const bookWords = index?.words ?? null;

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
  // Saved phrases of this language, newest first (loaded when the panel opens).
  const phrases = useSavedPhrases({ open, lang, search, filter, config, order });
  const { saved: savedPhrases } = phrases;
  // Each saved phrase as a dictionary lists it (Ane, 10 Dec): "dejar caer" for "dejó caer".
  const phraseForm = usePhraseForms(open, lang, savedPhrases);

  // On a wide computer the open word or phrase stands beside the list (VT10), which stays in use; elsewhere it covers it.
  const sideBySide = useMediaQuery(SIDE_BY_SIDE);
  // Only where the page covers the list: beside it, the list read "No words match the current filters" (Ane, 18 Dec).
  const pageOnly = useListWaits(sideBySide && sought.cardPageComing) || (!sideBySide && (sought.cardPageComing || (entries.length > 0 && openedFromCard.current)));
  const listed = useListedRows({ open, book, lang, config, index, lemmas, listVersion, sittingsShown: shownVersion.current.sittings, pinned, pageOnly }, choices, position);
  const { view, groups, allGroups, marked, levelOfGroup } = listed;
  // Counted as the bottom bar counts it, worked out again when a level is left out of practice too (known-share.ts).
  const coverage = useCoverageOf(bookMode ? bookWords : null, lang, listVersion);
  // A filter for a level that was removed falls back to All; so does Known in Most frequent, which leaves Known out.
  useEffect(() => {
    if (filter !== 'all' && !config.some((level) => level.id === filter)) setFilter('all');
  }, [config, filter]);
  useEffect(() => {
    if (order === 'frequent' && filter === KNOWN && !showingPhrases) setFilter('all');
  }, [order, filter, showingPhrases]);
  // As in CorrectionSettings, which offers the search.
  const findNames = book !== null && suggestsNames(lang);
  const page = useWordPage({ open, book, lang, entry, allGroups, bookWords, lemmas });
  const { entryGroup } = page;
  // The open phrase as stored now, so that a level picked in its sheet shows at once; gone once forgotten.
  const openPhrase =
    openPhraseId === null ? null : (savedPhrases.find((p) => p.id === openPhraseId) ?? (sought.unsavedPhrase?.id === openPhraseId ? sought.unsavedPhrase : null));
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
  // Words marked all at once on a day, for its stack, and the chapters read that day (vocab/use-day-stacks.ts).
  const days = useDayStacks(lang, book, page.chapterOf, shownVersion.current.sittings, (word) => MARKED_HOW.some((how) => marked[how].has(word)));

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
    listed.shown.forget();
  }

  const settled = !bookMode || (index !== null && lemmasLoaded);
  const scroll = useListScroll({ open, book, lang, settled, elsewhere: entries.length > 0 || openPhraseId !== null || chosen !== null }, choices, position, listed);

  /** The reader moves the list, presses in it or uses a key: it is not taken back to where they were, and the row they came back to lets go of its fill. */
  const onListTouched = () => {
    if (cameBackTo !== null && entries.length === 0) setCameBackTo(null);
    position.returningTo.current = null;
    position.earlierHeld.letGo();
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

  const forgetOpenPhrase = () => {
    if (!openPhrase) return;
    setOpenPhraseId(null);
    void forgetPhrase(openPhrase);
  };
  // Opened from the word panel while reading, the word's page goes back where the reader came from, the book
  // (Ane, 9 Dec): "Back to list" led to a list they never opened.
  const wordBackLabel = entries.length > 1 ? `Back to ${entries.at(-2)}` : openPhrase ? `Back to ${openPhrase.text}` : openedFromCard.current ? backToBook(book) : 'Back to Vocabulary';
  const backFromWord = () => {
    if (entries.length === 1 && openPhrase === null && openedFromCard.current) return void (panel.value = null);
    if (entries.length === 1) setCameBackTo(entries[0]!);
    stepBack();
  };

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
  const rowProps: RowProps = {
    language: lang,
    levelOf: levelOfGroup,
    focused,
    cameBackTo,
    // The list's one Tab stop (roving tabindex): the row the keys are on, else the first row.
    tabStop: focused !== null && keyRows.includes(focused) ? focused : (keyRows[0] ?? null),
    // A row reached with Tab is the row the keys are on, so that ↑, ↓, Enter and the digits go on from it.
    onFocusRow: (key) => {
      if (lastInput() === 'keyboard' && key !== focused) setFocused(key);
    },
    onOpen: chosen ? choosing.toggleChosen : openWord,
    hasNote: (word) => notes.get(lang, word) !== null,
    ...(order === 'frequent' && { timesOf: listed.countFrom }),
    chosen,
  };
  /** The rows chosen, in the list's order, wherever the list has moved since. */
  const chosenRows = chosen ? allGroups.filter((group) => chosen.has(group.key)) : [];
  const levelCounts = showingPhrases ? phrases.levelCounts : view.counts;
  const showIgnored = () => {
    setIgnoredOpen(true);
    setIgnoredAsked((n) => n + 1);
  };
  const menuActions = listMenu({ book, lang, refilter, startChoosing: choosing.startChoosing, showIgnored, exportToAnki: () => setExporting(true) }, choices, listed);
  const searchRow = (
    <div class="vt-search-row">
      <SearchField search={search} hint={searchHint(choices, { lang, bookMode, levelCounts, savedWords: listed.wordCount.total, levelNameOf })} phrases={showingPhrases} onSearch={(text) => refilter(() => setSearch(text))} />
      {/* ⋯ beside the search, away from Close (SP4): Choose several (VT8) and Back up now. */}
      <ActionMenu name="More" actions={menuActions} class="vt-more" />
    </div>
  );
  const kindRow = <KindRow kind={kind} covered={covered} onPick={(value) => refilter(() => setKind(value))} />;
  const topParts = (
    <ListTop
      lang={lang}
      config={config}
      bookMode={bookMode}
      choices={choices}
      listed={listed}
      phrases={phrases}
      choosing={choosing}
      covered={covered}
      menuActions={menuActions}
      shortcuts={inScroll && !searchBelow ? shortcuts : null}
      onGoToSearch={() => {
        listScroll.current?.scrollTo({ top: 0, behavior: smoothScroll() });
        panelElement.current?.querySelector<HTMLInputElement>('.vocab-search')?.focus({ preventScroll: true });
      }}
      kindRow={!searchBelow && kindRow}
      searchRow={!searchBelow && searchRow}
      shareLine={!inScroll && shareLine}
      reading={shareWaiting ? '' : reading}
      refilter={refilter}
    />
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
      <div ref={listScroll} class="vocab-scroll vt-paper" inert={covered} onScroll={scroll.onListScroll} onWheel={onListTouched} onTouchMove={onListTouched} onPointerDown={onListTouched} onKeyDown={onListTouched}>
        {inScroll && topParts}
        {inScroll && shareLine && <div class="vt-share-item">{shareLine}</div>}
        {/* A right-to-left book's words run and align right. */}
        <div class="vocab-list book-lang" dir={reader.rtl.value ? 'rtl' : undefined}>
          <ListRows
            lang={lang}
            bookMode={bookMode}
            scan={scan}
            choices={choices}
            listed={listed}
            phrases={phrases}
            position={position}
            scroll={scroll}
            days={days}
            rowProps={rowProps}
            phraseForm={phraseForm}
            shownPhrase={sought.shownPhrase}
            onOpenPhrase={(row) => showPhrase(row.id)}
            onMore={() => setLimit(limit + PAGE)}
            refilter={refilter}
          />
        </div>
        {/* Shown once the words above it are listed, so that it never moves from under a finger. */ !showingPhrases && findNames && book && !reading && (
          <div class="vocab-names-row">
            <FindNames book={book} lang={lang} />
          </div>
        )}
        {!showingPhrases && <IgnoredRow lang={lang} names={listed.names} open={ignoredOpen} asked={ignoredAsked} onToggle={() => setIgnoredOpen(!ignoredOpen)} />}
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
            counts={levelCounts}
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
          onSave={(level) => void choosing.finishChoosing(chosenRows, level)}
          onIgnore={() => void choosing.finishChoosing(chosenRows, 'ignore')}
          onCancel={() => setReviewing(false)}
        />
      )}
      {open && exporting && <AnkiSheet language={lang} onClose={() => setExporting(false)} />}
      {!entryGroup && openPhrase && (
        <PhraseView
          row={openPhrase}
          form={phraseForm(openPhrase)}
          onChoose={(level) => void choosePhraseLevel(openPhrase, level, levelNameOf(level))}
          onOpenWord={(word) => setEntries([word])}
          onForget={openPhraseSaved ? forgetOpenPhrase : null}
          onBack={closePhrasePage}
          book={page.wordBook}
          chapterOf={page.wordChapterOf}
          backLabel={phraseFromBook.current ? backToBook(book) : 'Back to Vocabulary'}
          onReadThere={page.readThere}
        />
      )}
      {entryGroup && <WordPage group={entryGroup} lang={lang} book={book} splitting={splitting} page={page} pages={pages} backLabel={wordBackLabel} onBack={backFromWord} />}
      {/* Last in the panel, so that opening it puts focus on its first control, not on the edge. With a word open beside
          the list (VT10) the edge sets that wider width, kept apart from the list's alone (vocab-layout.css --vt-wide). */}
      {wordBeside ? (
        <PanelResizer key="word" panel={panelElement} place={VOCAB_WORD_PLACE} property="--hl-vocab-word-width" />
      ) : (
        <PanelResizer key="list" panel={panelElement} />
      )}
    </div>
  );
}
