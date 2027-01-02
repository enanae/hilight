import type { Level } from '../../../types';
import { UNKNOWN } from '../../../types';
import { formatCount } from '../../format';
import { languageName } from '../../state';
import type { ListChoices } from './use-list-choices';

interface Counted {
  lang: string;
  bookMode: boolean;
  /** The rows the list holds at each level. */
  levelCounts: ReadonlyMap<Level, number>;
  /** The reader's saved words in the language (savedWordCount). */
  savedWords: number;
  levelNameOf(level: Level): string;
}

/** Whether something typed or picked in ⋯ leaves only some of the words in the list. */
export const searchedOrFiltered = ({ search, markedFilter, notesOnly, shownList }: ListChoices): boolean => search.trim() !== '' || markedFilter !== null || notesOnly || shownList !== null;

/** What the empty search field says: what it searches, and how many of them there are. */
export function searchHint(choices: ListChoices, { lang, bookMode, levelCounts, savedWords, levelNameOf }: Counted): string {
  const { showingPhrases, showingIgnored, filter, markedFilter, notesOnly, shownList } = choices;
  if (showingIgnored) return 'Search words';
  // The count lives in the search field, not in the level row (one thing per cell, SP2): "Search 1,335 words". With one
  // level shown the field names the level instead, so it never disagrees with the list (GV2): "Search Learning words".
  // With a book open the search looks through every word of the book, the ones never marked too, and the field says
  // so, with no count: "Search 7,745 words" beside about 3,900 saved read as a count of the reader's words, and the
  // book's count does not fit a phone's field beside its name (R21).
  // Words at no level (a note kept on a word set back to Unknown) are listed but are not the reader's saved words.
  // With nothing typed and no filter on, the reader's own list says the one count of their words (savedWordCount, rule 8),
  // the number Forget, Practice and a backup say; a search or a filter says the rows it finds.
  const narrowed = searchedOrFiltered(choices);
  const listed =
    !showingPhrases && !bookMode && !narrowed
      ? savedWords
      : [...levelCounts].reduce((sum, [level, n]) => sum + (showingPhrases || level !== UNKNOWN ? n : 0), 0);
  const noun = showingPhrases ? (listed === 1 ? 'phrase' : 'phrases') : listed === 1 ? 'word' : 'words';
  const wholeBook = bookMode && !showingPhrases && markedFilter === null && !notesOnly && shownList === null;
  // The language is named with the count, as Practice names it ("240 Norwegian words are due"): a reader of several
  // languages sees which list this is (R23 nina-2). The book's own words are that book's.
  const tongue = languageName(lang);
  if (filter !== 'all') {
    // With a book open the list holds that book's words at the level, not the language's (B-010). The level is
    // pressed in the row just above, so the hint leaves it out and fits a 320 px search field (design check F-14).
    return bookMode && !showingPhrases ? 'Search words in this book' : `Search ${levelNameOf(filter)} ${showingPhrases ? 'phrases' : 'words'}`;
  }
  if (wholeBook) return 'Search words in this book';
  return listed > 0 ? `Search ${formatCount(listed)} ${tongue} ${noun}` : `Search your ${noun}`;
}
