import { expect, it, vi } from 'vitest';
import { pressFor } from '../src/app/components/sort/sort-keys';

it('answers one word for a key held down, and keeps the key from the page behind', () => {
  const sort = document.createElement('div');
  sort.innerHTML = '<button aria-keyshortcuts="3">Known</button>';
  const pressed = vi.fn();
  sort.querySelector('button')!.addEventListener('click', pressed);
  const press = (repeat: boolean) => new KeyboardEvent('keydown', { key: '3', repeat, cancelable: true });
  expect(pressFor(sort, press(false))).toBe(true);
  const held = press(true);
  pressFor(sort, held);
  expect(pressed).toHaveBeenCalledTimes(1);
  expect(held.defaultPrevented).toBe(true);
});
