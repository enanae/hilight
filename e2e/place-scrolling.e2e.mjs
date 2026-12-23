/**
 * Scrolling inside places (motion round 11, 9 Dec; style guide 2.13): Vocabulary opens again where the reader left it,
 * a tap on a place's title row takes it back to the top, the tab words never fold, and on a laptop the wheel in a
 * place's column never scrolls the book behind it.
 */
import assert from 'node:assert/strict';
import { closeAll, LAPTOP, lastItemHidden, mainScroller, openFullReader, openPlace, PHONE, PLACES, scrollBy, scrollerShown, scrollerState, settle } from './lib/full-reader.mjs';

export const knownDefects = {};

const bookTop = (page) => page.evaluate(() => Math.round(document.querySelector('.epub-scroller')?.scrollTop ?? -1));

export async function phoneVocabularyOpensWhereTheReaderLeftIt(ctx) {
  const page = await openFullReader(ctx, PHONE);
  await openPlace(page, 'Vocabulary', '#vocab-panel.open');
  const list = await scrollerShown(page, '#vocab-panel');
  await scrollBy(page, list, 900);
  await settle(page, 500);
  const left = (await scrollerState(page)).scrollTop;
  assert.ok(left > 400, `the list scrolled down (${left})`);
  const tabs = await page.evaluate(() => document.querySelector('#vocab-panel .vt-kind').hasAttribute('data-folded'));
  assert.equal(tabs, false, 'the tab words stay as they are');
  await page.clickButton('Close', { within: '#footline' });
  await settle(page, 500);
  await openPlace(page, 'Vocabulary', '#vocab-panel.open');
  const back = await page.evaluate(() => Math.round(document.querySelector('#vocab-panel .vocab-scroll').scrollTop));
  assert.ok(Math.abs(back - left) <= 2, `opened again, the list is where it was left (${left} → ${back})`);

  // A tap on the title row takes the list back to its top.
  await page.setReducedMotion?.(true);
  const title = await page.evaluate(() => {
    const r = document.querySelector('#vocab-panel-title').getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  await page.click(title.x, title.y);
  await page.waitFor(() => document.querySelector('#vocab-panel .vocab-scroll').scrollTop === 0, { message: 'the title tap took the list to its top', timeout: 3000 });
  await closeAll(page);
}

export async function laptopWheelInAPlaceNeverScrollsTheBook(ctx) {
  const page = await openFullReader(ctx, LAPTOP);
  const problems = [];
  for (const [name, selector] of PLACES) {
    if (name === 'Text') continue;
    await openPlace(page, name, selector);
    // The place's own list, or the place itself when nothing in it scrolls.
    const at =
      (await mainScroller(page, selector)) ??
      (await page.evaluate((sel) => {
        const r = document.querySelector(sel).getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + Math.min(r.height, innerHeight - r.top) / 2, scrollHeight: 0 };
      }, selector));
    const before = await bookTop(page);
    // Past the place's end, and back past its top: what is left over must not move the book.
    await scrollBy(page, at, at.scrollHeight + 600);
    await scrollBy(page, at, -(at.scrollHeight + 600));
    await settle(page, 400);
    const after = await bookTop(page);
    if (Math.abs(after - before) > 2) problems.push(`${name}: the book moved ${before} → ${after}`);
    await closeAll(page);
  }
  assert.deepEqual(problems, [], problems.join('; '));
}

const LANDSCAPE = { width: 812, height: 375 };

export async function landscapePhoneReachesTheLastControlOfEachPlace(ctx) {
  const page = await openFullReader(ctx, LANDSCAPE);
  const problems = [];
  // Vocabulary's list grows as it is scrolled, so it has no last row to reach.
  for (const [name, selector] of PLACES.filter(([n]) => n !== 'Vocabulary')) {
    await openPlace(page, name, selector);
    const scroller = await mainScroller(page, selector);
    if (scroller) {
      await scrollBy(page, scroller, scroller.scrollHeight);
      await settle(page, 400);
      const hidden = await lastItemHidden(page);
      if (hidden) problems.push(`${name}: ${hidden}`);
    }
    await closeAll(page);
  }
  assert.deepEqual(problems, [], problems.join('; '));
}
