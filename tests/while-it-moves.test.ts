import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { endTurn, turnHolder } from '../src/big-workers';
import { SleepingWorker, type StartedWorker } from '../src/text/analysers/prepared';
import { StoodStillError, whileItMoves } from '../src/while-it-moves';

const NEVER = new Promise<never>(() => {});

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

it('waits as long as the work gets further, and gives it up when it stands still', async () => {
  let move = () => {};
  let error: unknown;
  void whileItMoves(10, (moved) => {
    move = moved;
    return NEVER;
  }).catch((reason: unknown) => (error = reason));
  for (let i = 0; i < 5; i++) {
    await vi.advanceTimersByTimeAsync(9000);
    move();
  }
  expect(error).toBeUndefined();
  await vi.advanceTimersByTimeAsync(10_000);
  expect(error).toBeInstanceOf(StoodStillError);
});

it('does not count while the page is out of sight, where a language pack may rest', async () => {
  const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
  let error: unknown;
  void whileItMoves(10, () => NEVER).catch((reason: unknown) => (error = reason));
  await vi.advanceTimersByTimeAsync(600_000);
  expect(error).toBeUndefined();
  visibility.mockRestore();
  await vi.advanceTimersByTimeAsync(10_000);
  expect(error).toBeInstanceOf(StoodStillError);
});

it('gives what the work gives, and leaves no timer behind', async () => {
  await expect(whileItMoves(10, async () => 'done')).resolves.toBe('done');
  await expect(whileItMoves(10, () => Promise.reject(new Error('no room')))).rejects.toThrow('no room');
  expect(vi.getTimerCount()).toBe(0);
});

it('a worker that stops answering is ended, so that the next one gets its turn', async () => {
  const terminate = vi.fn();
  const silent = { worker: { terminate }, backend: { analyse: () => NEVER } } as unknown as StartedWorker<string>;
  const answering = { worker: { terminate: vi.fn() }, backend: { analyse: async () => [['word']] } } as unknown as StartedWorker<string>;
  const stopped = new SleepingWorker<string>(async () => silent);
  const asked = expect(stopped.analyse(['text'])).rejects.toThrow('No answer');
  await vi.advanceTimersByTimeAsync(1000);
  const other = new SleepingWorker<string>(async () => answering);
  const answer = other.analyse(['text']);
  await vi.advanceTimersByTimeAsync(60_000);
  await asked;
  expect(terminate).toHaveBeenCalled();
  expect(await answer).toEqual([['word']]);
  other.stop();
  endTurn(other);
  expect(turnHolder()).toBeNull();
});
