import { useEffect, useRef, useState } from 'preact/hooks';
import { WAIT_SHOWN_MS } from '../../use-arrives-after-wait';
import type { Run } from './run';
import type { SessionCards } from './use-session-cards';

/**
 * The session as it is shown: a new one from the moment it is known what its first card asks. Until then, as long as a
 * wait is not shown, what was pressed stays: the start page (null), or the end of the session before. The card stood for
 * two pictures without its button and with room for three answers (filmed on 30 Dec 2026). `startsAtOnce`: Practice opens
 * on a session, so there is no page before it.
 */
export function useRunShown(run: Run | null, cards: SessionCards, startsAtOnce: boolean): Run | null {
  // The levels are noted once for each session, and kept through its answers: they tell one session from another.
  const session = run?.levels;
  const [waitedFor, setWaitedFor] = useState<Run['levels']>();
  useEffect(() => {
    const timer = setTimeout(() => setWaitedFor(session), WAIT_SHOWN_MS);
    return () => clearTimeout(timer);
  }, [session]);
  const shown = useRef<Run | null>(null);
  const atOnce = useRef(startsAtOnce);
  const first = run?.session.queue[0];
  const waits = first !== undefined && session !== shown.current?.levels && session !== waitedFor && !atOnce.current && cards.cardOf(first).undecided;
  if (!waits) shown.current = run;
  if (run) atOnce.current = false;
  return shown.current;
}
