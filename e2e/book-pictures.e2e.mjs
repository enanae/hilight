/**
 * A book with many large photos (crash red team, 21 Dec 2026). A picture is unpacked to its full size in memory once
 * drawn: 24 photos of 3000 × 2000 grew Chrome's page by 700 MB as the reader scrolled through them, past where an
 * iPhone closes the page. Now each picture is shrunk to fit a screen (epub/pictures.ts). Pictures are not loaded
 * lazily: a late picture flashes white before its ink-only copy in dark and sepia, and grows above the reading place.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { epubBytes } from './edge-books.mjs';
import { photo } from './fixtures/photo-png.mjs';

export const knownDefects = {};
export const timeouts = { manyLargePhotosAreShrunkToTheScreen: 300_000 };

const PHOTOS = 24;
/** epub/pictures.ts LARGEST_SIDE_PX. */
const LARGEST_SIDE_PX = 1200;
/** How much Chrome's page may grow from the start screen while the book opens and is scrolled through, in MB. */
const GROWTH_BUDGET_MB = 500;

/** The memory of Chrome's largest page process in MB, or null where `ps` cannot tell. */
function pageProcessMb() {
  try {
    const lines = execFileSync('ps', ['-eo', 'rss=,args='], { encoding: 'utf8' }).split('\n');
    const sizes = lines.filter((line) => line.includes('--type=renderer')).map((line) => Number(line.trim().split(/\s+/)[0]) / 1024);
    return sizes.length > 0 ? Math.round(Math.max(...sizes)) : null;
  } catch {
    return null;
  }
}

export async function manyLargePhotosAreShrunkToTheScreen(ctx) {
  const text = '<p>Marta vivía en una casa pequeña junto al río y miraba el agua cada mañana.</p>'.repeat(3);
  const extra = Array.from({ length: PHOTOS }, (_, i) => [`OEBPS/p${i}.png`, photo(3000, 2000, i + 1)]);
  const body = Array.from({ length: PHOTOS }, (_, i) => `${text}<p><img src="p${i}.png" alt=""/></p>`).join('');
  const path = join(ctx.tempDir(), 'photos.epub');
  writeFileSync(path, epubBytes({ sections: [{ body }], extra }));
  const page = await ctx.newPage({ width: 393, height: 852, mobile: true });
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the start screen' });
  const start = pageProcessMb();
  /** The most only ever rises: once it is over the limit the test has failed, and stops at that step. */
  const withinBudget = (step) => {
    if (start !== null) assert.ok(most - start <= GROWTH_BUDGET_MB, `the page grows at most ${GROWTH_BUDGET_MB} MB (grew ${most - start} MB, ${step})`);
  };
  let most = start;
  const timer = setInterval(() => {
    const now = pageProcessMb();
    if (now !== null && most !== null) most = Math.max(most, now);
  }, 100);
  try {
    await page.openBook(path, { timeout: 60_000 });
    withinBudget('opening the book');
    for (let i = 0; i < 60; i++) {
      await page.evaluate(() => window.__e2e.scroller().scrollBy(0, 1500));
      await sleep(150);
      withinBudget(`after ${i + 1} of 60 scrolls`);
    }
    await page.settled();
  } finally {
    clearInterval(timer);
  }
  const pictures = await page.evaluate(() =>
    [...window.__e2e.root().querySelectorAll('#hilight-book img')].map((img) => ({ side: Math.max(img.naturalWidth, img.naturalHeight) })));
  assert.equal(pictures.length, PHOTOS, 'every photo is in the book');
  const drawn = pictures.filter((p) => p.side > 0);
  assert.ok(drawn.length > 0, 'the photos scrolled past were drawn');
  assert.deepEqual(drawn.filter((p) => p.side > LARGEST_SIDE_PX), [], `each photo is at most ${LARGEST_SIDE_PX} px on its longest side`);
  if (start !== null) ctx.measure('page growth with 24 large photos', most - start, 'MB');
  withinBudget('at the end');
}
