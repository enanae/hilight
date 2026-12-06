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

  it('ignores what the trial stored', async () => {
    expect(await loaded({ 'hilight-gestures': 'ring' })).toBe('hold-menu');
    expect(await loaded({ 'hilight-gestures': 'phone' })).toBe('hold-menu');
  });

  it('keeps the gestures from before when the reader chose them', async () => {
    expect(await loaded({ 'hilight-touch-gestures': 'ring' })).toBe('ring');
  });

  it('stores nothing until the reader chooses, so that a new reader is still asked (QM1)', async () => {
    await loaded({});
    expect(localStorage.getItem('hilight-touch-gestures')).toBeNull();
    const { setTapMarks, tapChoiceStored } = await import('../src/app/gesture-scheme');
    expect(tapChoiceStored()).toBe(false);
    setTapMarks(false);
    expect(localStorage.getItem('hilight-touch-gestures')).toBe('hold-menu');
    expect(tapChoiceStored()).toBe(true);
    setTapMarks(true);
    expect(localStorage.getItem('hilight-touch-gestures')).toBe('ring');
  });

  it('gives the default to a reader who chose a scheme that is no longer offered', async () => {
    expect(await loaded({ 'hilight-touch-gestures': 'mix' })).toBe('hold-menu');
  });
});
