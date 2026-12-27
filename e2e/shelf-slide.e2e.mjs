/**
 * Opening the shelf of books (the book's name at the top): the page's card slides down to show the books under it,
 * and slides back up when it closes (Ane, 15 Dec: "it should look like the text card is sliding down to reveal the
 * books, not like it just jumps down"). Watched frame by frame: the card passes through the heights in between.
 */
import assert from 'node:assert/strict';

/**
 * The page card's offset (its transform's y) in each frame for `ms`, and whether the card's top edge showed in that
 * frame: the point just under it is the card's, not the shelf's drawn over it.
 */
const framesOf = (page, ms) =>
  page.evaluate(
    (ms) =>
      new Promise((resolve) => {
        const area = document.querySelector('.reader-content-area');
        const seen = [];
        seen.covered = 0;
        const start = performance.now();
        const step = (now) => {
          seen.push(Math.round(new DOMMatrixReadOnly(getComputedStyle(area).transform).m42));
          const top = area.getBoundingClientRect().top;
          const under = document.elementFromPoint(innerWidth / 2, top + 4);
          if (under && !area.contains(under)) seen.covered++;
          if (now - start < ms) requestAnimationFrame(step);
          else resolve({ ys: seen, covered: seen.covered });
        };
        requestAnimationFrame(step);
      }),
    ms,
  );

export async function shelfSlidesThePageDown(ctx) {
  const page = await ctx.newPage({ motion: true });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await page.settled({ atLeast: 300 });
  const watching = framesOf(page, 600);
  const name = await page.evaluate(() => {
    const r = document.querySelector('.running-head-title').getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  await page.click(name.x, name.y);
  const { ys: opening, covered } = await watching;
  assert.equal(covered, 0, 'the books never cover the top of the card: they show above it as it slides');
  const end = opening.at(-1);
  assert.ok(end > 40, `the page moved down by the shelf (${opening.join(' ')})`);
  const between = opening.filter((y) => y > 2 && y < end - 2);
  assert.ok(between.length >= 3, `the page slid down through the heights in between, not in one jump (${opening.join(' ')})`);
  const closing = framesOf(page, 600);
  await page.click(name.x, name.y);
  const { ys: back } = await closing;
  assert.equal(back.at(-1), 0, 'the page back in its place');
  assert.ok(back.filter((y) => y > 2 && y < end - 2).length >= 3, `the page slid back up (${back.join(' ')})`);
}

/** The places that lie on the page's card on a laptop, by their name in the menu, with their card. */
const PLACES_ON_THE_PAGE = [
  ['Vocabulary', '#vocab-panel.open'],
  ['Contents', '#toc-panel.open'],
  ['Practice', '.modal.frame-column[open]'],
  ['Sort words', '.modal.frame-column[open]'],
  ['Reading log', '.modal.frame-column[open]'],
  ['Settings', '.modal.frame-column[open]'],
  ['Help', '.modal.frame-column[open]'],
];

/** How far the card's top is under the page's top, in each frame for 600 ms. */
const gapsWhile = (page, card) =>
  page.evaluate(
    (selector) =>
      new Promise((resolve) => {
        const area = document.querySelector('.reader-content-area');
        const place = document.querySelector(selector);
        const gaps = [];
        const start = performance.now();
        const step = (now) => {
          gaps.push(Math.round(place.getBoundingClientRect().top - area.getBoundingClientRect().top));
          if (now - start < 600) requestAnimationFrame(step);
          else resolve(gaps);
        };
        requestAnimationFrame(step);
      }),
    card,
  );

/**
 * On a laptop, a place lies on the page's card as a card of its own: when the shelf opens, it slides down with the
 * page, its top always the same 12 px under the page's top, instead of being cut off at that edge (Ane, 18 Dec). Every
 * place, not only Vocabulary and Contents: Settings, Help, Practice, Sort words and the Reading log were still cut off
 * (25 Dec).
 */
export async function aPlaceOnThePageSlidesDownWithIt(ctx) {
  const page = await ctx.newPage({ width: 1280, height: 800, mobile: false, motion: true });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await page.settled({ atLeast: 300 });
  for (const [name, card] of PLACES_ON_THE_PAGE) {
    await page.openPlace(name);
    await page.waitFor((selector) => document.querySelector(selector), { message: `${name} open` }, card);
    await page.settled({ atLeast: 600 });
    const bookName = await page.evaluate(() => {
      const r = document.querySelector('.running-head-title').getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    });

    const opening = gapsWhile(page, card);
    await page.click(bookName.x, bookName.y);
    const down = await opening;
    assert.ok(Math.max(...down) - Math.min(...down) <= 2, `${name} keeps its place on the page's card in every frame (top under the page's top: ${down.join(' ')})`);
    const topShows = await page.evaluate((selector) => {
      const place = document.querySelector(selector);
      const { left, top, width } = place.getBoundingClientRect();
      return place.contains(document.elementFromPoint(left + width / 2, top + 4));
    }, card);
    assert.ok(topShows, `the top of ${name} shows, not the shelf over it`);

    const closing = gapsWhile(page, card);
    await page.click(bookName.x, bookName.y);
    const back = await closing;
    assert.ok(Math.max(...back) - Math.min(...back) <= 2, `${name} slides back up with the page (${back.join(' ')})`);
  }
}
