/** Marking the words of a chapter Known. */
import { KNOWN, UNKNOWN } from '../types';
import { titleOf } from './book-titles';
import { undoSet, vocabulary } from '../vocab/vocabulary';
import { dropWords, forgetChange, recordChange, rowLevels } from '../vocab/changes';
import { changedRows } from './changed-rows';
import { noteBulkMark } from './diary';
import { formatCount } from './format';
import { levelLabel } from './level-source';
import {
  language,
  levels,
  dismissToast,
  showNotice,
  showUndo,
  showWordsChanged,
  toasts,
  type MessagePlace,
} from './state';
import { reader } from './book-reader';

/** How long Mark known may take before a message says it is working. */
const WORKING_NOTICE_MS = 60;

/** Shown while Mark known works on a long chapter. */
export const MARKING_KNOWN_NOTICE = 'Marking words Known…';

/** What a Mark known marked: its words, and how many they are as the reader counts them (a word's forms are one word). */
export interface MarkedKnown {
  count: number;
  words: readonly string[];
}

/** The Mark known in progress; a second press meanwhile does nothing. */
let markingKnown: Promise<MarkedKnown> | null = null;

/**
 * Only unknown words become known; words at the reader's own levels stay, so "tap what I do not know, then mark the rest"
 * works. The part on screen; with atEnd, the last part of the section (from the chapter's end, under its last line);
 * with a number, that part (from a tale's end, in a file of several).
 */
/** Marks the rest of the section known; resolves with the words it marked. */
export function markChapterKnown(atEnd: boolean | number = false, at?: { place: MessagePlace; key: string }): Promise<MarkedKnown> {
  if (markingKnown) return markingKnown;
  const run = markKnownNow(atEnd, at);
  markingKnown = run;
  const done = () => {
    if (markingKnown === run) markingKnown = null;
  };
  run.then(done, done);
  return run;
}

async function markKnownNow(atEnd: boolean | number, at?: { place: MessagePlace; key: string }): Promise<MarkedKnown> {
  const lang = language.value;
  // A long chapter takes a while (its words may still be being marked): a message says so, unless the work is over first.
  const working = setTimeout(() => showNotice(MARKING_KNOWN_NOTICE), WORKING_NOTICE_MS);
  let result: Awaited<ReturnType<typeof reader.markSectionKnown>>;
  try {
    result = await reader.markSectionKnown(atEnd);
  } finally {
    clearTimeout(working);
    for (const toast of toasts.value) if (toast.message === MARKING_KNOWN_NOTICE) dismissToast(toast);
  }
  const { previous } = result;
  if (previous.length === 0) return { count: 0, words: [] };
  // The words as the card counted them ("Mark 27 words"), each once under its dictionary form, not every row that
  // changed (a word's other forms too): the count the K key's message, its list and Recent changes say (changedRows).
  const rows = changedRows(lang, previous, KNOWN);
  const count = rows.length;
  const words = count === 1 ? '1 word' : `${formatCount(count)} words`;
  // The note lets the words be looked over later in Sort (story SP1); Undo takes it back with the marks.
  const marked = previous.map((p) => p.word);
  noteBulkMark(lang, marked, KNOWN);
  const undo = undoSet(vocabulary, lang, previous);
  // Kept in Changes too, where it can be undone for 30 days (story KW4).
  const book = reader.book.value;
  const recorded = recordChange(lang, { kind: 'rest-of-chapter', ...(book && { book: titleOf(book) }) }, previous, rowLevels(vocabulary.saved(lang)));
  // In the card that asked (MA4); from the keyboard's K, with no card, as a toast, drawn as Unknown → Known (GR6). The
  // words left at the reader's own levels are not counted: the page shows them in their mark.
  // Some words, or all of them (`only` absent).
  const takeBack = async (only?: readonly string[]) => {
    const back = await undo(only);
    noteBulkMark(lang, only ? [...only] : marked, KNOWN, true);
    const id = await recorded;
    if (id && !only) await forgetChange(id);
    else if (only) await dropWords(id, [...only]);
    return back;
  };
  if (at) {
    showUndo(`Marked ${words} ${levels.value.at(-1)!.name}.`, takeBack, at, { from: UNKNOWN, to: KNOWN });
    return { count, words: marked };
  }
  // From the keyboard's K, on the page: the first word and a count, and the list of them a press away (R21 design A).
  showWordsChanged({ language: lang, words: rows, undo: takeBack }, levelLabel);
  return { count, words: marked };
}
