/**
 * The answers that Previous has taken back. A reader who goes back only to look at a card keeps them all: they are given
 * again one by one as the reader goes on with the same answers, and the rest at once when the reader goes to the start of
 * Practice or closes it (29 Dec 2026). A page that the browser ends meanwhile does not give them again.
 */
import { useLayoutEffect, useRef } from 'preact/hooks';
import type { LevelConfig } from '../../../levels/config';
import { forgetPaused, keepPaused } from '../../../practice/paused';
import { records, restoreRecord } from '../../../practice/store';
import { levelOfItem, storeLevel } from './item-level';
import { toPaused, type Run, type Undo } from './run';

/** An answer taken back: how to take it back once more, what it had stored, and the run it led to. */
interface TakenBack {
  undo: Undo;
  stored: Undo;
  after: Run;
}

/** Keep the run as the session left halfway, or forget it at its end. */
export function keepRun(lang: string, run: Run, at: number): void {
  if (run.session.queue.length === 0) forgetPaused(lang);
  else if (run.session.log.length > 0) keepPaused(lang, toPaused(run, at));
}

/** The same step, with the record and level stored now in place of those stored before it. */
function storedNow(lang: string, config: LevelConfig, undo: Undo): Undo {
  const item = undo.run.session.queue[0];
  return {
    ...undo,
    record: undo.record && { ...undo.record, before: records(lang, undo.record.key)[undo.record.item] },
    ...(undo.level !== undefined && item !== undefined && { level: levelOfItem(lang, config, item) }),
  };
}

function store(lang: string, { record, level, run }: Undo): void {
  const item = run.session.queue[0];
  if (record) restoreRecord(lang, record.item, record.before, record.key);
  if (level !== undefined && item !== undefined) void storeLevel(lang, item, level);
}

export function useTakenBack(lang: string, config: LevelConfig, now: () => number) {
  const taken = useRef<TakenBack[]>([]);

  /** Put back what was stored before the answer of `undo`, which led to `after`. */
  function takeBack(undo: Undo, after: Run): void {
    taken.current.push({ undo, stored: storedNow(lang, config, undo), after });
    store(lang, undo);
  }

  /** Give the answer of the card shown again, the last one taken back; null when there is none. */
  function giveAgain(): TakenBack | null {
    const last = taken.current.pop();
    if (!last) return null;
    const { undo, stored } = last;
    // A level the reader has chosen on the card meanwhile stays.
    const chosen = storedNow(lang, config, undo).level !== undo.level;
    store(lang, chosen ? { ...stored, level: undefined } : stored);
    return last;
  }

  /** The reader leaves: every answer is given again, and the session is kept as it was before Previous. */
  function giveAllAgain(): void {
    let last: TakenBack | null = null;
    for (let one = giveAgain(); one; one = giveAgain()) last = one;
    if (last) keepRun(lang, last.after, now());
  }

  const leave = useRef(giveAllAgain);
  leave.current = giveAllAgain;
  // As Practice goes, not after: the page behind it reads the records at once.
  useLayoutEffect(() => () => leave.current(), []);

  return {
    takeBack,
    giveAgain,
    giveAllAgain,
    /** How the card shown was answered, when its answer has been taken back. */
    givenNow: () => taken.current.at(-1)?.undo.given ?? null,
    /** The reader answered another way: what was taken back stays so. */
    forget: () => void (taken.current = []),
  };
}
