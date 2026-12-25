/**
 * The space above the last button of a panel, sheet or page (style guide part 4, "Spacing"; Ane, 25 Dec 2026: "the margin
 * between the close button and the elements above seems to vary greatly"; it was 4 to 30 px). Close, and the step back, are
 * always 16 px under the thing above them; alone in their bar, they are 8 px, half of it, from the bar's edge.
 */
import assert from 'node:assert/strict';
import { lastButtonSpaces, THE_BARS_EDGE } from './lib/spacing.mjs';

export const knownDefects = {};

const PHONE = { width: 375, height: 812, mobile: true };
const DESKTOP = { width: 1280, height: 800, mobile: false };
const BETWEEN_GROUPS = 16;
const TO_THE_EDGE = 8;
/** Room for a hairline and for rounding to the screen's pixels. */
const TOLERANCE = 1.5;

const PLACES = [
  ['Contents', '#toc-panel.open'],
  ['Vocabulary', '#vocab-panel.open'],
  ['Practice', '.practice-content[open]'],
  ['Reading log', '.diary-content[open]'],
  ['Backups', '.copies-place[open]'],
  ['Text', '#text-sheet.open'],
  ['Settings', '.settings-book[open]'],
  ['Help', '.help-content:not(.diary-content)[open]'],
  ['Sort words', '.sort-column[open]'],
];

async function openBook(ctx, size) {
  const page = await ctx.newPage(size);
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await page.waitFor(() => !window.__e2e.busy() && window.__e2e.words().length > 0, { message: 'the book' });
  return page;
}

/** What is wrong with the last buttons on screen, one line each; `seen` counts those that were measured. */
async function wrongSpaces(page, where, seen) {
  await page.settled({ atLeast: 400 });
  const spaces = await lastButtonSpaces(page);
  seen.count += spaces.length;
  return spaces
    .filter(({ above, gap }) => Math.abs(gap - (above === THE_BARS_EDGE ? TO_THE_EDGE : BETWEEN_GROUPS)) > TOLERANCE)
    .map(({ button, above, gap }) => `${where}: "${button}" is ${gap} px under ${above === THE_BARS_EDGE ? above : `"${above}"`}`);
}

export async function phoneClosesStandTheSameSpaceUnderWhatIsAbove(ctx) {
  const page = await openBook(ctx, PHONE);
  const seen = { count: 0 };
  const wrong = [];
  for (const [name, shown] of PLACES) {
    await page.openPlace(name);
    await page.waitFor((selector) => document.querySelector(selector), { message: `${name} open`, timeout: 10_000 }, shown);
    wrong.push(...(await wrongSpaces(page, name, seen)));
    if (name === 'Settings') {
      await page.clickButton('Page and text', { within: '.settings-book', partial: true });
      await page.waitFor(() => document.querySelector('.settings-book .frame-last .frame-back'), { message: 'a page inside Settings' });
      wrong.push(...(await wrongSpaces(page, 'Settings, Text', seen)));
      await page.key('Escape');
      await page.waitFor(() => document.querySelector('.settings-book[open] .place-tabs'), { message: 'back to the tabs' });
    }
    await page.key('Escape');
    await page.waitFor((selector) => !document.querySelector(selector), { message: `${name} closed` }, shown);
  }
  assert.deepEqual(wrong, []);
  assert.ok(seen.count >= PLACES.length + 2, `each place\'s last button was measured, and Settings\' two (${seen.count})`);
  await page.close();
}

async function wordPanelsCloseStandsClear(ctx, size) {
  const page = await openBook(ctx, size);
  const word = await page.evaluate(() => window.__e2e.words().find((w) => window.__e2e.inView(w)).textContent);
  const at = await page.wordRect(word, 0, { scroll: true });
  await page.longPress(at.x, at.y);
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.panel-nav-close') && !window.__e2e.popup().querySelector('.hl-popup-loading'), { message: 'the word panel' });
  const seen = { count: 0 };
  assert.deepEqual(await wrongSpaces(page, `the word panel at ${size.width} px`, seen), []);
  assert.equal(seen.count, 1, 'its Close was measured');
  await page.close();
}
export async function phoneWordPanelsCloseStandsClear(ctx) {
  await wordPanelsCloseStandsClear(ctx, PHONE);
}
export async function laptopWordCardsCloseStandsClear(ctx) {
  await wordPanelsCloseStandsClear(ctx, DESKTOP);
}
