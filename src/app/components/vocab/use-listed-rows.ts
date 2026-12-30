/** The rows of Vocabulary's word list: the words, grouped, filtered, searched and in the order chosen. */
import { useEffect, useMemo, useRef } from 'preact/hooks';
import { displayLevel, type LevelConfig } from '../../../levels/config';
import { loadNotes, notes } from '../../../notes/notes';
import { notesVersion } from '../../../notes/store';
import { normalizeWord } from '../../../text/tokenizer';
import { searchFold } from '../../../text/word-key';
import type { Book, WordLevel } from '../../../types';
import { wordsInSentencesWith } from '../../../vocab/book-scan';
import type { WordGroup } from '../../../vocab/groups';
import { listView, type ListView } from '../../../vocab/list-view';
import { markedByVersion, wordsMarkedByHow } from '../../../vocab/marked-by';
import { ignoredIn } from '../../../vocab/ignored-words';
import { notForMeVersion } from '../../../vocab/not-for-me';
import { vocabulary } from '../../../vocab/vocabulary';
import { savedWordCount } from '../../../vocab/word-count';
import type { WordList } from '../../../vocab/word-lists';
import { reader } from '../../book-reader';
import { correctionsOf } from '../../corrections';
import { bookIdOf } from '../../diary';
import { phraseIdOf } from '../../../practice/items';
import { unknownMetIn } from './unknown-met';
import type { ListPosition } from './list-position';
import { MARKED_HOW, markedAs } from './marked-filter';
import { matchesText, spellingRank, useSearchFolds, type RowSearch } from './search-folds';
import { useAllGroups } from './use-all-groups';
import { matchesDetails, useSearchDetails } from './use-search-details';
import { useClosing } from './use-closing';
import type { Scan } from './use-book-scan';
import type { ListChoices } from './use-list-choices';
import { groupLevel, useShownRows } from './use-shown-rows';

interface ListSource {
  open: boolean;
  book: Book | null;
  lang: string;
  config: LevelConfig;
  /** What the read of the open book found, null while it is read. */
  index: Scan['index'];
  lemmas: ReadonlyMap<string, string | null>;
  /** The levels and the diary as the list shows them (they stand still while the panel is closed). */
  listVersion: number;
  sittingsShown: unknown;
  /** Words given a new level while the panel is open: they stay listed. */
  pinned: ReadonlySet<string>;
  /** A word's page covers the list, or is drawn before it: the rows are not worked out, and none are shown. */
  pageOnly: boolean;
}

/**
 * The words of the list shown, as one text, so that the rows are worked out again only when it changes. With no book open
 * they are listed beside the saved words: an Unknown word stands on the list the reader put it on, as with a book open.
 */
const wordsAsText = (list: WordList | null): string => (list?.items ?? []).filter((item) => phraseIdOf(item) === null).join('\n');

/** The saved words, and each of `more` that is not among them, at the level it has. */
function withWords(lang: string, saved: readonly WordLevel[], more: readonly string[]): WordLevel[] {
  const listed = new Set(saved.map((w) => w.word));
  const added = [...new Set(more)].filter((word) => !listed.has(word));
  return [...saved, ...added.map((word) => ({ word, level: vocabulary.level(lang, word) }))];
}

export type ListedRows = ReturnType<typeof useListedRows>;

export function useListedRows({ open, book, lang, config, index, lemmas, listVersion, sittingsShown, pinned, pageOnly }: ListSource, choices: ListChoices, { goingTo, seeking }: ListPosition) {
  const { search, filter, order, jumping, markedFilter, setMarkedFilter, notesOnly, shownList, bookMode } = choices;
  const bookWords = index?.words ?? null;
  const onShownList = shownList ? new Set(shownList.items) : null;
  const listedWords = wordsAsText(shownList);
  // Notes on words: listed with the saved words (a word needs no level to have one), and found by the search.
  const noteVer = notesVersion.value;
  useEffect(() => {
    if (open) void loadNotes(lang);
  }, [open, lang]);
  const noteQuery = search.trim().toLowerCase();
  // The notes that hold the text typed, found once per search; a row is looked up only when some note does.
  const notesFound = useMemo(() => (noteQuery ? notes.list(lang).filter((row) => row.text.toLowerCase().includes(noteQuery)).length : 0), [noteQuery, lang, noteVer]);
  const noteMatches = (word: string) => notesFound > 0 && (notes.get(lang, word)?.toLowerCase().includes(noteQuery) ?? false);

  // Ignored words are not vocabulary: the book scan leaves them out, and saved words that are ignored are not listed.
  const names = correctionsOf(lang).names;
  const ignoredVersion = notForMeVersion.value;
  // A book's rows are its own words: a word pinned, named or noted adds none to them, so those are left out of what
  // lists them again (the notes coming in on opening grouped the whole book's list again for nothing).
  const words = useMemo<WordLevel[]>(() => {
    if (!bookMode) {
      // A pinned word set back to unknown is no longer saved, but stays listed.
      const saved = vocabulary.saved(lang);
      const all = withWords(lang, saved, [...pinned, ...notes.list(lang).map((row) => row.word), ...listedWords.split('\n').filter(Boolean)]);
      const ignored = ignoredIn(lang);
      return all.filter((w) => !ignored(w.word));
    }
    return bookWords ? Array.from(bookWords.keys(), (word) => ({ word, level: vocabulary.level(lang, word) })) : [];
  }, [bookMode, bookWords, lang, listVersion, bookMode ? null : pinned, bookMode ? null : names, bookMode ? null : ignoredVersion, bookMode ? null : noteVer, bookMode ? null : listedWords]);
  // The reader's words in the language, counted once for the search field and the level totals (rule 8).
  const wordCount = useMemo(() => savedWordCount(lang, config), [lang, listVersion, names, ignoredVersion, config]);

  const query = normalizeWord(search, lang);
  // Found by the search fold (src/text/word-key.ts): "embucado" finds "embuçado" (R17, Sofia), "lodz" finds "łódź",
  // Arabic typed without vowel marks finds the word.
  const foldedQuery = searchFold(search, lang);
  // Every row, grouped before the search so that a row keeps all its forms whatever is typed.
  const { allGroups, byName } = useAllGroups(words, lemmas, lang, bookMode);
  const levelOfGroup = (group: WordGroup) => displayLevel(config, groupLevel(lang, group));
  const isPinned = (group: WordGroup) => pinned.has(group.key) || group.words.some((w) => pinned.has(w.word));
  const { foldOf, foldsOfRow } = useSearchFolds(open, lang, allGroups);
  // A word typed in full is found by any of its forms (R22 hana-1: "skolen" found nothing once it was joined under
  // skole): the row of the word whose level it shows.
  const queryKey = query !== '' ? vocabulary.levelWord(lang, query) : null;
  // Found by the definition beside the word and by its reading too, among the reader's own words.
  const typed = jumping ? '' : search.trim();
  const { details, reading: stillSearching } = useSearchDetails(lang, allGroups, open && typed !== '');
  const detailsMatch = (group: WordGroup) => typed !== '' && matchesDetails(details.get(group.key), typed);
  const rowSearch: RowSearch = { query, foldedQuery, queryKey, noteQuery, jumping, foldsOfRow, noteMatches, detailsMatch };
  // With a book open, a search also finds the reader's words met in the sentences that hold the text typed (VT5).
  const sentenceWords = useMemo(() => (index && search.trim() && !jumping ? wordsInSentencesWith(index, search) : null), [index, search, lang, jumping]);
  // Each row's date and whether it was never marked, as first shown (VT3, R19 Q2).
  const shown = useShownRows(open, book, lang, seeking);
  const { diaryDates } = shown;
  // The words the app marked, by how (KW12): the row of choices is there only when it marked any.
  const markedVersion = markedByVersion.value;
  const marked = useMemo(() => wordsMarkedByHow(vocabulary, lang), [lang, listVersion, markedVersion]);
  const anyMarked = MARKED_HOW.some((how) => marked[how].size > 0);
  const unknownWords = useMemo(() => (book ? unknownMetIn(lang, bookIdOf(book)) : new Set<string>()), [book, lang, listVersion, sittingsShown]);
  useEffect(() => {
    if (!anyMarked && markedFilter !== null) setMarkedFilter(null);
  }, [anyMarked, markedFilter]);
  // Most frequent: from the chapter shown (reader.position() read the scroll, laying the book out at each render).
  const placeSection = book ? reader.sectionIndex.value : 0;
  const fromHere = useMemo(() => (index && order === 'frequent' ? index.countsFrom(placeSection) : null), [index, order, placeSection]);
  const countFrom = (group: WordGroup) => group.words.reduce((sum, w) => sum + (fromHere?.get(w.word) ?? 0), 0);
  // On its way out the panel keeps its rows; the next opening's are worked out once it has gone.
  const closing = useClosing(open);
  const kept = useRef<ListView | null>(null);
  const view = useMemo(
    () =>
      closing && kept.current ? kept.current : pageOnly ? { ...listView({ rows: [], levelOf: levelOfGroup, matchesText: () => true, spellingRank: () => 0, sentenceWords: null, filter, order, dateOf: shown.dateOf, countFrom, pinned: isPinned, hideUnmarked: false, neverMarked: shown.neverMarked, compareNames: byName }) } :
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
    [closing, pageOnly, allGroups, config, listVersion, query, noteQuery, noteVer, details, sentenceWords, filter, order, diaryDates, fromHere, pinned, lang, goingTo, markedFilter, marked, notesOnly, jumping, shownList],
  );
  kept.current = view;
  const groups = view.rows;
  return { closing, pageOnly, stillSearching, view, groups, words, allGroups, names, wordCount, marked, anyMarked, unknownWords, shown, query, noteQuery, foldedQuery, foldOf, foldsOfRow, levelOfGroup, countFrom };
}
