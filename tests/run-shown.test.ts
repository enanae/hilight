/** @vitest-environment jsdom */
// A practice session is shown once it is known what its first card asks; until then what was pressed stays.
import { act, cleanup, renderHook } from '@testing-library/preact';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Run } from '../src/app/components/practice/run';
import type { SessionCards } from '../src/app/components/practice/use-session-cards';
import { useRunShown } from '../src/app/components/practice/use-run-shown';
import { WAIT_SHOWN_MS } from '../src/app/use-arrives-after-wait';

const sessionOf = (...queue: string[]) => ({ session: { queue }, levels: new Map() }) as unknown as Run;
/** The words whose card is not known yet. */
let undecided: readonly string[] = [];
const cards = { cardOf: (item: string) => (undecided.includes(item) ? { undecided: true } : {}) } as unknown as SessionCards;

const show = (first: Run | null, startsAtOnce = false) => {
  const { result, rerender } = renderHook(({ run }: { run: Run | null }) => useRunShown(run, cards, startsAtOnce), { initialProps: { run: first } });
  return { shown: () => result.current, press: (run: Run | null) => rerender({ run }) };
};

beforeEach(() => {
  vi.useFakeTimers();
  undecided = [];
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it('keeps the start page until the first card is known', () => {
  const { shown, press } = show(null);
  const session = sessionOf('casa');
  undecided = ['casa'];
  press(session);
  expect(shown()).toBeNull();
  undecided = [];
  press(session);
  expect(shown()).toBe(session);
});

it('shows a session whose first card is known at once, and does not hide it when a later card is not known', () => {
  const { shown, press } = show(null);
  const session = sessionOf('casa', 'perro');
  press(session);
  expect(shown()).toBe(session);
  undecided = ['perro'];
  const next = { ...session, session: sessionOf('perro').session };
  press(next);
  expect(shown()).toBe(next);
});

it('keeps the end of the session before while the next one is made ready', () => {
  const ended = sessionOf();
  const { shown, press } = show(ended);
  undecided = ['casa'];
  press(sessionOf('casa'));
  expect(shown()).toBe(ended);
});

it('waits no longer than a wait goes on unseen', () => {
  const { shown, press } = show(null);
  undecided = ['casa'];
  const session = sessionOf('casa');
  press(session);
  act(() => void vi.advanceTimersByTime(WAIT_SHOWN_MS));
  expect(shown()).toBe(session);
});

it('shows the session that Practice opens on at once, and only that one', () => {
  undecided = ['casa', 'perro'];
  const { shown, press } = show(null, true);
  const opened = sessionOf('casa');
  press(opened);
  expect(shown()).toBe(opened);
  press(null);
  press(sessionOf('perro'));
  expect(shown()).toBeNull();
});
