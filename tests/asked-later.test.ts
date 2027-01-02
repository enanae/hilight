import { beforeEach, expect, it, vi } from 'vitest';
import { askLater } from '../src/dictionary/asked-later';
import { noteRequest } from '../src/dictionary/network';

beforeEach(() => noteRequest('answered'));

it('asks one after the other, and once for the same key', async () => {
  const asked: string[] = [];
  const ask = (name: string) => async () => (asked.push(name), true);
  askLater('a', ask('a'));
  askLater('a', ask('a again'));
  askLater('b', ask('b'));
  await vi.waitFor(() => expect(asked).toEqual(['a', 'b']));
});

it('leaves the rest unasked when the dictionary cannot be reached, and starts again at the next look', async () => {
  const next = vi.fn(async () => true);
  const refused = vi.fn(async () => false);
  askLater('refused', refused);
  askLater('next', next);
  await vi.waitFor(() => expect(refused).toHaveBeenCalled());
  await new Promise((resolve) => setTimeout(resolve, 500));
  expect(next).not.toHaveBeenCalled();
  askLater('next', next);
  await vi.waitFor(() => expect(next).toHaveBeenCalledOnce());
});
