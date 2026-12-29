/** The line about to go under the page's top bar: never left cut or half pale once the page stands still, and never the word Next starts at. */
import assert from 'node:assert/strict';

export const knownDefects = {};

/** Scroll until this share of the first whole line is over the edge of the bar, and let the page come to rest. */
async function cutTheTopLine(page, share) {
  await page.evaluate((share) => {
    const scroller = window.__e2e.scroller();
    const edge = scroller.getBoundingClientRect().top;
    const box = [...window.__e2e.root().querySelectorAll('.hl-word')].map((word) => word.getBoundingClientRect()).find(({ top }) => top > edge + 2);
    scroller.scrollTop += box.top - edge + box.height * share;
  }, share);
  await page.settled({ atLeast: 500 });
}

/** The strips over the text: how dark, and how far under the edge of the bar the lowest one reaches. */
const strips = (page) =>
  page.evaluate(() => {
    const edge = window.__e2e.scroller().getBoundingClientRect().top;
    return [...document.querySelectorAll('.pale-line')].map((strip) => ({ opacity: getComputedStyle(strip).opacity, under: strip.getBoundingClientRect().bottom - edge }));
  });

async function theTopLineIsWholeOrGone(ctx, size) {
  const page = await ctx.newPage(size);
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await page.waitForBook();
  await page.evaluate(() => (window.__e2e.scroller().scrollTop = 300));
  await page.settled({ atLeast: 500 });

  await cutTheTopLine(page, -0.1);
  const overTheLine = (await strips(page)).filter(({ under }) => under > 10);
  assert.ok(overTheLine.every(({ opacity }) => opacity === '0'), `a line that is not cut is dark at rest (${JSON.stringify(overTheLine)})`);

  await cutTheTopLine(page, 0.3);
  const [gone] = await strips(page);
  assert.equal(gone.opacity, '1', 'a line that is cut is gone');
  assert.ok(gone.under > 5, `all that is left of it is hidden (${gone.under} px)`);

  await page.key('ArrowRight');
  await page.waitFor(() => window.__e2e.popup(), { message: 'a word open' });
  const top = await page.evaluate(() => window.__e2e.openWord().getBoundingClientRect().top - window.__e2e.scroller().getBoundingClientRect().top);
  assert.ok(top > gone.under - 5, `Next starts at a word the reader sees (${top} px under the bar)`);
  await page.close();
}

export async function phoneTheTopLineIsWholeOrGone(ctx) {
  await theTopLineIsWholeOrGone(ctx, { width: 393, height: 740, mobile: true });
}

export async function laptopTheTopLineIsWholeOrGone(ctx) {
  await theTopLineIsWholeOrGone(ctx, { width: 1280, height: 800 });
}
