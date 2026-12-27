/**
 * Turning pages from one chapter into the next in vertical Japanese (src/reader/reader.ts, pageForward and pageBack):
 * past the last page comes the next chapter's first page, and back from there the page where the chapter before ends its text.
 */
import assert from 'node:assert/strict';

const LAPTOP = { width: 1280, height: 800, mobile: false };
const PHONE = { width: 390, height: 844, mobile: true };

/** The most presses of Space the short first chapter needs. */
const MOST_PAGES = 20;

const chapterOnScreen = (page) => page.evaluate(() => window.__e2e.root().querySelector('.book-content h2').textContent);
const offset = (page) => page.evaluate(() => window.__e2e.scroller().scrollLeft);
const lastWordOnScreen = (page) => page.evaluate(() => window.__e2e.inView(window.__e2e.words().at(-1), true));

async function turn(page, key, options) {
  await page.key(key, options);
  await page.settled();
}

/** Open `book` in vertical Japanese; with `closedEnds`, on a device that has seen a chapter's end, where they are drawn closed. */
async function openVerticalBook(ctx, size, { book = ctx.books.japaneseChapters, closedEnds = false } = {}) {
  const page = await ctx.newPage(size);
  await page.goto(ctx.appUrl);
  await page.evaluate(() => localStorage.setItem('hilight-analysers', JSON.stringify({ ja: 'no' })));
  if (closedEnds) await page.evaluate(() => localStorage.setItem('hilight-chapter-end-seen', 'an earlier chapter'));
  await page.openBook(book);
  await page.waitFor(() => 'pages' in window.__e2e.scroller().dataset, { message: 'the page turns whole pages' });
  await page.evaluate(() => document.fonts.ready.then(() => true));
  await page.settled();
  return page;
}

/** What stands at the end of the chapter: how much of its width shows on the page, in px, and its whole width. */
const chapterEnd = (page) =>
  page.evaluate(() => {
    const scroller = window.__e2e.scroller();
    const screen = scroller.getBoundingClientRect();
    const hidden = (side) => parseFloat(getComputedStyle(scroller).getPropertyValue(`--hl-page-hide-${side}`)) || 0;
    const end = window.__e2e.root().querySelector('.hl-chapter-end').getBoundingClientRect();
    const shown = Math.min(end.right, screen.right - hidden('right')) - Math.max(end.left, screen.left + hidden('left'));
    return { shown: Math.max(0, Math.round(shown)), whole: Math.round(end.width) };
  });

export async function pagesTurnIntoTheNextChapterAndBack(ctx) {
  const page = await openVerticalBook(ctx, LAPTOP);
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

/**
 * The page before the card at the chapter's end showed a strip of the card's colour at its left edge (25 Dec 2026), and
 * a closed end was cut on every page that showed it (27 Dec 2026).
 */
async function theEndIsShownWholeOrNotAtAll(ctx, size, options) {
  const page = await openVerticalBook(ctx, size, options);
  let whole = 0;
  for (let pages = 0; pages < MOST_PAGES && /第一章/.test(await chapterOnScreen(page)); pages++) {
    const end = await chapterEnd(page);
    // Edges are rounded to whole pixels.
    if (end.shown >= end.whole - 1) whole++;
    else assert.ok(end.shown <= 1, `page ${pages + 1} shows ${end.shown} of the ${end.whole} px of the chapter's end`);
    await turn(page, ' ');
  }
  assert.equal(whole, 1, "one page shows the chapter's end");
  await page.close();
}

export async function theEndCardHasItsOwnPageOnALaptop(ctx) {
  await theEndIsShownWholeOrNotAtAll(ctx, LAPTOP);
}

export async function theEndCardHasItsOwnPageOnAPhone(ctx) {
  await theEndIsShownWholeOrNotAtAll(ctx, PHONE);
}

export async function theClosedEndHasItsOwnPageOnALaptop(ctx) {
  await theEndIsShownWholeOrNotAtAll(ctx, LAPTOP, { closedEnds: true });
}

export async function theClosedEndHasItsOwnPageOnAPhone(ctx) {
  await theEndIsShownWholeOrNotAtAll(ctx, PHONE, { closedEnds: true });
}

/** The end is drawn after the text: the first page, cut before that, already showed part of it. */
export async function theClosedEndOfAOnePageChapterHasItsOwnPage(ctx) {
  await theEndIsShownWholeOrNotAtAll(ctx, LAPTOP, { book: ctx.books.japaneseShort, closedEnds: true });
}
