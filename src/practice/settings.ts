/**
 * Practice's choices, kept in localStorage like the other settings: whether
 * saved phrases come up (Settings → How you study), where each level's words
 * start (Settings → Marks, story P8), and how many words the last session
 * took, which the next one offers first (story P2).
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

/** How many words a session takes (story P2): the reader picks one at the start of each session. */
export const SESSION_SIZES = [6, 12, 20] as const;
export type SessionSize = (typeof SESSION_SIZES)[number];
/** A warm-up from the menu takes the Learning words of the pages ahead, at most this many (guidelines round GP1). */
export const WARM_UP_MOST: number = Math.max(...SESSION_SIZES);
const SESSION_SIZE_KEY = 'hilight-practice-size';
const storedSize = Number(readStored(SESSION_SIZE_KEY));
export const sessionSize = signal<SessionSize>(SESSION_SIZES.includes(storedSize as SessionSize) ? (storedSize as SessionSize) : 6);
effect(() => void writeStored(SESSION_SIZE_KEY, String(sessionSize.value)));

/** A cell of the How many row: the size it sets, how many words it gives, and whether it can be picked. */
export interface SizeCell {
  size: SessionSize;
  /** How many words a session of this size takes now: the size, or all there are when fewer are waiting. */
  count: number;
  /** The first cell that takes every word waiting, with fewer waiting than it asks for: "All 5". */
  all: boolean;
  /** A larger cell than the one that already takes every word: it would give no more (dimmed). */
  dimmed: boolean;
}

/**
 * The How many row when `available` words are waiting (guidelines round GP2): the cells up to the first that takes
 * them all are as they are, that one says "All 5", and the larger ones are dimmed, so that the chosen cell always
 * agrees with the start button. `chosen` is the cell shown chosen for the stored size: the "All" cell when the stored
 * size is larger than it.
 */
export function sizeCells(available: number, size: SessionSize): { cells: SizeCell[]; chosen: SessionSize } {
  const allAt = SESSION_SIZES.find((n) => n >= available) ?? null;
  const cells = SESSION_SIZES.map((n) => ({
    size: n,
    count: Math.min(n, available),
    all: n === allAt && available < n,
    dimmed: allAt !== null && n > allAt,
  }));
  return { cells, chosen: allAt !== null && size > allAt ? allAt : size };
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

