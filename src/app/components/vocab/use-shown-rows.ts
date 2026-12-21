/**
 * What Vocabulary's rows showed when first listed: each row's date (VT3) and whether it was never marked (R19 Q2). Each is
 * read once while the list is shown, so that a word given a level does not jump to Today, or out of "Not marked yet",
 * under the finger (design rule 2); the list takes the new order when it is rebuilt (opened again, another filter or order).
 */
import { useMemo, useRef } from 'preact/hooks';
import type { RefObject } from 'preact';
import type { Book, Level } from '../../../types';
import type { WordGroup } from '../../../vocab/groups';
import { levelOrder, vocabulary } from '../../../vocab/vocabulary';
import { lastChangeDates } from '../../../diary/sittings';
import { sittings } from '../../diary';

export interface ShownRows {
  /** When the row's level was last set, as first shown: the vocabulary's own date, else the reading diary's. */
  dateOf(group: WordGroup): number | undefined;
  /** Whether the row was never marked, as first shown. */
  neverMarked(group: WordGroup): boolean;
  /** Read every row afresh: the list is rebuilt. */
  forget(): void;
  /** The reading diary's dates, for the list's memo to follow. */
  diaryDates: ReadonlyMap<string, number>;
}

/** `seeking`: a word pointed at in the book, read afresh, as the click that points at it may have marked it. */
export function useShownRows(open: boolean, book: Book | null, lang: string, seeking: RefObject<string | null>): ShownRows {
  const diaryDates = useMemo(() => (open ? lastChangeDates(sittings.value, lang) : new Map<string, number>()), [open, lang, open && sittings.value]);
  const datesShown = useRef(new Map<string, number | undefined>());
  const unmarkedShown = useRef(new Map<string, boolean>());
  const forget = () => {
    datesShown.current = new Map();
    unmarkedShown.current = new Map();
  };
  const shownFor = useRef<unknown[]>([]);
  if (shownFor.current[0] !== open || shownFor.current[1] !== book || shownFor.current[2] !== lang) {
    shownFor.current = [open, book, lang];
    forget();
  }
  const dateNow = (group: WordGroup) => {
    let newest: number | undefined;
    for (const word of [...(keyIsItsOwn(lang, group) ? [group.key] : []), ...group.words.map((w) => w.word)]) {
      const key = vocabulary.levelWord(lang, word);
      const at = vocabulary.changedAt(lang, key) ?? diaryDates.get(key) ?? diaryDates.get(word);
      if (at !== undefined && (newest === undefined || at > newest)) newest = at;
    }
    return newest;
  };
  const dateOf = (group: WordGroup) => {
    if (datesShown.current.has(group.key)) return datesShown.current.get(group.key);
    const at = dateNow(group);
    datesShown.current.set(group.key, at);
    return at;
  };
  const neverMarked = (group: WordGroup) => {
    const seen = unmarkedShown.current.get(group.key);
    const sought = seeking.current !== null && (group.key === seeking.current || group.words.some((w) => w.word === seeking.current));
    if (seen !== undefined && !sought) return seen;
    if (sought) datesShown.current.delete(group.key);
    const now = groupLevel(lang, group) === 0 && dateOf(group) === undefined;
    unmarkedShown.current.set(group.key, now);
    return now;
  };
  return { dateOf, neverMarked, forget, diaryDates };
}

/**
 * A row's level: its dictionary form's, else the level furthest along among its forms, as every count of the
 * reader's words takes it (src/vocab/word-count.ts), so that the level totals add up to the words listed (R22 hana-2).
 */
export function groupLevel(language: string, group: WordGroup): Level {
  const own = keyIsItsOwn(language, group) ? vocabulary.level(language, group.key) : 0;
  if (own !== 0 || group.words.some((w) => w.word === group.key)) return own;
  let best: Level = 0;
  for (const { level } of group.words) if (level !== 0 && (best === 0 || levelOrder(level) > levelOrder(best))) best = level;
  return best;
}

/**
 * Whether a row's dictionary form, spelled alone, is that word: German "meinen" (to mean) is also a printed form of
 * "mein" (my), so the verb's row took the level and date of a saved "mein" and showed as a second word marked today
 * (walk of 21 Dec 2026). A row is its own word's only when its spelling's level is kept under it, or it lists itself.
 */
function keyIsItsOwn(language: string, group: WordGroup): boolean {
  return vocabulary.levelWord(language, group.key) === group.key || group.words.some((w) => w.word === group.key);
}
