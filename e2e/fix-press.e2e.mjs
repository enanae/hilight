/**
 * Fix from the phone's low word panel (Ane, 10 Dec: "laggy", recorded frame by frame): the panel goes to the Fix
 * screen's height in one move. Before, it rose to the page's usual height, then dropped by 81 px once the Fix list
 * sized the page anew.
 */
import assert from 'node:assert/strict';
import { openFullReader, PHONE, settle } from './lib/full-reader.mjs';

export const knownDefects = {};

export async function phoneFixRisesToItsHeightWithNoDropAfter(ctx) {
  const page = await openFullReader(ctx, PHONE);
  await page.setReducedMotion(false);
  await page.evaluate(async () => {
    await window.__e2e.reach(window.__e2e.words()[60]);
    window.__e2e.words()[60].scrollIntoView({ block: 'center' });
  });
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
  // One move, in one direction: since Fix holds two rows (Ane, 10 Dec) it can be lower than the low panel, so the panel
  // may go up or down to it, but never turns back on the way.
  const steps = tops.slice(1).map((top, i) => top - tops[i]).filter((step) => Math.abs(step) > 0);
  const ups = steps.filter((step) => step < 0).length;
  const downs = steps.filter((step) => step > 0).length;
  assert.ok(ups === 0 || downs === 0, `the panel moves one way to the Fix screen, with no turn back: ${tops.join(' ')}`);
  const fix = await page.evaluate(() => {
    const popup = window.__e2e.popup();
    const list = popup.querySelector('.fix-tab')?.getBoundingClientRect();
    return { list: list ? Math.round(list.bottom) : null, bottom: Math.round(popup.getBoundingClientRect().bottom), top: Math.round(popup.getBoundingClientRect().top) };
  });
  assert.equal(fix.top, tops.at(-1), `it stays where the move ended: ${JSON.stringify(fix)}`);
  assert.ok(fix.list !== null && fix.list <= fix.bottom, `the Fix list is whole on screen: ${JSON.stringify(fix)}`);
}
