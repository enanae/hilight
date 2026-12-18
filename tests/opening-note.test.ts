// @vitest-environment node
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { allAnalysers } from '../src/text/analysers/index';
import { SLOW_OPENING_NOTE } from '../src/app/components/OpeningPage';
import { cover, coverLong, LONG_WAIT_MS } from '../src/app/cover';

/** The packs the note names: every language whose largest language pack is 40 MB or more, biggest first. */
function heavyPackLanguages(): string[] {
  const largest = new Map<string, number>();
  for (const pack of allAnalysers()) largest.set(pack.name, Math.max(largest.get(pack.name) ?? 0, pack.sizeMb));
  return [...largest].filter(([, mb]) => mb >= 40).sort((a, b) => b[1] - a[1]).map(([name]) => name);
}

describe('the loading page says what makes opening slow', () => {
  it('names exactly the language packs of 40 MB or more, largest first', () => {
    const heavy = heavyPackLanguages();
    expect(heavy.length).toBeGreaterThan(0);
    expect(SLOW_OPENING_NOTE).toContain(`the ${heavy.join(' and ')} language packs`);
  });

  it('is in the page drawn before the script, so the page keeps the same height', () => {
    const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
    expect(html).toContain(`<p class="hl-opening-note">${SLOW_OPENING_NOTE}</p>`);
  });
});

describe('when the note shows', () => {
  afterEach(() => {
    cover.value = null;
    vi.useRealTimers();
  });
  const open = { open: { title: 'Libro', step: 'unpack' as const, first: true }, pack: false, lifting: false };

  it('shows once the page has been up for the long wait, and not before', () => {
    vi.useFakeTimers();
    cover.value = open;
    vi.advanceTimersByTime(LONG_WAIT_MS - 1);
    expect(coverLong.value).toBe(false);
    // A new step replaces the page's state without restarting the clock.
    cover.value = { ...open, pack: true };
    vi.advanceTimersByTime(1);
    expect(coverLong.value).toBe(true);
  });

  it('never shows for an opening that is over in time, and starts again with the next one', () => {
    vi.useFakeTimers();
    cover.value = open;
    vi.advanceTimersByTime(LONG_WAIT_MS / 2);
    cover.value = null;
    vi.advanceTimersByTime(LONG_WAIT_MS);
    expect(coverLong.value).toBe(false);
    cover.value = open;
    vi.advanceTimersByTime(LONG_WAIT_MS);
    expect(coverLong.value).toBe(true);
    cover.value = null;
    expect(coverLong.value).toBe(false);
  });
});
