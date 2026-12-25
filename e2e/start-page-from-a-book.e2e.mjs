/** The start page opened from a book opens at its top. */
import assert from 'node:assert/strict';

export const knownDefects = {};

const PHONE = {};

/** R17 S16: the shelf's Start page opens the start page at its top, not half way down. */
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
  await page.settled();
  const where = await page.evaluate(() => {
    const scrollers = [document.scrollingElement, ...document.querySelectorAll('.upload-area, .upload-area *, .main-area')].filter((e) => e && e.scrollHeight > e.clientHeight + 1);
    return scrollers.map((e) => `${e.className || e.tagName}:${Math.round(e.scrollTop)}`);
  });
  assert.ok(where.every((w) => w.endsWith(':0')), `the start page at its top: ${where.join(', ')}`);
  await page.close();
}
