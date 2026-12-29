/**
 * The movements a reader sees follow on from one another (style guide 2.13; Ane, 29 Dec 2026: "does it jump or does it
 * move upwards like as if moving a physical page?"): the page the app scrolls, the word panel's top edge beside it, a
 * sheet pulled up, and a card swiped away.
 */
import assert from 'node:assert/strict';
import { frames, LAPTOP, largestStep, openBook, pause, PHONE } from './lib/drawn-frames.mjs';

/** The most, in px, that the short glides and the sheet here move in one frame. A glide from two screens away takes larger steps. */
const JUMP = 90;

export async function laptopNextWordOutOfSightGlidesIntoSight(ctx) {
  const page = await openBook(ctx, LAPTOP);
  const at = await page.evaluate(() => {
    const words = window.__e2e.words();
    const low = words.filter((word) => { const { top, bottom } = word.getBoundingClientRect(); return top > 200 && bottom < innerHeight - 60; }).at(-1);
    return window.__e2e.rect(low);
  });
  await page.rightClick(at.x, at.y);
  await page.settled({ atLeast: 300 });
  const { seen, at: times } = await frames(page, '() => window.__e2e.scroller().scrollTop', async () => {
    for (let i = 0; i < 25; i++) await page.key('n');
  });
  assert.ok(seen.at(-1) - seen[0] > 100, `the page has moved (${seen[0]} to ${seen.at(-1)})`);
  assert.ok(largestStep(seen, times) < JUMP, `with no jump (largest step ${largestStep(seen, times)} px)`);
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
  const { seen: up, at: upTimes } = await frames(page, titleAt, pull(-120));
  assert.ok(up.at(-1) < 30, `pulled up, it is a page (its title at ${up.at(-1)})`);
  assert.ok(largestStep(up, upTimes) < JUMP, `with no jump (largest step ${largestStep(up, upTimes)} px)`);
  const { seen: down, at: downTimes } = await frames(page, titleAt, pull(120));
  assert.ok(Math.abs(down.at(-1) - title.top) <= 1, 'pulled down, it is as tall as before');
  assert.ok(largestStep(down, downTimes) < JUMP, `with no jump (largest step ${largestStep(down, downTimes)} px)`);
  const { seen: little } = await frames(page, titleAt, pull(-30));
  assert.ok(Math.abs(little.at(-1) - title.top) <= 1, 'pulled up a little, it goes back');
}

export async function phonePanelEdgeGoesWithItsWords(ctx) {
  const page = await openBook(ctx, PHONE);
  const at = await page.evaluate(() => window.__e2e.rect(window.__e2e.words().find((word) => word.getBoundingClientRect().top > 250)));
  await page.click(at.x, at.y);
  await page.settled({ atLeast: 600 });
  // What the panel shows of its top edge: its own while it rests, its paper's while it moves.
  const edgeAndButton = `() => { const panel = document.querySelector('.hl-popup[role=dialog]'); const moved = getComputedStyle(panel, '::before').transform; return [panel.getBoundingClientRect().top + (moved === 'none' ? 0 : new DOMMatrix(moved).m42), panel.querySelector('.panel-nav-next').getBoundingClientRect().top]; }`;
  const { seen, at: times } = await frames(page, edgeAndButton, () =>
    // Put in as a frame begins: put in after one, it would be read before the app has been told of it and before it is drawn.
    page.evaluate(() => requestAnimationFrame(() => document.querySelector('.word-panel-low-line').insertAdjacentHTML('beforeend', '<div id="more" style="height: 120px"></div>'))));
  const edge = seen.map(([top]) => top);
  assert.ok(edge[0] - edge.at(-1) > 40, `the panel has grown (${edge[0]} to ${edge.at(-1)})`);
  assert.ok(largestStep(edge, times) < 25, `with no jump (largest step ${largestStep(edge, times)} px)`);
  assert.equal(new Set(seen.map(([, button]) => Math.round(button))).size, 1, 'the buttons stay where they are');
  // Until the edge is up, the last lines of the definition are behind the buttons (Ane, 29 Dec 2026: "still quite glitchy").
  const began = times[edge.findIndex((top) => Math.abs(top - edge[0]) > 1) - 1];
  const late = edge.filter((_, i) => times[i] > began + 260).map((top) => Math.abs(top - edge.at(-1)));
  assert.ok(Math.max(...late) < 5, `the definition can be read at once (${Math.max(...late)} px left after a quarter of a second)`);
}

/** What a button opens on a panel of the reader's own comes up with the edge, under the word's line and never behind it. */
export async function phoneOwnPanelGoesWithItsEdge(ctx) {
  const as = (look, ...ids) => ids.map((id) => ({ id, look }));
  const own = { letters: 2, line: as('line', 'word', 'definition'), shown: [], rows: [as('name', 'more'), as('name', 'levels'), as('name', 'previous', 'next', 'close')], more: { line: [], shown: ['definitions'], rows: [as('name', 'lists', 'fix')] } };
  const page = await openBook(ctx, PHONE, `localStorage.setItem('hilight-word-panel', ${JSON.stringify(JSON.stringify({ all: { now: own } }))})`);
  const at = await page.evaluate(() => window.__e2e.rect(window.__e2e.words().find((word) => word.getBoundingClientRect().top > 250)));
  await page.click(at.x, at.y);
  await page.settled({ atLeast: 600 });
  const look = `() => { const panel = document.querySelector('.hl-popup[role=dialog]'); const moved = getComputedStyle(panel, '::before').transform; const edge = panel.getBoundingClientRect().top + (moved === 'none' ? 0 : new DOMMatrix(moved).m42); const top = (one) => panel.querySelector(one)?.getBoundingClientRect().top ?? null; return { edge, line: top('.word-panel-low-line') - edge, more: top('.own-panel-more') === null ? null : top('.own-panel-more') - edge, button: Math.round(top('.panel-nav-next')) }; }`;
  const { seen } = await frames(page, look, () => page.clickButton('More about this word', { within: '.hl-popup' }));
  const edge = seen.map((one) => one.edge);
  assert.ok(edge[0] - edge.at(-1) > 40, `the panel has grown (${edge[0]} to ${edge.at(-1)})`);
  assert.ok(new Set(edge.map(Math.round)).size > 4, 'it is seen on its way');
  const spread = (values) => Math.max(...values) - Math.min(...values);
  assert.ok(spread(seen.map(({ line }) => line)) < 2, "the word's line goes with the edge");
  assert.ok(spread(seen.map(({ more }) => more).filter((more) => more !== null)) < 2, 'so does what the button opens');
  assert.equal(new Set(seen.map(({ button }) => button)).size, 1, 'the buttons stay where they are');
}

const sheetNow = (page) =>
  page.evaluate(() => {
    const sheet = document.querySelector('#toc-panel');
    return { top: Math.round(sheet.getBoundingClientRect().top), between: sheet.classList.contains('between-heights'), open: sheet.classList.contains('open') };
  });

export async function phoneSheetIsNeverLeftBetweenItsHeights(ctx) {
  const page = await openBook(ctx, PHONE);
  await page.openPlace('Contents');
  await page.settled({ atLeast: 500 });
  const first = await sheetNow(page);
  const finger = async (from, by, up = true) => {
    await page.touch('touchStart', [{ x: 100, y: from }]);
    for (let i = 1; i <= 8; i++) {
      await pause(16);
      await page.touch('touchMove', [{ x: 100, y: from + (by * i) / 8 }]);
    }
    if (up) await page.touch('touchEnd', []);
  };
  const title = first.top + 30;
  await finger(title, -100, false);
  await pause(50);
  assert.equal((await sheetNow(page)).between, true, 'on its way');
  await page.touch('touchStart', [{ x: 100, y: title - 100 }, { x: 250, y: title - 90 }]);
  await page.touch('touchEnd', []);
  await page.settled({ atLeast: 700 });
  assert.deepEqual(await sheetNow(page), first, 'a second finger lets the sheet go: it is back as it was');

  // Let go, and caught again by its title on the way: it follows the finger once, and stays open.
  // It is held still where it was let go, so that a slow computer does not let it come to rest first.
  await page.evaluate(() => addEventListener('touchend', () => setTimeout(() => document.querySelector('#toc-panel').getAnimations().forEach((move) => move.pause())), { once: true }));
  await finger(title, -60);
  await pause(50);
  const caught = await sheetNow(page);
  assert.equal(caught.between, true, 'still on its way when caught');
  await finger(caught.top + 30, 140);
  await page.settled({ atLeast: 700 });
  assert.deepEqual(await sheetNow(page), first, 'pulled down, it is at its own height and still open');
}

export async function laptopSpaceTurnsThePageWhileItGlides(ctx) {
  const page = await openBook(ctx, LAPTOP);
  const top = () => page.evaluate(() => window.__e2e.scroller().scrollTop);
  const at = await page.evaluate(() => {
    const words = window.__e2e.words();
    window.__e2e.scroller().scrollTop = 0;
    return window.__e2e.rect(words.filter((word) => { const { top, bottom } = word.getBoundingClientRect(); return top > 200 && bottom < innerHeight - 60; }).at(-1));
  });
  await page.rightClick(at.x, at.y);
  await page.settled({ atLeast: 300 });
  // Next word until the page has started to move, then Close and Space at once.
  for (let i = 0; i < 25 && (await top()) === 0; i++) await page.key('n');
  await page.key('Escape');
  const before = await top();
  await page.key(' ');
  await page.settled({ atLeast: 1200 });
  assert.ok((await top()) - before > 400, `Space has gone a screen on (${before} to ${await top()})`);
}

export async function phoneSwipedMessageIsPutAwayAtOnce(ctx) {
  const page = await openBook(ctx, PHONE);
  await page.key('k');
  await page.settled({ atLeast: 500 });
  const line = await page.evaluate(() => window.__e2e.rect(document.querySelector('.message-line')));
  await page.evaluate(() => {
    window.__drawn = [];
    addEventListener('pointerup', () => requestAnimationFrame(() => requestAnimationFrame(() => (window.__drawn = [...document.querySelectorAll('.message-line')].map((message) => `${message.inert ? 'leaving' : 'there'}: ${message.innerText}`)))), { once: true });
  });
  await page.touch('touchStart', [{ x: line.x - 60, y: line.y }]);
  for (let i = 1; i <= 8; i++) await page.touch('touchMove', [{ x: line.x - 60 + i * 22, y: line.y }]);
  await page.touch('touchEnd', []);
  await pause(60);
  const [leaving, ...others] = await page.evaluate(() => window.__drawn);
  assert.match(leaving, /^leaving: /, 'its picture is still on its way');
  assert.ok(others.every((other) => other.startsWith('there: ') && other.slice(7) !== leaving.slice(9)), `and the message itself is not there, though the next one may be (${others})`);
  await pause(700);
  assert.equal(await page.evaluate(() => document.querySelector('.message-line[inert]') === null), true, 'and then that is gone too');
}
