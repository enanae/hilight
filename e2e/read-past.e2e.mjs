/**
 * R19 Q4: "Words I read past become Known", off by default. With it on, a page turn marks the words that went off the
 * top of the screen (never given a level, not opened) Known, with one Undo; with it off nothing changes.
 */
import assert from 'node:assert/strict';

/** These tests were written for the settings that tests started with before 7 Dec 2026 (a tap changes the level; move-on and the bottom toolbar off), not a new reader's: see newPage in run.mjs. */
export const startsWithOldSettings = true;


async function readerWith(ctx, on) {
  const page = await ctx.newPage({ width: 1000, height: 700, mobile: false });
  await page.goto(ctx.appUrl);
  if (on) {
    await page.evaluate(() => localStorage.setItem('hilight-read-past-known', 'on'));
    await page.reload();
  }
  await page.openBook(ctx.books.spanish);
  await page.settled({ atLeast: 900 });
  return page;
}

/** The unknown words fully on the first screen, then a page turn; their levels after it settles. */
async function turnOnce(page) {
  const first = await page.evaluate(() => {
    const h = window.__e2e;
    const box = h.scroller().getBoundingClientRect();
    return h
      .words()
      .filter((s) => { const r = s.getBoundingClientRect(); return r.top >= box.top && r.bottom <= box.top + box.height * 0.6; })
      .filter((s) => (s.dataset.level ?? '0') === '0' && s.dataset.name === undefined && s.dataset.grammar === undefined && s.dataset.skip === undefined)
      // A word with a capital may be a name, which is never marked on its own (R20 L12): only the others are sure.
      .filter((s) => !/^\p{Lu}/u.test(s.textContent))
      .map((s) => s.dataset.word);
  });
  assert.ok(first.length >= 5, `unknown words on the first screen (${first.length})`);
  const before = await page.evaluate(() => window.__e2e.scroller().scrollTop);
  await page.key(' ');
  await page.waitFor((b) => window.__e2e.scroller().scrollTop > b + 100, { message: 'the page turned' }, before);
  await page.settled({ atLeast: 1500 });
  return first;
}

export async function readingPastMarksWordsKnownWithOneUndo(ctx) {
  const page = await readerWith(ctx, true);
  const words = await turnOnce(page);
  const toast = await page.waitFor(() => document.querySelector('.undo-toast .message-line-text')?.textContent ?? null, { message: 'an Undo for the page' });
  // The first word and a count (R21 design A), and "See N" opens the list, with "Undo all N" under it.
  const match = /^(?:Aa)?\S+ and (\d+) more: Known$/.exec(toast);
  assert.ok(match, toast);
  const levels = await page.evaluate((ws) => ws.map((w) => window.__e2e.levelsOf(w)[0]), words);
  assert.ok(levels.every((l) => l === '2'), `the words read past are Known (${levels.join(',')})`);
  const count = Number(match[1]) + 1;
  await page.clickButton(`See ${count}`, { within: '.undo-toast' });
  await page.clickButton(`Undo all ${count}`, { within: '.changed-list' });
  await page.waitFor((ws) => ws.every((w) => (window.__e2e.levelsOf(w)[0] ?? '0') === '0'), { message: 'Undo gave the words back' }, words);
}

export async function offByDefaultNothingChanges(ctx) {
  const page = await readerWith(ctx, false);
  const words = await turnOnce(page);
  const levels = await page.evaluate((ws) => ws.map((w) => window.__e2e.levelsOf(w)[0] ?? '0'), words);
  assert.ok(levels.every((l) => l === '0'), `nothing marked (${levels.join(',')})`);
  assert.equal(await page.evaluate(() => document.querySelector('.undo-toast') !== null), false, 'no Undo');
}
