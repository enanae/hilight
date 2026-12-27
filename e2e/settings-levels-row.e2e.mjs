/**
 * Settings > Reading on a phone: the name of the levels' row wraps beside its "Aa" samples and does not run under
 * them.
 */
import assert from 'node:assert/strict';
import { openSettingsAt } from './lib/settings.mjs';
import { openFullReader, PHONE } from './lib/full-reader.mjs';

export const knownDefects = {};

const overlaps = (a, b) => a.left < b.right - 0.5 && a.right > b.left + 0.5 && a.top < b.bottom - 0.5 && a.bottom > b.top + 0.5;

export async function phoneLevelsRowNameBesideItsSamples(ctx) {
  // The well-used reader has six levels, so six "Aa" samples.
  const page = await openFullReader(ctx, PHONE);
  await openSettingsAt(page, 'reading');
  const row = await page.waitFor(() => {
    const samples = document.querySelector('.settings-level-samples');
    const label = samples?.closest('.settings-row-page')?.querySelector('.settings-row-label');
    if (!label) return null;
    const range = document.createRange();
    range.selectNodeContents(label);
    const words = [...range.getClientRects()].filter((r) => r.width > 0).map(({ left, right, top, bottom }) => ({ left, right, top, bottom }));
    const s = samples.getBoundingClientRect();
    return { words, samples: { left: s.left, right: s.right, top: s.top, bottom: s.bottom }, text: label.textContent };
  }, { message: 'the levels row' });
  assert.match(row.text, /Levels and how they look/);
  for (const w of row.words) assert.ok(!overlaps(w, row.samples), `"${row.text}" stays clear of its samples: ${JSON.stringify(row)}`);
  await page.close();
}
