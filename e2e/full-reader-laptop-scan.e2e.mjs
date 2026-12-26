/** Every place at every other laptop size with a full-size book (lib/full-reader-walk.mjs). */
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { openFullReader, PLACES, settle, SMALL_LAPTOP } from './lib/full-reader.mjs';
import { placeProblems } from './lib/full-reader-walk.mjs';

export const knownDefects = {};
export const timeouts = { laptopScanEveryPlaceAtEverySize: 1_800_000 };

/** Screenshots of the scan go here when set (the nightly run sets it), in light, sepia and dark. */
const SHOTS = process.env.HILIGHT_FULL_SHOTS ?? null;
const THEMES = SHOTS ? ['light', 'sepia', 'dark'] : ['light'];

/** Every place at the laptop sizes other than the one above, and a large screen, in every theme when shots are kept. */
const SCAN_SIZES = [
  ['laptop-1280', SMALL_LAPTOP],
  ['laptop-1024', { width: 1024, height: 768, mobile: false }],
  ['desktop-1920', { width: 1920, height: 1080, mobile: false }],
];

/**
 * The laptop scan (Ane, 8 Dec: "let's do the nightly run also on full laptop scan"): each place at each laptop size,
 * scrolled to its end and back, cut-short checked, and in the nightly run photographed at its top and scrolled.
 */
export async function laptopScanEveryPlaceAtEverySize(ctx) {
  const problems = [];
  for (const [label, size] of SCAN_SIZES) {
    const page = await openFullReader(ctx, size);
    for (const theme of THEMES) {
      if (theme !== 'light') {
        await page.evaluate((t) => localStorage.setItem('hilight-theme', t), theme);
        await page.reload();
        await page.waitForBook({ timeout: 30_000 });
        await settle(page, 800);
      }
      for (const place of PLACES) {
        const shot = async (moment) => {
          if (!SHOTS) return;
          mkdirSync(SHOTS, { recursive: true });
          await page.screenshot(join(SHOTS, `${label}-${theme}-${place[0].toLowerCase()}-${moment}.png`));
        };
        // The checks once, in the light theme; the other themes only photographed.
        const found = await placeProblems(page, place, shot);
        if (theme === 'light') problems.push(...found.map((p) => `${label} ${place[0]}: ${p}`));
      }
    }
  }
  assert.deepEqual(problems, [], 'every place at every laptop size');
}
