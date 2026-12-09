/**
 * Practice's choices, kept in localStorage like the other settings: whether
 * saved phrases come up (Settings → How you study), where each level's words
 * start (Settings → Marks, story P8), and how many words the last session
 * took, which the next one offers first (story P2, R21 D: 5, 12, 20 or all).
 */
import { effect, signal } from '@preact/signals';
import { readStored, writeStored } from '../storage';
import { readStartStep, writeStartStep, type StartStep } from './steps';

/** Saved phrases in practice: mixed in with the words, or not at all. */
export const PHRASE_ORDERS = ['mixed', 'off'] as const;
export type PhraseOrder = (typeof PHRASE_ORDERS)[number];
export const PRACTICE_PHRASES_KEY = 'hilight-practice-phrases';

/** A stored order, as this version reads it: "after" (phrases after the words) is gone and reads as mixed in. */
export function readPhraseOrder(value: unknown): PhraseOrder | undefined {
  if (value === 'after') return 'mixed';
  return PHRASE_ORDERS.includes(value as PhraseOrder) ? (value as PhraseOrder) : undefined;
}

export const practicePhrases = signal<PhraseOrder>(readPhraseOrder(readStored(PRACTICE_PHRASES_KEY)) ?? 'mixed');
effect(() => void writeStored(PRACTICE_PHRASES_KEY, practicePhrases.value));

/** Sort's sizes (story P2's row, kept by Sort): 6, 12 or 20 words. */
export const SESSION_SIZES = [6, 12, 20] as const;
export type SessionSize = (typeof SESSION_SIZES)[number];

/**
 * How many words a practice session takes (R21 D): 5, 12 or 20, or every word the chosen source has ("All due"). The
 * same row is offered for every source, the warm-up included, so a short break can take 5 anywhere.
 */
export const PRACTICE_SIZES = [5, 12, 20] as const;
export type PracticeSize = (typeof PRACTICE_SIZES)[number] | 'all';
const SESSION_SIZE_KEY = 'hilight-practice-size';

/** A stored size, as this version reads it: 6 (the smallest before R21) reads as 5, "all" as every word. */
export function readPracticeSize(value: unknown): PracticeSize {
  if (value === 'all') return 'all';
  const n = Number(value);
  if (n === 6) return 5;
  return PRACTICE_SIZES.includes(n as (typeof PRACTICE_SIZES)[number]) ? (n as PracticeSize) : 5;
}

export const sessionSize = signal<PracticeSize>(readPracticeSize(readStored(SESSION_SIZE_KEY)));
effect(() => void writeStored(SESSION_SIZE_KEY, String(sessionSize.value)));

/**
 * How many of `available` items a session of `size` takes: "All due" takes the `due` ones (the first of them; every
 * item when not given), a number that many, never more than there are.
 */
export function sizeCount(size: PracticeSize | number, available: number, due = available): number {
  return size === 'all' ? Math.min(due, available) : Math.min(size, available);
}

/** A cell of the How many row: the size it sets, and whether it can be picked. */
export interface SizeCell {
  size: PracticeSize;
  /** A number as large as the words waiting, or larger: it would give what "All due" or a smaller number gives (greyed out). */
  dimmed: boolean;
}

/**
 * The How many row when `available` items are waiting, `due` of them due (the rest never practised, R22 lucia-1): 5,
 * 12, 20 and "All due". Numbers that would take every item are greyed out when "All due" takes every item too, so
 * that the chosen cell always agrees with the start button (guidelines round GP2); when some items are not due, the
 * smallest such number stays, as the one way to take them all. "All due" is greyed out when nothing is due. `chosen`
 * is the cell shown chosen for the stored size, and `count` how many items it takes; what is stored stays.
 */
export function sizeCells(available: number, size: PracticeSize, due = available): { cells: SizeCell[]; chosen: PracticeSize; count: number } {
  const dueNow = Math.min(due, available);
  let covering = dueNow < available;
  const cells: SizeCell[] = PRACTICE_SIZES.map((n) => {
    if (n < available) return { size: n, dimmed: false };
    if (covering) {
      covering = false;
      return { size: n, dimmed: false };
    }
    return { size: n, dimmed: true };
  });
  cells.push({ size: 'all', dimmed: dueNow === 0 });
  const enabled = (s: PracticeSize) => cells.some((cell) => cell.size === s && !cell.dimmed);
  const lastNumber = [...cells].reverse().find((cell) => cell.size !== 'all' && !cell.dimmed)?.size ?? 'all';
  // A number greyed out takes every item: the cell that does that too, the number left open or else All due.
  const takesAll = typeof lastNumber === 'number' && lastNumber >= available ? lastNumber : 'all';
  const chosen: PracticeSize = enabled(size) ? size : size !== 'all' ? (enabled(takesAll) ? takesAll : lastNumber) : lastNumber;
  return { cells, chosen, count: sizeCount(chosen, available, dueNow) };
}

/** The starting step the reader chose for a level, by level id; a level not listed takes the spread (steps.ts). */
export const START_STEPS_KEY = 'hilight-practice-start-steps';

/** Stored starting steps, cleaned and read as steps: level ids 1, 3, 4, 5 with a step or 'off'. */
export function cleanStartSteps(value: unknown): Record<string, StartStep> {
  const result: Record<string, StartStep> = {};
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return result;
  for (const [id, code] of Object.entries(value)) {
    const step = readStartStep(code);
    if (['1', '3', '4', '5'].includes(id) && step !== undefined) result[id] = step;
  }
  return result;
}

/** Starting steps as stored: each step under its code (steps.ts, storedStep). */
export function storedStartSteps(steps: Readonly<Record<string, StartStep>>): Record<string, number | 'off'> {
  return Object.fromEntries(Object.entries(steps).map(([id, step]) => [id, writeStartStep(step)]));
}

function readStartSteps(): Record<string, StartStep> {
  try {
    return cleanStartSteps(JSON.parse(readStored(START_STEPS_KEY) ?? '{}'));
  } catch {
    return {};
  }
}

export const chosenStartSteps = signal<Readonly<Record<string, StartStep>>>(readStartSteps());
effect(() => void writeStored(START_STEPS_KEY, JSON.stringify(storedStartSteps(chosenStartSteps.value))));

