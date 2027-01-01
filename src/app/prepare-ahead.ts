/**
 * The one place that decides when the app loads or works out what the reader has not asked for yet: the code of the
 * word panel, the files that it shows a word's article, parts and family from, the words of the open book, the files for use without a connection. The nearest
 * need goes first, one step at a time, and nothing starts while a book is being opened. Until 23 Dec 2026 each had a
 * timer of its own, so that several began together just after a book opened, when the reader taps the first word.
 *
 * To add something: give it a name in NEAREST_FIRST, where the reader needs it, and hand its work to prepareAhead. A
 * list of steps lets a nearer need go in between.
 *
 * Definitions looked up ahead have a queue of their own (dictionary/fetch-ahead.ts), as they keep to Wiktionary's limits.
 */
import { effect } from '@preact/signals';
import { whenIdle } from '../browser-turns';
import { opening } from './opening';

const NEAREST_FIRST = [
  // The first word tapped.
  'word panel',
  'what the word panel shows',
  // The word's place in Practice, on its page in Vocabulary.
  'practice records',
  // A place opened from the bars: Contents, Vocabulary, Sort.
  'places',
  // The counts in the bottom bar, Vocabulary and Sort.
  'words of the book',
  'where the story starts and ends',
  // Its levels shown at once, when it is opened again.
  'dictionary forms for next time',
  'newer dictionary',
  // Reading without a connection, another day.
  'files for offline',
  'word lists for offline',
] as const;

export type Ahead = (typeof NEAREST_FIRST)[number];

type Step = () => unknown;

interface Job {
  steps: Step[];
  askedAt: number;
  afterMs: number;
}

/** How long a step is waited for before the next one starts beside it: a slow download must not hold up the rest. */
export const STEP_WAIT_MS = 10_000;

const jobs = new Map<Ahead, Job>();
let working = false;
let timer: ReturnType<typeof setTimeout> | undefined;
/** When the last book opened was on screen (or did not open). */
let openedAt = 0;

/**
 * Have `steps` done before the reader needs them, `afterMs` after now or after the book being opened is on screen. A
 * second call for the same need takes the place of the first. Returns what gives up the steps not started yet.
 */
export function prepareAhead(what: Ahead, steps: Step | readonly Step[], { afterMs = 0 }: { afterMs?: number } = {}): () => void {
  const job: Job = { steps: typeof steps === 'function' ? [steps] : [...steps], askedAt: performance.now(), afterMs };
  jobs.set(what, job);
  void goOn();
  return () => {
    if (jobs.get(what) === job) jobs.delete(what);
  };
}

const readyAt = (job: Job): number => Math.max(job.askedAt, openedAt) + job.afterMs;

/** The nearest need whose time has come. */
function nearest(): Ahead | undefined {
  const now = performance.now();
  return NEAREST_FIRST.find((what) => jobs.has(what) && readyAt(jobs.get(what)!) <= now);
}

/** Take step after step while one is due; else come back when the next is. */
async function goOn(): Promise<void> {
  clearTimeout(timer);
  if (working || jobs.size === 0 || opening.peek() !== null) return;
  if (nearest() === undefined) {
    timer = setTimeout(() => void goOn(), Math.min(...[...jobs.values()].map(readyAt)) - performance.now());
    return;
  }
  working = true;
  await whenIdle(2000, 200);
  await takeStep();
  working = false;
  void goOn();
}

/** Chosen after the wait: a book may be opening by now, or a nearer need have come. */
async function takeStep(): Promise<void> {
  const what = opening.peek() === null ? nearest() : undefined;
  if (what === undefined) return;
  const { steps } = jobs.get(what)!;
  const step = steps.shift();
  if (steps.length === 0) jobs.delete(what);
  if (!step) return;
  let waited: ReturnType<typeof setTimeout> | undefined;
  const longEnough = new Promise<void>((resolve) => (waited = setTimeout(resolve, STEP_WAIT_MS)));
  // Nobody waits for it, so a failure is only noted: the part is loaded when the reader asks for it.
  const done = (async () => step())().catch((error: unknown) => console.warn(`[hilight] not prepared ahead (${what}):`, error));
  await Promise.race([done, longEnough]);
  clearTimeout(waited);
}

effect(() => {
  if (opening.value !== null) return;
  openedAt = performance.now();
  void goOn();
});
