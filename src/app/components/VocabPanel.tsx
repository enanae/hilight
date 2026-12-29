/**
 * Vocabulary (stories VT1 to VT16): the reader's words, those of the open book or all saved when none is open, by
 * dictionary form. Two surfaces: a top bar and a bottom bar that stay put on the desk tone, and the list between them
 * on paper, which alone scrolls (VT16). The top bar holds the title with Words / Phrases, the search with Choose, the
 * share of the book's text known, and the order (Recent, Most frequent, A to Z); the bottom bar the level row and Close.
 */
import { useBookScan } from './vocab/use-book-scan';
import { useLemmas } from './vocab/use-lemmas';
import { useSavedPhrases } from './vocab/use-saved-phrases';
import { percentText } from '../../percent';
import type { JSX } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { smoothScroll } from '../../reader/axis';
import { KNOWN, type Book, type Level } from '../../types';
import { ReviewSheet } from './vocab/ReviewSheet';
import { useCoverageOf } from '../book-coverage';
import { titleOf } from '../book-titles';
import { sittings } from '../diary';
import { ActionMenu } from './ActionMenu';
import { PanelResizer } from './PanelResizer';
import { VOCAB_WORD_PLACE } from '../panel-width';
import { FrameLastRow } from './frame/FrameParts';
import { useBackCloses } from '../back-closes';
import { useEscapeCloses } from '../escape';
import { reader } from '../book-reader';
import { useDayStacks } from './vocab/use-day-stacks';
import { useFocusReturn } from '../focus';
import { useComesInFirstTime, usePageCard } from '../comes-in';
import { suggestsNames } from '../names';
import { language, lastLooked, levels, panel, vocabularyVersion, bookSplitting } from '../state';
import { useWordPageStack } from './vocab/use-word-page-stack';
import { PhraseView } from './vocab/PhraseView';
import { usePhraseForms } from './vocab/use-phrase-forms';
import { useOutOfSight } from './use-out-of-sight';
import { SIDE_BY_SIDE, useMediaQuery } from '../use-media';
import { SearchField } from './SearchField';
import { KindRow } from './vocab/TopBars';
import { type RowProps } from './vocab/WordList';
import { notes } from '../../notes/notes';
import { lastInput } from '../input-modality';
import { PanelBottom } from './vocab/PanelBottom';
import { useBarPlaces } from './vocab/use-bar-places';
import { useOpenPhrase } from './vocab/use-open-phrase';
import { usePanelKeys } from './vocab/use-panel-keys';
import { usePinnedWords } from './vocab/use-pinned-words';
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
import { listMenu } from './vocab/list-menu';
import { searchHint } from './vocab/search-hint';
import { choosePhraseLevel } from './vocab/phrase-changes';
import { ShareRoom } from './vocab/ShareRoom';
import { IgnoredRow, useIgnoredList } from './vocab/IgnoredRow';
import { FindNames } from './vocab/FindNames';
import { MARKED_HOW } from './vocab/marked-filter';

/** The fields among the words listed. Those on a word's own page need nothing: Safari shows them itself. */
const FIELDS_IN_THE_LIST = '.vocab-search, .vt-list-edit input, .vt-phrase-missing .definition-box input';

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

  // The open book's words when a book is open, all saved words when none is (VT1) or when the reader asks for them.
  const choices = useListChoices(lang, book !== null, open);
  const { bookMode, kind, setKind, showingPhrases, search, setSearch, filter, setFilter, order } = choices;
  const position = useListPosition();
  const { limit, setLimit, from, setFrom, setGoingTo, focused, setFocused, cameBackTo, setCameBackTo, listScroll } = position;
  const pages = useWordPageStack();
  const { entries, entry, setEntry, setEntries, stepBack } = pages;
  const { pinned, unpinAll, giveLevels } = usePinnedWords({ open, book, lang });
  const panelElement = useRef<HTMLDivElement>(null);
  // The first opening comes in as later ones do.
  useComesInFirstTime(open, panelElement);
  usePageCard(open, panelElement);
  // No swipe down to close, and so no handle: Vocabulary is a whole page of lists, and a pull down meant as a scroll up
  // closed it (Ane, 10 Dec: "maybe only use the button for closing"). Close, the phone's back and Escape close it.
  // Opened, the panel's title takes focus, so that the list's keys work at once (↓ goes to the first row) and Tab
  // goes on to the search. Closing returns focus to the button that opened the panel.
  useFocusReturn(open, panelElement, (el) => el.querySelector<HTMLElement>('#vocab-panel-title'));
  const choosing = useChoosing({ open, book, lang, levelNameOf }, position, setEntries);
  const { chosen, setChosen, reviewing, setReviewing } = choosing;
  const sought = useSoughtWord({ open, book, lang }, choices, position, pages, refilter);
  const { openPhraseId, openedFromCard, phraseFromBook, closePhrasePage } = sought;
  // The phone's back and the browser's: one step from an entry to the list, then to the book (CF8).
  useBackCloses(open, () => (panel.value = null));
  useBackCloses(open && chosen !== null, () => setChosen(null));
  useEscapeCloses(open && chosen !== null, () => setChosen(null));
  useBackCloses(open && openPhraseId !== null, () => goBack());
  useBackCloses(open && entries.length > 0, () => goBack(), entries.length);

  const scan = useBookScan(open, book, lang, splitting);
  const index = scan?.index ?? null;
  const bookWords = index?.words ?? null;

  // The cached dictionary forms; the missing ones of saved words are fetched for the rows on screen.
  const { lemmas, loaded: lemmasLoaded } = useLemmas(open, lang, panelElement);
  // Saved phrases of this language, newest first (loaded when the panel opens).
  const phrases = useSavedPhrases({ open, lang, search, filter, config, order });
  const { saved: savedPhrases } = phrases;
  // Each saved phrase as a dictionary lists it (Ane, 10 Dec): "dejar caer" for "dejó caer".
  const phraseForm = usePhraseForms(open, lang, savedPhrases);

  // On a wide computer the open word or phrase stands beside the list (VT10), which stays in use; elsewhere it covers it.
  const sideBySide = useMediaQuery(SIDE_BY_SIDE);
  const { listWaits, pageOnly } = useListWaits({ sideBySide, coming: sought.cardPageComing, covering: entries.length > 0 && openedFromCard.current });
  const listed = useListedRows({ open, book, lang, config, index, lemmas, listVersion, sittingsShown: shownVersion.current.sittings, pinned, pageOnly }, choices, position);
  const { view, groups, allGroups, marked, levelOfGroup } = listed;
  // Counted as the bottom bar counts it, worked out again when a level is left out of practice too (known-share.ts).
  const coverage = useCoverageOf(book ? bookWords : null, lang, listVersion);
  // A filter for a level that was removed falls back to All; so does Known in Most frequent, which leaves Known out.
  useEffect(() => {
    if (filter !== 'all' && !config.some((level) => level.id === filter)) setFilter('all');
  }, [config, filter]);
  useEffect(() => {
    if (order === 'frequent' && filter === KNOWN && !showingPhrases) setFilter('all');
  }, [order, filter, showingPhrases]);
  // As in CorrectionSettings, which offers the search.
  const findNames = book !== null && suggestsNames(lang);
  const page = useWordPage({ open, book, lang, entry, allGroups, read: index, lemmas });
  const { entryGroup } = page;
  const { openPhrase, showPhrase, forgetOpenPhrase } = useOpenPhrase(savedPhrases, sought, () => setEntries([]));
  /** Whether a word's or a phrase's page is open. */
  const pageOpen = entryGroup !== null || openPhrase !== null;
  /** Something is open over the list: the list and its bars are left alone until it closes. */
  const covered = !sideBySide && pageOpen;
  const wordBeside = sideBySide && pageOpen;
  // Words marked all at once on a day, for its stack, and the chapters read that day (vocab/use-day-stacks.ts).
  const days = useDayStacks(lang, book, page.chapterOf, shownVersion.current.sittings, (word) => MARKED_HOW.some((how) => marked[how].has(word)));

  /** Change what is listed and go back to the first page. */
  function refilter(change: () => void): void {
    setGoingTo(null);
    change();
    setLimit(PAGE);
    setFrom(0);
    // With nothing marked since the list was shown, its rows' dates and marks are as they were read: the same empty set
    // and the dates kept, or each key typed in the search built the whole list again and read every row's date afresh.
    if (pinned.size === 0) return;
    unpinAll();
    listed.shown.forget();
  }

  // While the list waits it has no rows, which says nothing about whether the word looked for is in it.
  const settled = !listWaits && (!bookMode || (index !== null && lemmasLoaded));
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

  const keyRows = showingPhrases ? [] : groups.slice(from, limit).map((group) => group.key);
  // Opened from the word panel while reading, the word's page goes back where the reader came from, the book
  // (Ane, 9 Dec): "Back to list" led to a list they never opened.
  const wordBackLabel = entries.length > 1 ? `Back to ${entries.at(-2)}` : openPhrase ? `Back to ${openPhrase.text}` : openedFromCard.current ? backToBook(book) : 'Back to Vocabulary';
  /** One step back from the page shown, the same for its Back button, Escape and a phone's back gesture. */
  function goBack(): void {
    if (entries.length === 0) return closePhrasePage();
    if (entries.length === 1 && openPhrase === null && openedFromCard.current) return void (panel.value = null);
    if (entries.length === 1) setCameBackTo(entries[0]!);
    stepBack();
  }
  const givePhraseLevel = openPhrase && ((level: Level) => void choosePhraseLevel(openPhrase, level, levelNameOf(level)));

  const close = () => (panel.value = null);
  usePanelKeys({
    open,
    reviewing,
    panel: panelElement,
    listScroll,
    rows: keyRows,
    focused,
    groups,
    entryGroup,
    pageOpen,
    search,
    clearSearch: () => setSearch(''),
    focusRow(key) {
      setGoingTo(null);
      setFocused(key);
    },
    openWord,
    goBack,
    close,
    giveLevels,
    givePhraseLevel: entryGroup ? null : givePhraseLevel,
  });
  const { inScroll, searchBelow, barsFolded, shortcuts } = useBarPlaces({ open, listScroll, choosing: chosen !== null, search });
  const outOfSight = useOutOfSight(panelElement, FIELDS_IN_THE_LIST, open);
  const reading = book && scan && !index ? (scan.progress > 0 ? `Reading through the book… ${percentText(scan.progress)}` : 'Reading through the book…') : '';
  const shareShown = !showingPhrases && !search;
  const shareWaiting = shareShown && book !== null && coverage === null;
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
  const ignored = useIgnoredList(scroll.drawEnd);
  const menuActions = listMenu({ book, lang, refilter, startChoosing: choosing.startChoosing, showIgnored: ignored.show }, choices, listed);
  const searchRow = (
    <div class="vt-search-row">
      <SearchField class="vocab-search" label={showingPhrases ? 'Search phrases' : 'Search words'} search={search} placeholder={searchHint(choices, { lang, bookMode, levelCounts, savedWords: listed.wordCount.total, levelNameOf })} onSearch={(text) => refilter(() => setSearch(text))} />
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
      class={'vocab-panel frame frame-page frame-footline-closes' + (open ? ' open' : '') + (entryGroup ? ' showing-entry' : '') + (wordBeside ? ' side-by-side' : '') + (outOfSight ? ' above-keyboard' : '')}
      style={outOfSight ?? undefined}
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
        {!showingPhrases && <IgnoredRow lang={lang} names={listed.names} open={ignored.open} asked={ignored.asked} onToggle={ignored.toggle} />}
      </div>
      <PanelBottom
        config={config}
        bookMode={bookMode}
        choices={choices}
        choosing={choosing}
        counts={levelCounts}
        covered={covered || reviewing}
        thumbBars={searchBelow ? [searchRow, kindRow] : null}
        folded={barsFolded}
        refilter={refilter}
      />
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
      {!entryGroup && openPhrase && givePhraseLevel && (
        <PhraseView
          row={openPhrase}
          form={phraseForm(openPhrase)}
          onChoose={givePhraseLevel}
          onOpenWord={(word) => setEntries([word])}
          onForget={forgetOpenPhrase}
          onBack={goBack}
          book={page.wordBook}
          chapterOf={page.wordChapterOf}
          backLabel={phraseFromBook.current ? backToBook(book) : 'Back to Vocabulary'}
          onReadThere={page.readThere}
        />
      )}
      {entryGroup && <WordPage group={entryGroup} lang={lang} book={book} splitting={splitting} page={page} pages={pages} backLabel={wordBackLabel} onBack={goBack} />}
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
