/**
 * Contents and Vocabulary on a computer (stories W1 to W5, locked by Ane on 3 Dec 2026): a column over the
 * page's right margin, opened from the desk.
 */
import assert from 'node:assert/strict';

const LAPTOP = { width: 1280, height: 800, mobile: false };
const WIDE = { width: 1440, height: 900, mobile: false };

export const knownDefects = {};

const settle = (ms = 300) => new Promise((resolve) => setTimeout(resolve, ms));

async function openBook(ctx, size) {
  const page = await ctx.newPage(size);
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  await page.waitFor(() => !window.__e2e.busy(), { message: 'the book' });
  await settle();
  return page;
}

/** Each word on screen: its left, right and top, rounded, in document order. */
const wordsOnScreen = (page) =>
  page.evaluate(() =>
    [...window.__e2e.root().querySelectorAll('.hl-word')]
      .map((w) => w.getBoundingClientRect())
      .filter((r) => r.bottom > 40 && r.top < innerHeight - 60 && r.width > 0)
      .map((r) => ({ left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top) })),
  );

async function openColumn(page, name, selector) {
  await page.openPlace(name);
  await page.waitFor((sel) => document.querySelector(`${sel}.open`), { message: `${name} opens` }, selector);
  // The column's slide and the page's.
  await settle(700);
  return page.evaluate((sel) => Math.round(document.querySelector(sel).getBoundingClientRect().left), selector);
}

/** W1 (1B): at 1280 px the page steps left as one piece, so the column covers no line end; closing brings it back. */
export async function columnOnALaptopCoversNoLineEnd(ctx) {
  const page = await openBook(ctx, LAPTOP);
  const before = await wordsOnScreen(page);
  assert.ok(before.length > 20, 'words on screen');
  for (const [name, selector] of [['Vocabulary', '#vocab-panel'], ['Contents', '#toc-panel']]) {
    const columnLeft = await openColumn(page, name, selector);
    const after = await wordsOnScreen(page);
    assert.equal(after.length, before.length, `the same words on screen with ${name} open`);
    const shift = after[0].left - before[0].left;
    assert.ok(shift < 0, `the page moved left for ${name} (by ${shift})`);
    after.forEach((w, i) => {
      assert.equal(w.top, before[i].top, `no line rewraps with ${name} open (word ${i})`);
      assert.ok(Math.abs(w.left - before[i].left - shift) <= 1, `the page moves as one piece (word ${i})`);
      assert.ok(w.right <= columnLeft, `word ${i} ends at ${w.right}, left of the ${name} column at ${columnLeft}`);
    });
    await page.clickButton('Close', { within: '#footline' });
    await settle(700);
    assert.deepEqual(await wordsOnScreen(page), before, `closing ${name} brings the page back`);
  }
}

/** W1: where the margin already has room for the column, the page does not move. */
export async function columnOnAWideScreenLeavesThePage(ctx) {
  const page = await openBook(ctx, WIDE);
  const before = await wordsOnScreen(page);
  const columnLeft = await openColumn(page, 'Vocabulary', '#vocab-panel');
  const after = await wordsOnScreen(page);
  assert.deepEqual(after, before, 'the page stays where it was');
  assert.ok(Math.max(...after.map((w) => w.right)) <= columnLeft, 'and the column covers no line end');
}
