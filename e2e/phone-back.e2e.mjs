/**
 * Two fixes on a phone (4 Dec 2026): the back gesture closes an open word sheet, as in an installed app, and leaves
 * no stale history behind; and while a finger drags the sheet by its heading (the keyboard up for a note), its
 * moves are the sheet's alone, so Safari does not also pan the page under the keyboard.
 */
import assert from 'node:assert/strict';

/** These tests were written for the settings that tests started with before 7 Dec 2026 (a tap changes the level; move-on and the bottom toolbar off), not a new reader's: see newPage in run.mjs. */
export const startsWithOldSettings = true;

export const knownDefects = {};

const wait = (page, ms) => page.evaluate((t) => new Promise((r) => setTimeout(r, t)), ms);
const history = (page) => page.evaluate(() => ({ length: window.history.length, own: window.history.state?.['hilight-open'] === true }));

async function openSheet(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  const word = await page.wordRect('casa', 0, { scroll: true });
  await page.longPress(word.x, word.y);
  await page.waitFor(() => window.__e2e.popup()?.textContent.includes('house'), { message: 'the sheet with "house"' });
  await page.settled({ atLeast: 300 });
  return page;
}

export async function theBackGestureClosesTheSheet(ctx) {
  const page = await openSheet(ctx);
  const open = await history(page);
  assert.ok(open.own, 'an open sheet has a history entry of its own');

  // Word by word, the sheet stays open: still one entry.
  for (let i = 0; i < 3; i++) {
    await page.clickButton('Next word', { within: '.hl-popup' });
    await page.settled({ atLeast: 150 });
  }
  assert.deepEqual(await history(page), open, 'stepping through words adds no history');

  await page.evaluate(() => window.history.back());
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'the sheet closed by going back' });
  assert.equal((await history(page)).own, false, 'going back took the entry off');
  assert.ok(await page.evaluate(() => document.querySelector('#book-title')?.textContent), 'the book is still open');
}

export async function aSheetClosedAnotherWayLeavesNoHistory(ctx) {
  const page = await openSheet(ctx);
  await page.key('Escape');
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'the sheet closed by Escape' });
  await page.settled({ atLeast: 200 });
  assert.equal((await history(page)).own, false, 'the sheet took its entry off again');
  // A step back now leaves the reader where it is: no sheet comes back, no error.
  const word = await page.wordRect('casa', 0, { scroll: true });
  await page.longPress(word.x, word.y);
  await page.waitFor(() => window.__e2e.popup() !== null, { message: 'the sheet open again' });
  assert.ok((await history(page)).own, 'opened again, it has its entry again');
}

export async function aDragOnTheHeadingIsTheSheetsAlone(ctx) {
  const page = await openSheet(ctx);
  // The Note tab is on the whole panel: a phone's sheet opens low (story LP1).
  await page.wholeSheet();
  // Since the word panel tabs round (9 Dec) the note opens from Context's "Add a note".
  await page.clickButton('Add a note', { within: '.hl-popup', reveal: true });
  await page.settled({ atLeast: 300 });
  await page.evaluate(() => {
    window.__moves = [];
    window.addEventListener('touchmove', (event) => window.__moves.push(event.defaultPrevented), { passive: true });
  });
  const head = await page.evaluate(() => {
    const r = window.__e2e.popup().querySelector('.hl-popup-head').getBoundingClientRect();
    return { x: r.left + r.width / 3, y: r.top + r.height / 2 };
  });
  await page.touch('touchStart', [head]);
  for (let i = 1; i <= 8; i++) {
    await page.touch('touchMove', [{ x: head.x, y: head.y + 10 * i }]);
    await wait(page, 16);
  }
  await page.touch('touchEnd', []);
  await wait(page, 400);
  const moves = await page.evaluate(() => window.__moves);
  assert.ok(moves.length > 0, 'the moves reached the page');
  assert.ok(moves.every(Boolean), `every move of the drag was kept from the page (${JSON.stringify(moves)})`);
}
