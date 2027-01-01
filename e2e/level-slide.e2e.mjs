/**
 * A finger held on a level row and slid along it (Ane, 11 Dec): the name bubble and the press tint follow the finger
 * from cell to cell, letting go on a level picks it, and letting go off the row picks nothing (level-row-slide.ts).
 */
import assert from 'node:assert/strict';
import { storeLevelNames } from './lib/level-names.mjs';

export const knownDefects = {};

const wait = (page, ms) => page.evaluate((t) => new Promise((r) => setTimeout(r, t)), ms);
/** A screenshot for the check of the build, when E2E_SHOTS names a folder. */
const shot = (page, name) => (process.env.E2E_SHOTS ? page.screenshot(`${process.env.E2E_SHOTS}/${name}.png`) : null);

/** The word panel of "casa": with "Aa" on the level buttons, as they are without names, or with names, as a new reader has them. */
async function openCasa(ctx, size = {}, { levelNames = 'samples' } = {}) {
  const page = await ctx.newPage(size);
  const theme = process.env.E2E_THEME;
  if (theme) await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: `try { localStorage.setItem('hilight-theme', ${JSON.stringify(theme)}); } catch {}` });
  await page.goto(ctx.appUrl);
  await storeLevelNames(page, levelNames);
  await page.reload();
  await page.openBook(ctx.books.spanish);
  const word = await page.wordRect('casa', 0, { scroll: true });
  await page.longPress(word.x, word.y);
  await page.waitFor(() => /house|Show definition/.test(window.__e2e.popup()?.textContent ?? ''), { message: 'the sheet of casa' });
  await wait(page, 400);
  return page;
}

/** The word panel's level cells: name and centre. */
const cells = (page) =>
  page.evaluate(() =>
    [...window.__e2e.popup().querySelectorAll('.level-band-row > button[data-slides]')].map((b) => {
      const r = b.getBoundingClientRect();
      return { name: b.getAttribute('aria-label'), x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }),
  );

/** What shows now: the held cell's name, and which cells show their name bubble. */
const showing = (page) =>
  page.evaluate(() => {
    const all = [...window.__e2e.popup().querySelectorAll('.level-band-row > button[data-slides]')];
    return {
      held: all.filter((b) => b.classList.contains('held')).map((b) => b.getAttribute('aria-label')),
      bubbles: all.filter((b) => getComputedStyle(b, '::after').display === 'block').map((b) => b.dataset.name),
    };
  });

/** The app's own levels, by name. */
const LEVEL_IDS = { Unknown: '0', Learning: '1', Known: '2' };

/** Move a finger that is down from one point to another, in steps. */
async function moveFinger(page, from, to, steps = 10) {
  for (let i = 1; i <= steps; i++) {
    await page.touch('touchMove', [{ x: from.x + ((to.x - from.x) * i) / steps, y: from.y + ((to.y - from.y) * i) / steps }]);
    await wait(page, 16);
  }
}

export async function phoneHeldNameFollowsTheFingerAndLettingGoPicks(ctx) {
  const page = await openCasa(ctx);
  const row = await cells(page);
  assert.deepEqual(row.map((c) => c.name), ['Unknown', 'Learning', 'Known'], "the app's own levels");
  // Down on the first level: its name shows.
  await page.touch('touchStart', [{ x: row[0].x, y: row[0].y }]);
  await wait(page, 250);
  assert.deepEqual((await showing(page)).bubbles, ['Unknown'], 'Unknown names itself');
  // Slid to the second, then the third: the name and the hold follow the finger.
  await moveFinger(page, row[0], row[1]);
  let now = await showing(page);
  assert.deepEqual(now.held, ['Learning'], 'Learning is held');
  assert.deepEqual(now.bubbles, ['Learning'], 'only Learning names itself');
  await moveFinger(page, row[1], row[2]);
  now = await showing(page);
  await shot(page, 'slide-held');
  assert.deepEqual(now.held, ['Known'], 'Known is held');
  assert.deepEqual(now.bubbles, ['Known'], 'only Known names itself');
  await page.touch('touchEnd', []);
  await wait(page, 500);
  assert.equal(await page.evaluate(() => window.__e2e.levelsOf('casa')[0]), LEVEL_IDS.Known, 'letting go on Known picks it, and not Unknown, where the finger came down');
  assert.equal(await page.evaluate(() => document.querySelectorAll('.level-band-row .held, .level-band-row.sliding').length), 0, 'nothing is held after');
  await page.close();
}

/** With names on the buttons there is no bubble to read, and a finger still slides to the level it meant (24 Dec 2026). */
export async function phoneAFingerSlidesAlongTheButtonsWithNames(ctx) {
  const page = await openCasa(ctx, {}, { levelNames: 'names' });
  const row = await cells(page);
  assert.deepEqual(row.map((c) => c.name), ['Unknown', 'Learning', 'Known'], "the app's own levels");
  await page.touch('touchStart', [{ x: row[0].x, y: row[0].y }]);
  await wait(page, 250);
  await moveFinger(page, row[0], row[2]);
  const now = await showing(page);
  await shot(page, 'slide-held-names');
  assert.deepEqual(now, { held: ['Known'], bubbles: [] }, 'Known is held, with no bubble');
  await page.touch('touchEnd', []);
  await wait(page, 500);
  assert.equal(await page.evaluate(() => window.__e2e.levelsOf('casa')[0]), LEVEL_IDS.Known, 'letting go on Known picks it');
  await page.close();
}

export async function phoneSlidingOffTheRowPicksNothing(ctx) {
  const page = await openCasa(ctx);
  const row = await cells(page);
  const before = await page.evaluate(() => window.__e2e.levelsOf('casa')[0]);
  await page.touch('touchStart', [{ x: row[0].x, y: row[0].y }]);
  await wait(page, 250);
  await moveFinger(page, row[0], row[1]);
  await moveFinger(page, row[1], { x: row[1].x, y: row[1].y - 160 });
  assert.deepEqual((await showing(page)).held, [], 'nothing is held off the row');
  await page.touch('touchEnd', []);
  await wait(page, 500);
  assert.equal(await page.evaluate(() => window.__e2e.levelsOf('casa')[0]), before, 'the level is as it was');
  await page.close();
}

/**
 * Every cell of the level row shows one tooltip, and never an empty one (Ane, 15 Dec: an empty dark bubble stood over
 * Ignore, and over a level both the dark bubble and the browser's own title showed). A cell with a name has the bubble
 * and no title; a cell without one (Ignore) has no bubble.
 */
export async function laptopEachLevelCellHasOneTooltip(ctx) {
  const page = await openCasa(ctx, { width: 1280, height: 800, mobile: false });
  const found = await page.evaluate(() =>
    [...window.__e2e.popup().querySelectorAll('.level-band-row > button')].map((b) => ({
      text: b.dataset.name ?? b.textContent.replace(/^I(?=Ignore)/, '').trim(),
      bubble: getComputedStyle(b, '::after').content,
      title: b.getAttribute('title'),
    })),
  );
  assert.ok(found.some((c) => c.text === 'Ignore'), 'the row has Ignore');
  for (const cell of found) {
    const hasBubble = cell.bubble !== 'none' && cell.bubble !== 'normal';
    if (hasBubble) assert.notEqual(cell.bubble, '""', `${cell.text}: its bubble is not empty`);
    assert.ok(hasBubble !== Boolean(cell.title), `${cell.text}: one tooltip, the bubble or the title (${JSON.stringify(cell)})`);
  }
  await shot(page, 'laptop-level-row');
  await page.close();
}
