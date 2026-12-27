import { readFileSync } from 'node:fs';
import { expect, test, vi } from 'vitest';

const PAGE_SCRIPT = readFileSync('tools/ios-probe/finger/page.js', 'utf8');

function touch(kind: string): Event {
  const event = new Event(kind, { bubbles: true, cancelable: true });
  return Object.assign(event, { touches: kind === 'touchstart' ? [{ clientX: 40, clientY: 50 }] : [] });
}

const aTap = () => ['pointerdown', 'touchstart', 'pointerup', 'touchend', 'click'].forEach((kind) => document.body.dispatchEvent(touch(kind)));

test('the tap that finds the page does not reach what the app listens for, and the next tap does', async () => {
  vi.stubGlobal('visualViewport', { pageLeft: 0, pageTop: 0, scale: 1 });
  // The simulator's finger: every order is a tap, and is answered at once.
  vi.stubGlobal('fetch', async (_address: string, order?: { method: string }) => {
    if (order) aTap();
    return { status: 200, json: async () => ({ number: 1, ok: true }) };
  });
  new Function(PAGE_SCRIPT)();
  // As an open word panel does (use-tap-outside.ts): on the window, before the page looks for its place.
  const heard: string[] = [];
  for (const kind of ['pointerdown', 'pointerup', 'click']) window.addEventListener(kind, () => heard.push(kind), true);

  await (window as unknown as { hand: { findThePage(): Promise<unknown> } }).hand.findThePage();
  expect(heard).toEqual([]);

  aTap();
  expect(heard).toEqual(['pointerdown', 'pointerup', 'click']);
});
