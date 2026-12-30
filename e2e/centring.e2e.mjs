/**
 * What is drawn in a button stands in the middle of it (style guide part 4, "Spacing"; Ane, 30 Dec 2026: "stuff not looking
 * centered when it should be?"): its icon, its name, or the two together. Measured on the drawn lines and letters.
 */
import assert from 'node:assert/strict';
import { centringOnPage, offCentre } from './lib/centring.mjs';

export const knownDefects = {};

const PHONE = { width: 375, height: 812, mobile: true };
const DESKTOP = { width: 1280, height: 800, mobile: false };

const PLACES = [
  ['Contents', '#toc-panel.open'],
  ['Vocabulary', '#vocab-panel.open'],
  ['Practice', '.practice-content[open]'],
  ['Reading log', '.diary-content[open]'],
  ['Backups', '.copies-place[open]'],
  ['Text', '#text-sheet.open'],
  ['Settings', '.settings-book[open]'],
  ['Help', '.help-content:not(.diary-content)[open]'],
];

/** What is off centre on screen, one line each; `seen` counts the buttons that were measured. */
async function wrongIn(page, where, seen) {
  await page.settled({ atLeast: 400 });
  const buttons = await centringOnPage(page);
  seen.count += buttons.length;
  return offCentre(buttons).map(({ control, across, down }) => `${where}: "${control}" is ${across} px across and ${down} px down from the middle`);
}

async function buttonsAreCentred(ctx, size) {
  const page = await ctx.newPage(size);
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await page.waitFor(() => !window.__e2e.busy() && window.__e2e.words().length > 0, { message: 'the book' });
  const seen = { count: 0 };
  const wrong = await wrongIn(page, 'The reading page', seen);
  for (const [name, shown] of PLACES) {
    await page.openPlace(name);
    await page.waitFor((selector) => document.querySelector(selector), { message: `${name} open`, timeout: 10_000 }, shown);
    wrong.push(...(await wrongIn(page, name, seen)));
    await page.key('Escape');
    await page.waitFor((selector) => !document.querySelector(selector), { message: `${name} closed` }, shown);
  }
  assert.deepEqual(wrong, []);
  assert.ok(seen.count > PLACES.length, `each place's buttons were measured (${seen.count})`);
  await page.close();
}

export async function phoneButtonsHaveTheirContentsInTheMiddle(ctx) {
  await buttonsAreCentred(ctx, PHONE);
}
export async function laptopButtonsHaveTheirContentsInTheMiddle(ctx) {
  await buttonsAreCentred(ctx, DESKTOP);
}
