import { renderHook, act } from '@testing-library/preact';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { WAIT_SHOWN_MS } from '../src/app/use-arrives-after-wait';
import { useReadyToShow } from '../src/app/use-ready-to-show';

let drawn: boolean[];
let show: (open: boolean, known: boolean) => void;
const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

beforeEach(() => {
  vi.useFakeTimers();
  drawn = [];
  const place = renderHook(({ open, known }) => drawn.push(useReadyToShow(open, known)), { initialProps: { open: false, known: false } });
  show = (open, known) => place.rerender({ open, known });
});
afterEach(() => void vi.useRealTimers());

describe('when a place comes in', () => {
  it('comes in once it knows what it shows, and is not drawn again by the wait', () => {
    show(true, false);
    wait(20);
    show(true, true);
    wait(WAIT_SHOWN_MS * 2);
    expect(drawn).toEqual([false, false, true]);
  });

  it('waits no longer than a wait goes unseen', () => {
    show(true, false);
    wait(WAIT_SHOWN_MS - 1);
    expect(drawn.at(-1)).toBe(false);
    wait(1);
    expect(drawn.at(-1)).toBe(true);
  });

  it('stays until it closes, and waits afresh at the next opening', () => {
    show(true, true);
    show(true, false);
    expect(drawn.at(-1)).toBe(true);
    show(false, false);
    show(true, false);
    expect(drawn.at(-1)).toBe(false);
  });
});
