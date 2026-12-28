/**
 * The messages that never wait, an error and changes that could not be saved, while the ⋯ menu or a small sheet is open
 * over the page: still there to read where there is room, and never over something the reader can press (27 Dec 2026: on
 * a full phone the warning lay over Vocabulary's row of the menu, which then could not be pressed).
 */
import assert from 'node:assert/strict';

const LINE = '.slip-area .unsaved-line';

/** A book open on a full device, with the message that a word is not saved. */
async function withUnsavedWord(ctx, size) {
  const page = await ctx.newPage(size);
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  // The book itself is stored first.
  await page.settled({ atLeast: 1000 });
  await page.evaluate(() => {
    IDBObjectStore.prototype.put = () => {
      throw new DOMException('No room', 'QuotaExceededError');
    };
  });
  const word = await page.evaluate(() => window.__e2e.words().find((s) => window.__e2e.inView(s) && s.dataset.level === '0' && s.textContent.length > 3).textContent);
  await page.markWord(word);
  await page.key('Escape');
  await page.waitFor((line) => document.querySelector(line), { message: 'the message that the word is not saved' }, LINE);
  await page.settled({ atLeast: 300 });
  return page;
}

const seen = (page) => page.evaluate((line) => getComputedStyle(document.querySelector(line)).visibility === 'visible', LINE);
const foot = (page) => page.evaluate((line) => Math.round(document.querySelector(line).getBoundingClientRect().bottom), LINE);

/** The buttons in `place` with the message over their middle. */
const covered = (page, place) =>
  page.evaluate((within, line) => {
    const buttons = [...document.querySelectorAll(`${within} button`)].filter((b) => b.getClientRects().length > 0);
    if (buttons.length === 0) throw new Error(`no buttons in ${within}`);
    return buttons
      .filter((b) => {
        const r = b.getBoundingClientRect();
        return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest(line);
      })
      .map((b) => b.textContent);
  }, place, LINE);

async function clearOfMenuAndText(ctx, size, { room }) {
  const page = await withUnsavedWord(ctx, size);
  const atRest = await foot(page);
  await page.openDesk();
  await page.settled({ atLeast: 300 });
  assert.deepEqual(await covered(page, '#desk'), [], 'nothing in the menu is covered');
  assert.equal(await seen(page), room, room ? 'the message is still seen' : 'with no room above the menu, the message waits');
  await page.clickButton('Text', { within: '#desk' });
  await page.waitFor(() => document.querySelector('#text-sheet.open'), { message: 'Text open' });
  await page.settled({ atLeast: 300 });
  assert.deepEqual(await covered(page, '#text-sheet'), [], 'nothing in Text is covered');
  await page.key('Escape');
  await page.waitFor(() => !document.querySelector('#text-sheet.open, #desk'), { message: 'Text closed' });
  await page.settled({ atLeast: 300 });
  assert.ok(await seen(page), 'the message is seen again');
  assert.equal(await foot(page), atRest, 'and back in its place');
  await page.close();
}

export async function phoneTheMenuAndTextAreClearOfTheMessage(ctx) {
  await clearOfMenuAndText(ctx, { motion: true }, { room: true });
}
export async function smallPhoneTheMessageWaitsWhileTheMenuIsOpen(ctx) {
  await clearOfMenuAndText(ctx, { width: 375, height: 560, mobile: true }, { room: false });
}
export async function laptopTheMenuAndTextAreClearOfTheMessage(ctx) {
  await clearOfMenuAndText(ctx, { width: 1280, height: 800, mobile: false }, { room: true });
}
