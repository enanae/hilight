/**
 * Fix from the phone's low word panel (Ane, 10 Dec: "laggy", recorded frame by frame): the panel rises to the Fix
 * screen's height in one move. Before, it rose to the page's usual height, then dropped by 81 px once the Fix list
 * sized the page anew.
 */
import assert from 'node:assert/strict';
import { openFullReader, PHONE, settle } from './lib/full-reader.mjs';

export const knownDefects = {};

export async function phoneFixRisesToItsHeightWithNoDropAfter(ctx) {
  const page = await openFullReader(ctx, PHONE);
  await page.setReducedMotion(false);
  await page.evaluate(() => window.__e2e.words()[60].scrollIntoView({ block: 'center' }));
  await settle(page, 300);
  const at = await page.evaluate(() => window.__e2e.rect(window.__e2e.words()[60]));
  await page.click(at.x, at.y);
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.word-panel-low'), { message: 'the low word panel' });
  await settle(page, 600);
  await page.evaluate(() => {
    window.__tops = [];
    const look = () => {
      const popup = window.__e2e.popup();
      if (popup) window.__tops.push(Math.round(popup.getBoundingClientRect().top));
      if (window.__tops.length < 60) requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
  await page.clickButton('Fix', { within: '.hl-popup' });
  await settle(page, 1200);
  const tops = await page.evaluate(() => window.__tops);
  const drops = tops.slice(1).map((top, i) => top - tops[i]).filter((down) => down > 2);
  assert.deepEqual(drops, [], `the panel's top only rises, never drops back: ${tops.join(' ')}`);
  assert.ok(tops.at(-1) < tops[0] - 40, `it rose to the Fix screen: ${tops[0]} → ${tops.at(-1)}`);
}
