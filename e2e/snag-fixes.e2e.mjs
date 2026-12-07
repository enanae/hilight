/**
 * Small snags from the walkthroughs, fixed at the cause (snag audit, root causes RC11, RC12, RC13, RC16).
 */
import assert from 'node:assert/strict';
import { openSettingsAt } from './lib/settings.mjs';

export const knownDefects = {};

const PHONE = {};

/** A screenshot for checking by eye, when E2E_SHOTS names a folder. */
const shot = (page, name) => (process.env.E2E_SHOTS ? page.screenshot(`${process.env.E2E_SHOTS}/${name}.png`) : null);

async function openTestBook(ctx, size = PHONE) {
  const page = await ctx.newPage(size);
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  return page;
}

/** R16 S1: a word given a level while trying Taps in Settings is a real change, so it is said there, with Undo. */
export async function phoneALevelSetWhileTryingTapsIsSaid(ctx) {
  const page = await openTestBook(ctx);
  await openSettingsAt(page, 'try', 'taps');
  // The card's text is set in a shadow root, as the book's is.
  const WORDS = `[...(document.querySelector('.book-card-text > div')?.shadowRoot?.querySelectorAll('.hl-word[data-word]') ?? [])]`;
  await page.waitFor(`${WORDS}.length > 0`, { message: "the card's words" });
  const target = await page.evaluate(() => {
    const word = [...document.querySelector('.book-card-text > div').shadowRoot.querySelectorAll('.hl-word[data-word]')].find((w) => w.dataset.level === '0' && w.getBoundingClientRect().height > 0);
    const box = word.getBoundingClientRect();
    return { word: word.dataset.word, x: box.left + box.width / 2, y: box.top + box.height / 2 };
  });
  // Taps set to "Marks it": a tap on an unknown word makes it Learning.
  await page.click(target.x, target.y);
  await page.waitFor(() => /is now Learning/.test(document.querySelector('.book-card-said')?.textContent ?? ''), { message: 'the change said on the card' });
  const level = (w) => page.evaluate((word) => document.querySelector('.book-card-text > div').shadowRoot.querySelector(`[data-word="${word}"]`)?.dataset.level, w);
  assert.equal(await level(target.word), '1', 'the word is Learning');
  await shot(page, 'try-taps-said');
  await page.clickButton('Undo', { within: '.book-card-said' });
  await page.waitFor((word) => document.querySelector('.book-card-text > div').shadowRoot.querySelector(`[data-word="${word}"]`)?.dataset.level === '0', { message: 'Undo puts the word back' }, target.word);
  await page.close();
}

/** R17 S16: More books opens the start page at its top, not half way down. */
export async function phoneMoreBooksOpensTheStartPageAtItsTop(ctx) {
  const page = await ctx.newPage(PHONE);
  await page.goto(ctx.appUrl);
  // The reader had scrolled down the start page to the books before opening one.
  await page.evaluate(() => {
    const area = document.querySelector('.upload-area');
    area.scrollTop = area.scrollHeight;
    document.scrollingElement.scrollTop = document.scrollingElement.scrollHeight;
  });
  await page.openBook(ctx.books.spanish);
  await page.moreBooks();
  await page.waitFor(() => document.querySelector('.upload-area:not(.hidden)'), { message: 'the start page' });
  await new Promise((done) => setTimeout(done, 400));
  const where = await page.evaluate(() => {
    const scrollers = [document.scrollingElement, ...document.querySelectorAll('.upload-area, .upload-area *, .main-area')].filter((e) => e && e.scrollHeight > e.clientHeight + 1);
    return scrollers.map((e) => `${e.className || e.tagName}:${Math.round(e.scrollTop)}`);
  });
  assert.ok(where.every((w) => w.endsWith(':0')), `the start page at its top: ${where.join(', ')}`);
  await page.close();
}
