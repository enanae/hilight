/**
 * Practice's choices, kept in localStorage like the other settings: whether
 * saved phrases come up (Settings → How you study), where each level's words
 * start (Settings → Marks, story P8), and how many words the last session
 * took, which the next one offers first (story P2).
 */
import { effect, signal } from '@preact/signals';
import { readStored, writeStored } from '../storage';
import { isStartStep, type StartStep } from './steps';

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
const SESSION_SIZE_KEY = 'hilight-practice-size';
const storedSize = Number(readStored(SESSION_SIZE_KEY));
export const sessionSize = signal<SessionSize>(SESSION_SIZES.includes(storedSize as SessionSize) ? (storedSize as SessionSize) : 6);
effect(() => void writeStored(SESSION_SIZE_KEY, String(sessionSize.value)));

/** The starting step the reader chose for a level, by level id; a level not listed takes the spread (steps.ts). */
export const START_STEPS_KEY = 'hilight-practice-start-steps';

/** Stored starting steps, cleaned: level ids 1, 3, 4, 5 with a step or 'off'. */
export function cleanStartSteps(value: unknown): Record<string, StartStep> {
  const result: Record<string, StartStep> = {};
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return result;
  for (const [id, step] of Object.entries(value)) if (['1', '3', '4', '5'].includes(id) && isStartStep(step)) result[id] = step;
  return result;
}

function readStartSteps(): Record<string, StartStep> {
  try {
    return cleanStartSteps(JSON.parse(readStored(START_STEPS_KEY) ?? '{}'));
  } catch {
    return {};
  }
}

export const chosenStartSteps = signal<Readonly<Record<string, StartStep>>>(readStartSteps());
effect(() => void writeStored(START_STEPS_KEY, JSON.stringify(chosenStartSteps.value)));

/** The languages whose first end screen has explained the three steps (fix story FS10): once in each. */
const STEPS_EXPLAINED_KEY = 'hilight-practice-steps-explained';

function readExplained(): readonly string[] {
  try {
    const value: unknown = JSON.parse(readStored(STEPS_EXPLAINED_KEY) ?? '[]');
    return Array.isArray(value) ? value.filter((lang): lang is string => typeof lang === 'string') : [];
  } catch {
    return [];
  }
}

export const stepsExplained = signal<readonly string[]>(readExplained());
effect(() => void writeStored(STEPS_EXPLAINED_KEY, JSON.stringify(stepsExplained.value)));
