import { afterEach, describe, expect, it, vi } from 'vitest';

/** The scheme a fresh load of the app reads from what is stored. */
async function loaded(stored: Record<string, string>): Promise<string> {
  localStorage.clear();
  for (const [key, value] of Object.entries(stored)) localStorage.setItem(key, value);
  vi.resetModules();
  const { gestureScheme } = await import('../src/app/gesture-scheme');
  return gestureScheme.value;
}

describe('the touch gestures setting', () => {
  afterEach(() => localStorage.clear());

  it('is the hold menu for a new reader', async () => {
    expect(await loaded({})).toBe('hold-menu');
  });

  it("is the hold menu where the trial stored today's scheme, which it did for every reader", async () => {
    expect(await loaded({ 'hilight-gestures': 'ring' })).toBe('hold-menu');
  });

  it('keeps another scheme a reader chose during the trial', async () => {
    expect(await loaded({ 'hilight-gestures': 'phone' })).toBe('phone');
  });

  it('keeps what the reader chose since, today\'s included', async () => {
    expect(await loaded({ 'hilight-gestures': 'phone', 'hilight-touch-gestures': 'ring' })).toBe('ring');
  });
});
