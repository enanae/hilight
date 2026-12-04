/**
 * "Next chapter" follows the book's contents, not its files (bug check, 4 Dec): in a book that keeps several
 * chapters in one file, Next goes to the next chapter in that file, and Contents marks nothing skipped as read.
 */
import assert from 'node:assert/strict';

const POTTER = new URL('../public/starters/en.epub', import.meta.url).pathname;

export async function nextChapterGoesToTheNextContentsEntryInTheSameFile(ctx) {
  const page = await ctx.newPage({ width: 390, height: 844 });
  await page.goto(ctx.appUrl);
  await page.evaluate(() => localStorage.setItem('hilight-fetch-ahead', 'off'));
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(POTTER);
  const where = () => page.evaluate(() => ({ chapter: document.querySelector('.footline-chapter')?.textContent ?? '', place: document.querySelector('.footline-place')?.textContent ?? '' }));
  // At the top of the first file, where "Next chapter" is.
  await page.waitFor(() => !window.__e2e.busy(), { message: 'the book open' });
  await page.evaluate(() => (window.__e2e.scroller().scrollTop = 0));
  await new Promise((r) => setTimeout(r, 400));
  const before = await where();
  await new Promise((r) => setTimeout(r, 400));
  await page.evaluate(() => window.__e2e.root().querySelector('.hl-start-next').click());
  await new Promise((r) => setTimeout(r, 800));
  const after = await where();
  const percent = Number(/(\d+)%/.exec(after.place)?.[1] ?? NaN);
  assert.notEqual(after.chapter, before.chapter, `a new chapter (${JSON.stringify(after)})`);
  assert.ok(percent < 30, `the next story, not one far into the book (${JSON.stringify(after)})`);
  await page.close();
}
