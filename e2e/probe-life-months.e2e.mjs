/**
 * Probe (situation 4): the well-used reader comes back after months. The clock is moved forward with an init script
 * that shifts Date, then the page is reloaded. Prints what each place says; asserts nothing.
 */
export const onlyWhenNamed = true;

import { setTimeout as sleep } from 'node:timers/promises';
import { openFullReader, openPlace, closeAll, settle } from './lib/full-reader.mjs';

const DAY = 86_400_000;
const shiftDate = (ms) => `(() => {
  const Real = Date; const OFF = ${ms};
  class Shifted extends Real {
    constructor(...a) { if (a.length === 0) super(Real.now() + OFF); else super(...a); }
    static now() { return Real.now() + OFF; }
  }
  Shifted.UTC = Real.UTC; Shifted.parse = Real.parse;
  globalThis.Date = Shifted;
})();`;

const text = (page, sel) => page.evaluate((s) => [...document.querySelectorAll(s)].map((e) => e.innerText.replace(/\s+/g, ' ').trim()).filter(Boolean).join(' || ').slice(0, 600), sel);

async function comeBack(ctx, months) {
  const page = await openFullReader(ctx, { width: 375, height: 812 });
  // Read a little, so that today's sitting is in the log too, then leave the page.
  await page.click(360, 420);
  await settle(page, 1500);
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await sleep(500);
  await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: shiftDate(months * 30.5 * DAY) });
  await page.reload({ timeout: 30_000 });
  await page.waitForBook({ timeout: 30_000 }).catch(() => {});
  await settle(page, 2000);
  const out = { months, now: await page.evaluate(() => new Date().toDateString()) };
  out.overPage = await text(page, '.last-time, .modal, [role="dialog"], .message-line, .toast');
  await page.screenshot(`/tmp/probe-shots/months-${months}-open.png`);
  if (await page.evaluate(() => !!document.querySelector('.last-time'))) await page.clickButton('Read on').catch(() => {});
  await settle(page, 500);
  for (const [name, sel] of [
    ['Practice', '.practice-content[open]'],
    ['Reading log', '.diary-content[open]'],
    ['Vocabulary', '#vocab-panel.open'],
  ]) {
    await openPlace(page, name, sel).catch((e) => (out[name] = 'FAILED ' + e.message));
    out[name] ??= await text(page, sel);
    await page.screenshot(`/tmp/probe-shots/months-${months}-${name}.png`);
    await closeAll(page);
  }
  // The start page (Backups line).
  await page.moreBooks().catch(() => {});
  await settle(page, 1000);
  out.startPage = await text(page, '#upload-area, .start-screen, main');
  await page.screenshot(`/tmp/probe-shots/months-${months}-start.png`);
  out.errors = page.errors.filter((e) => !/404|Failed to load/.test(e)).slice(0, 5);
  console.log('PROBE', JSON.stringify(out, null, 1));
}

export async function back3Months(ctx) { await comeBack(ctx, 3); }
export async function back7Months(ctx) { await comeBack(ctx, 7); }
