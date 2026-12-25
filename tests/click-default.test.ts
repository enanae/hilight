import { beforeEach, describe, expect, it, vi } from 'vitest';

const KEY = 'hilight-tap-changes-level';

/** What a click does on a device whose storage holds `stored`. */
async function clickMarks(stored: string | null): Promise<boolean> {
  if (stored !== null) localStorage.setItem(KEY, stored);
  return (await import('../src/app/level-ring')).clickChangesLevel.value;
}

describe('what a click on a word does, before the reader chooses', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.resetModules();
  });

  it('shows the definition for a new reader, and that is kept', async () => {
    expect(await clickMarks(null)).toBe(false);
    expect(localStorage.getItem(KEY)).toBe('off');
  });

  it('still marks on a device that used HiLight before, where it was always kept', async () => {
    expect(await clickMarks('on')).toBe(true);
    expect(localStorage.getItem(KEY)).toBe('on');
  });

  it('is what the reader chose', async () => {
    expect(await clickMarks('off')).toBe(false);
  });
});
