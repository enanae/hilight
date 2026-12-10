/**
 * Layout slips the simulated readers of round R21 met, each checked where the reader met it:
 *
 * - A key's chip on a main button (Sort's "Review before saving" Save) is drawn in the button's own text colour, not
 *   the page's ink on the button's ink (daniel-6, inspect-12).
 * - Settings > Reading on a phone: "Levels and how they look" wraps beside its "Aa" samples instead of running under
 *   them (hana-14, priya-15, inspect-12).
 */
import assert from 'node:assert/strict';
import { openSettingsAt } from './lib/settings.mjs';
import { openFullReader, PHONE } from './lib/full-reader.mjs';

/** Written for the settings tests started with before 7 Dec 2026 (a tap changes the level): see newPage in run.mjs. */
export const startsWithOldSettings = true;

export const knownDefects = {};

const DESKTOP = { width: 1280, height: 800, mobile: false };

const overlaps = (a, b) => a.left < b.right - 0.5 && a.right > b.left + 0.5 && a.top < b.bottom - 0.5 && a.bottom > b.top + 0.5;

async function openSpanish(ctx, size) {
  const page = await ctx.newPage(size);
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  await page.waitFor(() => !window.__e2e.busy() && window.__e2e.words().length > 0, { message: 'the book' });
  return page;
}

export async function desktopKeyChipOnSaveIsReadable(ctx) {
  const page = await openSpanish(ctx, DESKTOP);
  await page.openPlace('Sort words');
  await page.waitFor(() => document.querySelector('.sort')?.innerText.includes('Which words'), { message: 'the start screen' });
  await page.clickButton('In the next pages', { partial: true });
  await page.key('Enter');
  await page.waitFor(() => document.querySelector('.sort')?.innerText.includes('Know it'), { message: 'the first card' });
  for (const key of ['ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowRight']) await page.key(key);
  await page.waitFor(() => document.querySelector('.sort')?.innerText.includes('Review before saving'), { message: 'the check' });
  const chips = await page.evaluate(() =>
    // Its colours, whether or not this Chrome counts as having a mouse (the chip shows only with one).
    [...document.querySelectorAll('.sort .btn-primary .key-chip')].map((chip) => ({ chip: getComputedStyle(chip).color, button: getComputedStyle(chip.closest('.btn-primary')).color, text: chip.textContent })),
  );
  assert.ok(chips.length > 0, 'a key chip on the main button');
  for (const c of chips) assert.equal(c.chip, c.button, `the "${c.text}" chip is in the button's own text colour`);
  await page.close();
}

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
