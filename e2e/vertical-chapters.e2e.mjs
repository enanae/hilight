/**
 * Turning pages from one chapter into the next in vertical Japanese (src/reader/reader.ts, pageForward and pageBack):
 * past the last page comes the next chapter's first page, and back from there the page where the chapter before ends its text.
 */
import assert from 'node:assert/strict';

const LAPTOP = { width: 1280, height: 800, mobile: false };

/** The most presses of Space the short first chapter needs. */
const MOST_PAGES = 20;

const chapterOnScreen = (page) => page.evaluate(() => window.__e2e.root().querySelector('.book-content h2').textContent);
const offset = (page) => page.evaluate(() => window.__e2e.scroller().scrollLeft);
const lastWordOnScreen = (page) => page.evaluate(() => window.__e2e.inView(window.__e2e.words().at(-1), true));

async function turn(page, key, options) {
  await page.key(key, options);
  await page.settled();
}

export async function pagesTurnIntoTheNextChapterAndBack(ctx) {
  const page = await ctx.newPage(LAPTOP);
  await page.goto(ctx.appUrl);
  await page.evaluate(() => localStorage.setItem('hilight-analysers', JSON.stringify({ ja: 'no' })));
  await page.openBook(ctx.books.japaneseChapters);
  await page.waitFor(() => 'pages' in window.__e2e.scroller().dataset, { message: 'the page turns whole pages' });
  await page.evaluate(() => document.fonts.ready.then(() => true));
  await page.settled();
  assert.match(await chapterOnScreen(page), /第一章/);

  let pages = 0;
  while (pages < MOST_PAGES && /第一章/.test(await chapterOnScreen(page))) {
    await turn(page, ' ');
    pages++;
  }
  assert.ok(pages > 2, `the first chapter was read through its pages (${pages})`);
  assert.match(await chapterOnScreen(page), /第二章/, 'Space past the last page opened the next chapter');
  assert.equal(await offset(page), 0, 'the next chapter opened at its first page');

  await turn(page, ' ', { shift: true });
  assert.match(await chapterOnScreen(page), /第一章/, 'Shift and Space went back to the chapter before');
  assert.ok(await lastWordOnScreen(page), "on the page that holds the chapter's last word");
}
