/**
 * Option B of the native-feel proposal (src/app/drag-motion.ts), on a phone: the word sheet gives a little past its
 * large height and springs back, a pull down on the definition at its top pulls the sheet down, a scroll that is
 * not such a pull stays a scroll, and Vocabulary stays where it is on a pull down: only its Close closes it.
 */
import assert from 'node:assert/strict';

/** These tests were written for the settings that tests started with before 7 Dec 2026 (a tap changes the level; move-on and the bottom toolbar off), not a new reader's: see newPage in run.mjs. */
export const startsWithOldSettings = true;

export const knownDefects = {};

const wait = (page, ms) => page.evaluate((t) => new Promise((r) => setTimeout(r, t)), ms);

/** The sheet's box and handle, and whether it is at its large height; null when it is closed. */
const sheet = (page) =>
  page.evaluate(() => {
    const popup = window.__e2e.popup();
    if (!popup) return null;
    const handle = popup.querySelector('.hl-popup-handle');
    const body = popup.querySelector('.hl-popup-body').getBoundingClientRect();
    const r = popup.getBoundingClientRect();
    // A word's low sheet has no handle (Ane, 10 Dec): a finger takes it by its top edge.
    const grab = handle ? window.__e2e.rect(handle) : { x: r.left + r.width / 2, y: r.top + 10, width: 0, height: 0 };
    return { top: r.top, height: r.height, handle: grab, body: { x: body.left + body.width / 2, y: body.top + 30 }, large: handle?.getAttribute('aria-expanded') === 'true' };
  });

/** A finger down at (x, y), moved by `dy` in steps, and lifted unless `hold`. */
async function drag(page, x, y, dy, { steps = 16, hold = false } = {}) {
  await page.touch('touchStart', [{ x, y }]);
  for (let i = 1; i <= steps; i++) {
    await page.touch('touchMove', [{ x, y: y + (dy * i) / steps }]);
    await wait(page, 16);
  }
  if (hold) return;
  await wait(page, 150);
  await page.touch('touchEnd', []);
  await wait(page, 700);
}

async function openSheet(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  const word = await page.wordRect('casa', 0, { scroll: true });
  await page.longPress(word.x, word.y);
  await page.waitFor(() => window.__e2e.popup()?.textContent.includes('house'), { message: 'the sheet with "house"' });
  await wait(page, 400);
  return page;
}

/** Motion round 2 (9 Dec, 3B): a sheet is firm at its highest stop; a pull past it gives nothing. */
export async function theSheetIsFirmPastItsHighestStop(ctx) {
  const page = await openSheet(ctx);
  const first = await sheet(page);
  await drag(page, first.handle.x, first.handle.y, -500);
  const top = await sheet(page);

  await drag(page, top.handle.x, top.handle.y, -300, { hold: true });
  const pulled = await sheet(page);
  assert.ok(Math.abs(pulled.height - top.height) <= 1, `pulled past its highest stop, the sheet stays firm (${top.height} → ${pulled.height})`);
  await page.touch('touchEnd', []);
  await wait(page, 800);
  const back = await sheet(page);
  assert.ok(Math.abs(back.height - top.height) < 1, `let go, it is where it was (${back.height}, ${top.height})`);
}

export async function aPullDownOnTheDefinitionAtItsTopPullsTheSheetDown(ctx) {
  const page = await openSheet(ctx);
  const first = await sheet(page);
  assert.equal(await page.evaluate(() => window.__e2e.popup().querySelector('.hl-popup-body').scrollTop), 0, 'the definition starts at its top');
  await drag(page, first.body.x, first.body.y, 120, { hold: true });
  const pulled = await sheet(page);
  assert.ok(pulled.top > first.top + 60, `the sheet comes down with the finger (${first.top} → ${pulled.top})`);
  await page.touch('touchEnd', []);
  await wait(page, 800);
  const after = await sheet(page);
  assert.ok(after === null || Math.abs(after.top - first.top) < 1, 'let go, it either closes or springs back to its height');

  // From the default height, a long pull down closes it, as from the handle.
  const page2 = await openSheet(ctx);
  const second = await sheet(page2);
  await drag(page2, second.body.x, second.body.y, second.height * 0.7);
  await page2.waitFor(() => window.__e2e.popup() === null, { message: 'the sheet closed by a pull down on the definition' });
}

export async function aPullThatStartsUpwardsStaysAScroll(ctx) {
  const page = await openSheet(ctx);
  const first = await sheet(page);
  await page.touch('touchStart', [{ x: first.body.x, y: first.body.y + 40 }]);
  for (let i = 1; i <= 6; i++) {
    await page.touch('touchMove', [{ x: first.body.x, y: first.body.y + 40 - 4 * i }]);
    await wait(page, 16);
  }
  for (let i = 1; i <= 12; i++) {
    await page.touch('touchMove', [{ x: first.body.x, y: first.body.y + 16 + 10 * i }]);
    await wait(page, 16);
  }
  const during = await sheet(page);
  await page.touch('touchEnd', []);
  await wait(page, 500);
  assert.ok(Math.abs(during.top - first.top) < 1, `a move that began upwards does not move the sheet (${first.top} → ${during.top})`);
  assert.notEqual(await sheet(page), null, 'and the sheet stays open');
}

/**
 * Vocabulary closes only with its Close (Ane, 10 Dec: it closed when she meant to scroll up): a pull down on its list,
 * or on its title, neither moves nor closes it, and it has no handle.
 */
export async function vocabularyStaysOpenOnAPullDown(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await page.openPlace('Vocabulary');
  await page.waitFor(() => document.querySelector('#vocab-panel.open'), { message: 'Vocabulary open' });
  await wait(page, 400);
  const top = () => page.evaluate(() => document.querySelector('#vocab-panel').getBoundingClientRect().top);
  const before = await top();
  assert.equal(await page.evaluate(() => document.querySelector('#vocab-panel > .frame-handle')), null, 'no handle to swipe');
  for (const part of ['.vocab-scroll', '.vocab-header']) {
    const start = await page.evaluate((s) => {
      const r = document.querySelector(`#vocab-panel ${s}`).getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + Math.min(40, r.height / 2) };
    }, part);
    await drag(page, start.x, start.y, 60, { hold: true });
    assert.ok(Math.abs((await top()) - before) < 1, `${part}: the panel does not come down with the finger`);
    await page.touch('touchEnd', []);
    await drag(page, start.x, start.y, 200);
    assert.ok(await page.evaluate(() => document.querySelector('#vocab-panel.open') !== null), `${part}: a long pull down does not close it`);
  }
}

export async function settingsLightensThePageBehindAsItIsSwipedDown(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await page.openPlace('Settings');
  await page.waitFor(() => document.querySelector('.modal[open]'), { message: 'Settings open' });
  await wait(page, 400);
  const shade = () => page.evaluate(() => Number(getComputedStyle(document.querySelector('.modal[open]'), '::backdrop').opacity));
  assert.equal(await shade(), 1, 'the page behind is dimmed');
  const start = await page.evaluate(() => {
    const r = document.querySelector('.modal[open] .modal-header').getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  // From the title: a pull on a body that scrolls is a scroll (Ane, 10 Dec).
  await drag(page, start.x, start.y, 200, { hold: true });
  const during = await shade();
  assert.ok(during < 1, `swiped down, the page behind is less dimmed (${during})`);
  await page.touch('touchEnd', []);
  await page.waitFor(() => !document.querySelector('.modal[open]'), { message: 'Settings closed by the swipe' });
}
