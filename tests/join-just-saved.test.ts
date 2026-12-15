// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { allJustSaved, JUST_SAVED_MS } from '../src/app/join-words';

describe('joining a word saved moments ago goes without a message (14 Dec 2026)', () => {
  const now = 1_000_000;
  const moved = [{ from: 'hablaba', to: 'hablar' }];

  it('is quiet when the word was saved seconds before the table of forms was ready', () => {
    expect(allJustSaved(moved, (w) => (w === 'hablar' ? now - 3_000 : undefined), now)).toBe(true);
    expect(allJustSaved(moved, (w) => (w === 'hablaba' ? now - 3_000 : undefined), now)).toBe(true);
  });

  it('speaks when any word joined was saved earlier, or when its date is not known', () => {
    expect(allJustSaved(moved, () => now - JUST_SAVED_MS - 1, now)).toBe(false);
    expect(allJustSaved(moved, () => undefined, now)).toBe(false);
    const two = [...moved, { from: 'comía', to: 'comer' }];
    expect(allJustSaved(two, (w) => (w === 'comer' ? now - 86_400_000 : now - 1_000), now)).toBe(false);
  });
});
