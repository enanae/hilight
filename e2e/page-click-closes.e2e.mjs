/**
 * On a computer, a click on the book's page closes Settings and the other places a reader only looks at, and does
 * nothing else (src/app/page-click-closes.ts; Ane, 27 Dec 2026).
 */
import assert from 'node:assert/strict';

const LAPTOP = { width: 1280, height: 800, mobile: false };
const CLOSED_BY_THE_PAGE = ['Settings', 'Help', 'Reading log', 'Backups'];
const KEPT_OPEN = ['Contents', 'Vocabulary', 'Practice', 'Sort words'];
const WORD = 'ventana';

export const knownDefects = {};

async function openBook(ctx) {
  const page = await ctx.newPage(LAPTOP);
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await page.settled();
  return page;
}

/** Whether a place stands beside the book: the footline's button is then its Close, as it is for the menu itself. */
const placeOpen = () => document.querySelector('#desk') === null && document.querySelector('#btn-desk')?.getAttribute('aria-label') === 'Close';

async function openBeside(page, name) {
  await page.openPlace(name);
  await page.waitFor(placeOpen, { message: `${name} beside the book` });
  await page.settled({ atLeast: 700 });
}

const pageState = (page) => page.evaluate((word) => ({ level: window.__e2e.words(word)[0].dataset.level, card: window.__e2e.popup() !== null, top: window.__e2e.scroller().scrollTop }), WORD);

async function clickWord(page) {
  const { x, y } = await page.wordRect(WORD);
  await page.click(x, y);
  await page.settled({ atLeast: 500 });
}

export async function aClickOnAWordOnlyClosesThePlace(ctx) {
  const page = await openBook(ctx);
  for (const name of CLOSED_BY_THE_PAGE) {
    await openBeside(page, name);
    const before = await pageState(page);
    await clickWord(page);
    assert.equal(await page.evaluate(placeOpen), false, `${name} closed`);
    assert.deepEqual(await pageState(page), before, `the click that closed ${name} did nothing to the page`);
  }
  const before = await pageState(page);
  await clickWord(page);
  assert.notDeepEqual(await pageState(page), before, 'the next click is for the word again');
}

export async function aClickBesideTheTextOnlyClosesSettings(ctx) {
  const page = await openBook(ctx);
  // Down the book, so that a click at the left has a page to turn back to.
  await page.evaluate(() => (window.__e2e.scroller().scrollTop = 1500));
  await page.settled();
  const side = await page.evaluate(() => {
    const view = window.__e2e.scroller().getBoundingClientRect();
    const x = window.__e2e.root().querySelector('#hilight-book').getBoundingClientRect().left + 6;
    const words = window.__e2e.words().map((word) => word.getBoundingClientRect());
    const isClear = (y) => words.every((r) => r.left > x + 40 || r.bottom < y - 20 || r.top > y + 20);
    for (let y = view.top + 20; y < view.bottom - 20; y += 10) if (isClear(y)) return { x, y };
    return null;
  });
  assert.ok(side, 'a place beside the text with no words is on screen');
  await openBeside(page, 'Settings');
  const before = await pageState(page);
  await page.click(side.x, side.y);
  await page.settled({ atLeast: 500 });
  assert.equal(await page.evaluate(placeOpen), false, 'Settings closed');
  assert.deepEqual(await pageState(page), before, 'and no page was turned');
  await page.click(side.x, side.y);
  await page.settled({ atLeast: 500 });
  assert.notEqual((await pageState(page)).top, before.top, 'the next click there turns the page');
}

export async function aClickInsideSettingsKeepsItOpen(ctx) {
  const page = await openBook(ctx);
  await openBeside(page, 'Settings');
  await page.clickButton('Data', { within: '.modal.settings-book' });
  await page.settled();
  assert.ok(await page.evaluate(() => document.querySelector('.settings-book [data-page="data"]') !== null), 'the Data page of Settings is open');
}

export async function placesUsedWithThePageStayOpen(ctx) {
  for (const name of KEPT_OPEN) {
    const page = await openBook(ctx);
    await openBeside(page, name);
    await clickWord(page);
    assert.ok(await page.evaluate(placeOpen), `${name} stays open`);
    await page.close();
  }
}
