import type { Book } from '../../../types';
import { notes } from '../../../notes/notes';
import type { MenuAction } from '../ActionMenu';
import { backUpIcon } from '../back-up-icon';
import { openSettingsAt } from '../../what-is-open';
import { ignoredCount } from './IgnoredRow';
import { sortUnknown } from './unknown-met';
import { MARKED_FILTERS, MARKED_ICON, MARKED_MENU } from './marked-filter';
import type { ListChoices } from './use-list-choices';
import type { ListedRows } from './use-listed-rows';

interface ListMenu {
  book: Book | null;
  lang: string;
  refilter(change: () => void): void;
  startChoosing(): void;
  showIgnored(): void;
}

/** What ⋯ beside the search offers for the list as it is shown. */
export function listMenu({ book, lang, refilter, startChoosing, showIgnored }: ListMenu, { showingPhrases, notesOnly, setNotesOnly, markedFilter, setMarkedFilter, shownList, setListEdit }: ListChoices, { marked, anyMarked, unknownWords, names }: ListedRows): MenuAction[] {
  return [
    // Choose several (VT8): tick several words, then give them one level or ignore them, with one Undo.
    ...(showingPhrases ? [] : [{ label: 'Select', icon: 'check' as const, run: startChoosing }]),
    // Words with notes (R16 V3): offered once any word has one.
    ...(showingPhrases || notesOnly || notes.list(lang).length === 0 ? [] : [{ label: 'Words with notes', icon: 'note' as const, run: () => refilter(() => setNotesOnly(true)) }]),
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
      : [{ label: 'Ignored words', icon: 'ignore' as const, run: showIgnored }]),
    // The list shown (TP1): renamed or deleted here, where its words are in view.
    ...(showingPhrases || !shownList
      ? []
      : [
          { label: 'Rename this list', icon: 'tab-fix' as const, run: () => setListEdit('rename') },
          { label: 'Delete this list', icon: 'trash' as const, run: () => setListEdit('delete') },
        ]),
    // Looked for here first by 4 of 6 readers who wanted a level of their own or another colour (25 Dec 2026).
    { label: 'Change levels and colours', icon: 'settings', run: () => openSettingsAt({ page: 'levels' }) },
    { label: 'Back up now', icon: backUpIcon(), run: () => void import('../../backup').then((m) => m.saveCopy()) },
  ];
}
