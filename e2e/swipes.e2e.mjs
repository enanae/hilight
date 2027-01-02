/**
 * Sideways swipes on things the page can also scroll past (src/sideways-swipe.ts): a Sort card, a Practice card,
 * the message line and a page of Settings. Ane, 8 Dec: a swipe right on a Sort card scrolled instead. Safari on an
 * iPhone starts a scroll when a sideways swipe drifts up or down, unless the swipe cancels the touch's moves; Chrome,
 * which runs these tests, does not, so each test checks both what the swipe did and that, once it was sideways, every
 * move of the finger was cancelled (no scroll could start under it). A drag up or down on the same thing stays a
 * scroll: none of its moves is cancelled.
 */
import assert from 'node:assert/strict';
import { openSettingsAt } from './lib/settings.mjs';
import { pointsAlong } from './lib/points.mjs';
import { chooseDueOrNew } from './lib/practice-start.mjs';

export const knownDefects = {};

const settle = (page, ms = 400) => page.settled({ atLeast: ms });

/** Note, for every touchmove from now on, whether it was cancelled by the time it reached the window. */
const recordMoves = (page) =>
  page.evaluate(() => {
    window.__moves = [];
    if (window.__movesHeard) return;
    window.__movesHeard = true;
    window.addEventListener('touchmove', (event) => window.__moves.push(event.defaultPrevented), { passive: true });
  });
const moves = (page) => page.evaluate(() => window.__moves);

/** A finger from `from` by (dx, dy) in eight even steps, and lifted. */
async function fingerDrag(page, from, dx, dy) {
  await page.dragFinger(pointsAlong(from, { x: from.x + dx, y: from.y + dy }, { count: 8 }));
}

/** The swipe was the finger's alone: it moved, and every move was cancelled. */
async function heldStill(page, what) {
  const heard = await moves(page);
  assert.ok(heard.length >= 6, `${what}: the moves were heard (${heard.length})`);
  assert.deepEqual(heard.filter((cancelled) => !cancelled).length, 0, `${what}: every move of the sideways swipe was cancelled (${JSON.stringify(heard)})`);
}

/**
 * A drag up or down was left to the browser: no move was cancelled. Once the browser scrolls, it tells the page of only a
 * few of the moves, and of fewer on a busy machine, so that two are enough here.
 */
async function leftToScroll(page, what) {
  const heard = await moves(page);
  assert.ok(heard.length >= 2, `${what}: the moves were heard (${heard.length})`);
  assert.deepEqual(heard.filter(Boolean).length, 0, `${what}: a drag up or down keeps the page's scroll (${JSON.stringify(heard)})`);
}

async function openSpanish(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await page.waitFor(() => !window.__e2e.busy() && window.__e2e.words().length > 0, { message: 'the book' });
  return page;
}

export async function aSortCardSwipeThatDriftsHoldsThePageStill(ctx) {
  const page = await openSpanish(ctx);
  await page.openPlace('Sort words');
  await page.waitFor(() => document.querySelector('.sort')?.innerText.includes('Which words'), { message: 'the start screen' });
  await page.clickButton('In the next pages', { partial: true });
  await page.clickButton('Sort 5 words');
  await page.waitFor(() => document.querySelector('.sort-card:not(.under) .sort-word'), { message: 'the first card' });
  const word = await page.evaluate(() => document.querySelector('.sort-card:not(.under) .sort-word').textContent);
  const card = await page.evaluate(() => window.__e2e.rect(document.querySelector('.sort-card:not(.under) .sort-sentence') ?? document.querySelector('.sort-card:not(.under)')));
  await recordMoves(page);
  await fingerDrag(page, { x: card.x - 60, y: card.y }, 200, 110);
  await page.waitFor((w) => document.querySelector('.sort-undo')?.title === `${w}: Known`, { message: 'the drifting swipe is Known' }, word);
  await heldStill(page, 'Sort card');
  await page.close();
}

/** Ane, 30 Dec: the label "Unknown" was too pale to see at first, and then outside the screen. */
export async function theAnswerOfADraggedSortCardIsReadAllTheWay(ctx) {
  const page = await openSpanish(ctx);
  await page.openPlace('Sort words');
  await page.waitFor(() => document.querySelector('.sort')?.innerText.includes('Which words'), { message: 'the start screen' });
  await page.clickButton('In the next pages', { partial: true });
  await page.clickButton('Sort 5 words');
  await page.waitFor(() => document.querySelector('.sort-card:not(.under) .sort-word'), { message: 'the first card' });
  // Each frame of the drag: how far the card is, and the label of the side it heads for.
  await page.evaluate(() => {
    window.__labels = [];
    const card = document.querySelector('.sort-card:not(.under)');
    const look = () => {
      const x = new DOMMatrix(getComputedStyle(card).transform).e;
      const label = card.querySelector(x < 0 ? '.sort-swipe-no' : '.sort-swipe-yes');
      const { left, right } = label.getBoundingClientRect();
      if (card.classList.contains('dragging')) window.__labels.push({ x, seen: Number(getComputedStyle(label).opacity), inside: left >= 0 && right <= innerWidth });
      if (card.isConnected) requestAnimationFrame(look);
    };
    look();
  });
  const card = await page.evaluate(() => window.__e2e.rect(document.querySelector('.sort-card:not(.under)')));
  const middle = { x: card.x, y: card.y };
  // Far to the left, and back past the middle far to the right, and home.
  const stops = [middle, { ...middle, x: middle.x - 170 }, { ...middle, x: middle.x + 170 }, middle];
  await page.dragFinger(stops.slice(1).flatMap((to, i) => pointsAlong(stops[i], to, { count: 12 })));
  const far = (await page.evaluate(() => window.__labels)).filter(({ x }) => Math.abs(x) >= 30);
  assert.ok(far.some(({ x }) => x < -100) && far.some(({ x }) => x > 100), 'dragged far both ways');
  assert.deepEqual(far.filter(({ seen, inside }) => seen < 1 || !inside), [], 'the label is whole and on the screen all the way');
  await page.close();
}

export async function aPracticeCardSwipeThatDriftsHoldsThePageStillAndADragUpScrolls(ctx) {
  const page = await openSpanish(ctx);
  // Three words to practise: a hold opens each one's panel, where Learning is pressed.
  for (const word of ['casa', 'hablaba', 'río']) {
    const rect = await page.wordRect(word, 0, { scroll: true });
    await page.longPress(rect.x, rect.y);
    await page.waitFor(() => window.__e2e.popup()?.querySelector('.level-band'), { message: `the panel of "${word}"` });
    await page.clickButton('Learning', { within: '.hl-popup .level-band', partial: true });
    await page.waitFor((w) => window.__e2e.levelsOf(w)[0] === '1', { message: `"${word}" set to Learning` }, word);
    await page.key('Escape');
    await settle(page, 300);
  }
  await page.openPlace('Practice');
  await page.waitFor(() => document.querySelector('.practice-sources'), { message: 'the start screen' });
  await chooseDueOrNew(page);
  await page.clickButton('Start with 3 words', { within: '.practice' });
  await page.waitFor(() => document.querySelector('.practice-dots'), { message: 'a session' });
  // The first card that asks to show its definition: a card that asks to choose is answered first.
  for (let i = 0; i < 3 && !(await page.evaluate(() => document.querySelector('.practice-show'))); i++) {
    await page.key('1');
    await page.key('Enter');
    await settle(page, 500);
  }
  await page.evaluate(() => document.querySelector('.practice-show').click());
  await page.waitFor(() => document.querySelector('.practice-knew'), { message: 'the answer shown' });
  // A long answer, so that the card has its own scroll, as a word with many definitions has.
  await page.evaluate(() => {
    const style = document.createElement('style');
    style.textContent = '.practice-answer-room { min-height: 900px !important; }';
    document.head.append(style);
  });
  await settle(page, 200);
  const card = await page.evaluate(() => window.__e2e.rect(document.querySelector('.practice-card')));
  assert.ok(await page.evaluate(() => document.querySelector('.practice-card').scrollHeight > document.querySelector('.practice-card').clientHeight), 'the card scrolls');

  await recordMoves(page);
  await fingerDrag(page, { x: card.x, y: card.y + 100 }, 0, -200);
  await settle(page, 300);
  await leftToScroll(page, 'Practice card, a drag up');

  const done = () => page.evaluate(() => document.querySelectorAll('.practice-dots .practice-dot:not(.ahead):not(.now)').length);
  const before = await done();
  await recordMoves(page);
  await fingerDrag(page, { x: card.x - 80, y: card.y }, 200, 110);
  await page.waitFor((n) => document.querySelectorAll('.practice-dots .practice-dot:not(.ahead):not(.now)').length !== n || document.querySelector('.practice-end-title'), { message: 'the drifting swipe answered the card' }, before);
  await heldStill(page, 'Practice card');
  await page.close();
}

export async function theMessageLineSwipedAwayWithADriftHoldsThePageStill(ctx) {
  const page = await ctx.newPage();
  // Mark known (the K key) gives the reading page's message line, with Undo. A level and Ignore show no message (Ane,
  // 9 and 10 Dec).
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  if (await page.evaluate(() => document.querySelector('.slip-tip') !== null)) await page.clickButton('No more tips');
  await page.key('k');
  const line = await page.waitFor(() => {
    const el = document.querySelector('.message-line');
    return el && el.getBoundingClientRect().width > 0 ? window.__e2e.rect(el) : null;
  }, { message: 'the message line' });
  await settle(page, 300);
  await recordMoves(page);
  await fingerDrag(page, { x: line.x - 60, y: line.y }, 220, 30);
  await page.waitFor(() => !document.querySelector('.message-line'), { message: 'the message swiped away' });
  await heldStill(page, 'message line');
  await page.close();
}

export async function aSettingsPageTurnsWithASidewaysSwipeAndScrollsWithADragUp(ctx) {
  const page = await openSpanish(ctx);
  await openSettingsAt(page, 'reading');
  const tab = () => page.evaluate(() => document.querySelector('.book-tabs [aria-selected="true"], .book-tabs [aria-current="page"]')?.textContent.trim());
  const first = await tab();
  const body = await page.evaluate(() => window.__e2e.rect(document.querySelector('.settings-book .modal-body')));

  await recordMoves(page);
  await fingerDrag(page, { x: body.x, y: body.y + 80 }, 10, -200);
  await settle(page, 300);
  await leftToScroll(page, 'Settings page, a drag up');
  assert.equal(await tab(), first, 'a drag up turns no page');

  await recordMoves(page);
  await fingerDrag(page, { x: body.x + 120, y: body.y }, -200, 40);
  await page.waitFor((t) => document.querySelector('.book-tabs [aria-selected="true"], .book-tabs [aria-current="page"]')?.textContent.trim() !== t, { message: 'the next page' }, first);
  await heldStill(page, 'Settings page');
  await page.close();
}

/**
 * Motion rule 5 (motion.css): a Settings page follows the finger while it swipes, and on letting go carries on.
 * Before, nothing moved until the finger lifted, and then the next page turned in from 24 px away. Now the page is
 * where the finger has moved it on every move, stays put towards a side with no page (the first tab; no give past an edge, motion round 2),
 * springs back when let go too soon, and once let go far enough carries on out before the next page turns in.
 */
export async function aSettingsPageFollowsTheFingerAndCarriesOnWhenLetGo(ctx) {
  const page = await ctx.newPage({ motion: true });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await page.waitFor(() => !window.__e2e.busy() && window.__e2e.words().length > 0, { message: 'the book' });
  await openSettingsAt(page, 'reading');
  await settle(page);
  const tab = () => page.evaluate(() => document.querySelector('.book-tabs [aria-selected="true"], .book-tabs [aria-current="page"]')?.textContent.trim());
  const shift = () => page.evaluate(() => Math.round(document.querySelector('.settings-book .book-page').getBoundingClientRect().left - document.querySelector('.settings-book .modal-body').getBoundingClientRect().left));
  const body = await page.evaluate(() => window.__e2e.rect(document.querySelector('.settings-book .modal-body')));
  const rest = await shift();
  const first = await tab();
  /** A finger down at `from`, moved by `dx` in eight steps and held there: where the page is then. */
  const hold = async (from, dx) => {
    await page.touch('touchStart', [from]);
    await page.moveFinger(pointsAlong(from, { x: from.x + dx, y: from.y }, { count: 8 }));
    return (await shift()) - rest;
  };

  // Towards the next page (left, from the first tab): the page is where the finger has moved it.
  const centre = { x: body.x + 60, y: body.y };
  const followed = await hold(centre, -40);
  assert.ok(Math.abs(followed + 40) <= 2, `the page moves with the finger: ${followed} px for a finger 40 px left`);
  await page.touch('touchEnd', []);
  await settle(page);
  assert.equal(await shift(), rest, 'let go too soon, it springs back to its place');
  assert.equal(await tab(), first, 'and turns no page');

  // Towards no page (right, from the first tab): it stays put, as a sheet does past its highest stop.
  const given = await hold({ x: body.x - 100, y: body.y }, 160);
  assert.equal(given, 0, `towards a side with no page it stays put: ${given} px for a finger 160 px right`);
  await page.touch('touchEnd', []);
  await settle(page);
  assert.equal(await shift(), rest, 'and goes back');
  assert.equal(await tab(), first, 'turning no page');

  // Far enough left and let go: it carries on out, past where the finger left it, then the next page turns in.
  const held = await hold({ x: body.x + 120, y: body.y }, -160);
  await page.evaluate(() => {
    const frames = (window.__shifts = []);
    const old = document.querySelector('.settings-book .book-page');
    const tick = () => {
      if (!old.isConnected) return;
      frames.push(old.getBoundingClientRect().left - document.querySelector('.settings-book .modal-body').getBoundingClientRect().left);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await page.touch('touchEnd', []);
  await page.waitFor((t) => document.querySelector('.book-tabs [aria-selected="true"], .book-tabs [aria-current="page"]')?.textContent.trim() !== t, { message: 'the next page' }, first);
  const out = await page.evaluate(() => window.__shifts.map((x) => Math.round(x)));
  assert.ok(Math.min(...out) - rest < held - 60, `let go, the page carries on out from ${held} px: ${JSON.stringify(out)}`);
  await settle(page);
  assert.equal(await shift(), rest, 'and the next page rests in its place');
  await page.close();
}

/**
 * On an iPad Sort is a column beside the book, with no handle: a finger dragged down on the list at a
 * sort's end scrolls, and never closes Sort (R21, stefan-4: Sort closed while a list was being scrolled).
 */
export async function aSwipeDownInTheColumnBesideTheBookDoesNotCloseIt(ctx) {
  const page = await ctx.newPage({ width: 820, height: 1180, mobile: true });
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  await page.waitFor(() => !window.__e2e.busy() && window.__e2e.words().length > 0, { message: 'the book' });
  await page.openPlace('Sort words');
  await page.waitFor(() => document.querySelector('.sort')?.innerText.includes('Which words'), { message: 'the start screen' });
  assert.ok(await page.evaluate(() => document.querySelector('#practice-column .sort')), 'Sort is in the column beside the book');
  await page.clickButton('In the next pages', { partial: true });
  await page.clickButton('Sort 5 words');
  for (let i = 0; i < 5; i++) await page.clickButton('Known', { within: '.sort-band, .sort-beside' });
  await page.waitFor(() => document.querySelector('.sort')?.innerText.includes('5 words sorted'), { message: 'the end' });
  await settle(page);
  const list = await page.evaluate(() => window.__e2e.rect(document.querySelector('#practice-column .sort')));
  await fingerDrag(page, { x: list.x, y: list.y - 150 }, 0, 300);
  await settle(page, 800);
  assert.ok(await page.evaluate(() => document.querySelector('#practice-column .sort')?.innerText.includes('5 words sorted')), 'Sort is still open at its end');
  await page.close();
}
