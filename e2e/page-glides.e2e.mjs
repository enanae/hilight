/**
 * The movements a reader sees follow on from one another (style guide 2.13; Ane, 29 Dec 2026: "does it jump or does it
 * move upwards like as if moving a physical page?"): the page the app scrolls, the word panel's top edge beside it, a
 * sheet pulled up, and a card swiped away.
 */
import assert from 'node:assert/strict';

const PHONE = { width: 375, height: 812, mobile: true, motion: true };
const LAPTOP = { width: 1280, height: 800, mobile: false, motion: true };
/** Its chapters are longer than a screen, and so are its Contents. */
const LONG_BOOK = new URL('../public/starters/de.epub', import.meta.url).pathname;
/** More than this in one frame, in px, is seen as a jump: a glide of 0.8 of a screen takes no larger steps. */
const JUMP = 90;
const pause = (ms) => new Promise((done) => setTimeout(done, ms));

async function openBook(ctx, size) {
  const page = await ctx.newPage(size);
  await page.goto(ctx.appUrl);
  await page.openBook(LONG_BOOK, { timeout: 60_000 });
  await page.settled({ atLeast: 800 });
  await page.openPlace('Contents');
  await page.settled({ atLeast: 400 });
  await page.evaluate(() => [...document.querySelectorAll('#toc-panel li')].filter((row) => row.textContent.includes('Simbegwire')).at(-1).scrollIntoView({ block: 'center' }));
  await page.settled({ atLeast: 200 });
  await page.goToChapter('Simbegwire');
  await page.settled({ atLeast: 800 });
  return page;
}

/** What `read` (run in the page) says after every frame drawn during `action` and a second after it. */
async function frames(page, read, action) {
  await page.evaluate(`(() => { const read = ${read}; const seen = (window.__seen = []); const look = () => { if (window.__seen !== seen) return; seen.push(read()); requestAnimationFrame(() => setTimeout(look)); }; look(); })()`);
  await action();
  await pause(1000);
  return page.evaluate(() => { const seen = window.__seen; window.__seen = null; return seen; });
}
const steps = (values) => values.slice(1).map((value, i) => Math.abs(value - values[i]));

export async function laptopNextWordOutOfSightGlidesIntoSight(ctx) {
  const page = await openBook(ctx, LAPTOP);
  const at = await page.evaluate(() => {
    const words = window.__e2e.words();
    const low = words.filter((word) => { const { top, bottom } = word.getBoundingClientRect(); return top > 200 && bottom < innerHeight - 60; }).at(-1);
    return window.__e2e.rect(low);
  });
  await page.rightClick(at.x, at.y);
  await page.settled({ atLeast: 300 });
  const seen = await frames(page, '() => window.__e2e.scroller().scrollTop', async () => {
    for (let i = 0; i < 25; i++) await page.key('n');
  });
  assert.ok(seen.at(-1) - seen[0] > 100, `the page has moved (${seen[0]} to ${seen.at(-1)})`);
  assert.ok(Math.max(...steps(seen)) < JUMP, `with no jump (largest step ${Math.max(...steps(seen))} px)`);
}

export async function phoneSheetGrowsWithTheFinger(ctx) {
  const page = await openBook(ctx, PHONE);
  await page.openPlace('Contents');
  await page.settled({ atLeast: 500 });
  const title = await page.evaluate(() => window.__e2e.rect(document.querySelector('#toc-panel .frame-head')));
  const titleAt = '() => document.querySelector("#toc-panel .frame-head").getBoundingClientRect().top';
  const pull = (by) => async () => {
    const from = await page.evaluate(() => window.__e2e.rect(document.querySelector('#toc-panel .frame-head')));
    await page.touch('touchStart', [{ x: 100, y: from.y }]);
    for (let i = 1; i <= 12; i++) {
      await pause(16);
      await page.touch('touchMove', [{ x: 100, y: from.y + (by * i) / 12 }]);
    }
    await page.touch('touchEnd', []);
  };
  const up = await frames(page, titleAt, pull(-120));
  assert.ok(up.at(-1) < 30, `pulled up, it is a page (its title at ${up.at(-1)})`);
  assert.ok(Math.max(...steps(up)) < JUMP, `with no jump (largest step ${Math.max(...steps(up))} px)`);
  const down = await frames(page, titleAt, pull(120));
  assert.ok(Math.abs(down.at(-1) - title.top) <= 1, 'pulled down, it is as tall as before');
  assert.ok(Math.max(...steps(down)) < JUMP, `with no jump (largest step ${Math.max(...steps(down))} px)`);
  const little = await frames(page, titleAt, pull(-30));
  assert.ok(Math.abs(little.at(-1) - title.top) <= 1, 'pulled up a little, it goes back');
}

export async function phonePanelEdgeGoesWithItsWords(ctx) {
  const page = await openBook(ctx, PHONE);
  const at = await page.evaluate(() => window.__e2e.rect(window.__e2e.words().find((word) => word.getBoundingClientRect().top > 250)));
  await page.click(at.x, at.y);
  await page.settled({ atLeast: 600 });
  // What the panel shows of its top edge: its own while it rests, its paper's while it moves.
  const edgeAndButton = `() => { const panel = document.querySelector('.hl-popup[role=dialog]'); const moved = getComputedStyle(panel, '::before').transform; return [panel.getBoundingClientRect().top + (moved === 'none' ? 0 : new DOMMatrix(moved).m42), panel.querySelector('.panel-nav-next').getBoundingClientRect().top]; }`;
  const seen = await frames(page, edgeAndButton, () =>
    page.evaluate(() => document.querySelector('.word-panel-low-line').insertAdjacentHTML('beforeend', '<div id="more" style="height: 120px"></div>')));
  const edge = seen.map(([top]) => top);
  assert.ok(edge[0] - edge.at(-1) > 40, `the panel has grown (${edge[0]} to ${edge.at(-1)})`);
  assert.ok(Math.max(...steps(edge)) < 25, `with no jump (largest step ${Math.max(...steps(edge))} px)`);
  assert.equal(new Set(seen.map(([, button]) => Math.round(button))).size, 1, 'the buttons stay where they are');
}
