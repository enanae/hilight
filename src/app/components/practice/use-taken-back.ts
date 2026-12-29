/**
 * The answers that Previous has taken back. They are given again when the reader leaves Practice without answering
 * another card: who goes back only to look at a card keeps every answer (29 Dec 2026).
 */
import { useLayoutEffect, useRef } from 'preact/hooks';
import { forgetPaused, keepPaused } from '../../../practice/paused';
import { records, restoreRecord } from '../../../practice/store';
import type { Level } from '../../../types';
import { levelOfItem, storeLevel } from './item-level';
import type { LevelConfig } from '../../../levels/config';
import { toPaused, type Run, type Undo } from './run';

/** What an answer had stored: the record, and the level where the answer moved it. */
interface Stored {
  record: Undo['record'];
  level: { item: string; level: Level } | null;
}

/** Keep the run as the session left halfway, or forget it at its end. */
export function keepRun(lang: string, run: Run, at: number): void {
  if (run.session.queue.length === 0) forgetPaused(lang);
  else if (run.session.log.length > 0) keepPaused(lang, toPaused(run, at));
}

function storedNow(lang: string, config: LevelConfig, undo: Undo): Stored {
  const { record, level, run } = undo;
  const item = run.session.queue[0];
  return {
    record: record && { ...record, before: records(lang, record.key)[record.item] },
    level: level === undefined || item === undefined ? null : { item, level: levelOfItem(lang, config, item) },
  };
}

function store(lang: string, { record, level }: Stored): void {
  if (record) restoreRecord(lang, record.item, record.before, record.key);
  if (level) void storeLevel(lang, level.item, level.level);
}

export function useTakenBack(lang: string, config: LevelConfig, now: () => number) {
  const taken = useRef<{ from: Run; answers: Stored[] } | null>(null);

  /** Put back what was stored before the answer of `undo`, given on the way to `from`. */
  function takeBack(undo: Undo, from: Run): void {
    taken.current ??= { from, answers: [] };
    const answer = storedNow(lang, config, undo);
    taken.current.answers.push(answer);
    store(lang, { record: undo.record, level: answer.level && { ...answer.level, level: undo.level! } });
  }

  /** The reader answered another time: the answers taken back stay so. */
  function forget(): void {
    taken.current = null;
  }

  /** The reader leaves: every answer taken back is stored again, and the session is kept as it was before Previous. */
  function giveAgain(): void {
    if (!taken.current) return;
    const { from, answers } = taken.current;
    taken.current = null;
    for (const answer of answers.reverse()) store(lang, answer);
    keepRun(lang, from, now());
  }

  const leave = useRef(giveAgain);
  leave.current = giveAgain;
  // As the last thing drawn of Practice goes, not after: the page behind it reads the records at once.
  useLayoutEffect(() => () => leave.current(), []);

  return { takeBack, forget, giveAgain };
}
