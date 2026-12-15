/**
 * What the Vocabulary tab's list shows (stories VT2, VT3, VT5), worked out from the rows in scope: the rows a search
 * finds, by their words or by the sentences they are met in; the count of each level among them; the rows of the
 * level picked; and their order: Recent (by day), Most frequent (from the reader's place on, Known left out) or A to Z.
 */
import { KNOWN, type Level } from '../types';
import type { WordGroup } from './groups';
import { byDay, type DayPart } from './recent';
import type { NameOrder } from './name-order';

export type ListOrder = 'recent' | 'frequent' | 'az';

export interface ListInput {
  rows: readonly WordGroup[];
  /** A row's level, as the list shows it (the level row's levels). */
  levelOf(row: WordGroup): Level;
  /** Whether a row is found by the text typed (its words or forms, or its note); every row when nothing is typed. */
  matchesText(row: WordGroup): boolean;
  /**
   * How closely a row's own spelling matches the text typed: 0 the same word, 1 starts with it, 2 holds it; undefined
   * when it does not (a row found by its note or a sentence) or nothing is typed. The rows found by their spelling
   * come first, closest first (R21: a search for a word listed other words met in its sentences above the word itself).
   */
  spellingRank?(row: WordGroup): number | undefined;
  /** The words of the book's sentences that hold the text typed (story VT5); null when nothing is typed or no book is open. */
  sentenceWords: ReadonlySet<string> | null;
  /** The level picked in the level row, or all. */
  filter: Level | 'all';
  order: ListOrder;
  /** When a row's level was last set; undefined when not known. */
  dateOf(row: WordGroup): number | undefined;
  /** How often a row's words come up from the reader's place on (Most frequent). */
  countFrom(row: WordGroup): number;
  /** Rows kept listed whatever their level now (changed while the list is open). */
  pinned?(row: WordGroup): boolean;
  /**
   * Leave the rows never marked (Unknown, with no date) out of the list when no level is picked (R19 Q2): a book's
   * unmarked words are listed behind the Unknown filter, under "Not marked yet". Most frequent keeps them, since it
   * lists the words still to learn.
   */
  hideUnmarked?: boolean;
  /**
   * Whether a row was never marked, as the list first showed it: a row marked while listed keeps its place under
   * "Not marked yet" until the list is rebuilt (design rule 2). By default: Unknown, with no date.
   */
  neverMarked?(row: WordGroup): boolean;
  /** How two rows' words compare A to Z: the language's order (nameOrder), the collator's own by default. */
  compareNames?: NameOrder;
}

export interface ListView {
  /** The rows listed, in order: the ones found by their spelling (lead) first. */
  rows: WordGroup[];
  /** The rows found by their own spelling, closest first, then A to Z; listed before the others in any order. */
  lead: WordGroup[];
  /** With Recent, the rows after the lead, by day; null otherwise. */
  days: DayPart<WordGroup>[] | null;
  /** The rows each level would list (the search applied, the level picked not). */
  counts: Map<Level, number>;
  /** How many rows are listed only because a sentence they are met in holds the text typed. */
  bySentence: number;
  /** How many rows hideUnmarked left out. */
  unmarked: number;
}

export function listView(given: ListInput): ListView {
  // A row's level is asked for several times below, and each time costs a look through its forms: worked out once.
  const input = { ...given, levelOf: once(given.levelOf) };
  const { levelOf, sentenceWords } = input;
  // The row's words are looked for first: its level costs more to read, and most rows are in no sentence found.
  const inSentence = (row: WordGroup) => sentenceWords !== null && [row.key, ...row.words.map((w) => w.word)].some((w) => sentenceWords.has(w)) && levelOf(row) !== 0;
  let bySentence = 0;
  let found = input.rows.filter((row) => {
    if (input.matchesText(row)) return true;
    if (!inSentence(row)) return false;
    bySentence++;
    return true;
  });
  // Most frequent lists the words still to learn: Known words are left out of it and of its counts.
  if (input.order === 'frequent') found = found.filter((row) => levelOf(row) !== KNOWN);
  const counts = new Map<Level, number>();
  for (const row of found) counts.set(levelOf(row), (counts.get(levelOf(row)) ?? 0) + 1);
  const isPinned = (row: WordGroup) => input.pinned?.(row) ?? false;
  let shown = input.filter === 'all' ? found : found.filter((row) => levelOf(row) === input.filter || isPinned(row));
  if (shown.length !== found.length && input.filter !== 'all') counts.set(input.filter, shown.length);
  let unmarked = 0;
  if (input.hideUnmarked && input.filter === 'all' && input.order !== 'frequent') {
    const before = shown.length;
    shown = shown.filter((row) => !isUnmarked(row, input) || isPinned(row));
    unmarked = before - shown.length;
  }
  const compareNames = input.compareNames ?? new Intl.Collator().compare;
  const byName = (a: WordGroup, b: WordGroup) => compareNames(a.key, b.key);
  const ranks = new Map<WordGroup, number>();
  for (const row of shown) {
    const rank = input.spellingRank?.(row);
    if (rank !== undefined) ranks.set(row, rank);
  }
  const lead = shown.filter((row) => ranks.has(row)).sort((a, b) => ranks.get(a)! - ranks.get(b)! || byName(a, b));
  const rest = ranks.size === 0 ? shown : shown.filter((row) => !ranks.has(row));
  if (input.order === 'recent') {
    const days = byDay(rest, input.dateOf).flatMap((part) => (part.day === null ? undatedParts(part, input, byName) : [part]));
    return { rows: [...lead, ...days.flatMap((part) => part.items)], lead, days, counts, bySentence, unmarked };
  }
  const rows = [...rest].sort(input.order === 'frequent' ? (a, b) => input.countFrom(b) - input.countFrom(a) || byName(a, b) : byName);
  return { rows: [...lead, ...rows], lead, days: null, counts, bySentence, unmarked };
}

/** A row never marked: Unknown, with no date its level was set. */
function isUnmarked(row: WordGroup, input: ListInput): boolean {
  return input.neverMarked ? input.neverMarked(row) : input.levelOf(row) === 0 && input.dateOf(row) === undefined;
}

/** The rows with no date, A to Z: the saved ones under Earlier, then the ones never marked under "Not marked yet". */
function undatedParts(part: DayPart<WordGroup>, input: ListInput, byName: (a: WordGroup, b: WordGroup) => number): DayPart<WordGroup>[] {
  const earlier = part.items.filter((row) => !isUnmarked(row, input)).sort(byName);
  const never = part.items.filter((row) => isUnmarked(row, input)).sort(byName);
  return [
    ...(earlier.length > 0 ? [{ ...part, items: earlier }] : []),
    ...(never.length > 0 ? [{ ...part, items: never, unmarked: true }] : []),
  ];
}

/** `levelOf`, worked out at most once for each row. */
function once(levelOf: (row: WordGroup) => Level): (row: WordGroup) => Level {
  const known = new Map<WordGroup, Level>();
  return (row) => {
    let level = known.get(row);
    if (level === undefined) {
      level = levelOf(row);
      known.set(row, level);
    }
    return level;
  };
}
