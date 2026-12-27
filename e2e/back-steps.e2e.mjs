/**
 * The phone's Back, one step at a time, from every place the menu opens (8 Dec 2026). Contents used to lose its step
 * as the menu closed under it, so the next Back left HiLight; each open place now has a step of its own, also after
 * the phone is turned and after places open and close in quick succession, and the app's own steps are never all
 * taken off by the app.
 */
import assert from 'node:assert/strict';
import { PLACES, openFullReader, openPlace, settle, closeAll } from './lib/full-reader.mjs';

export const knownDefects = {};

const PHONE = { width: 375, height: 812 };

/** Set once on the page: gone after a navigation, so a Back that left HiLight shows. */
const markPage = (page) => page.evaluate(() => (window.__stillHere = true));

/** How the page stands: still this page, the app's step under the current entry, and what is open. */
const where = (page) =>
  page
    .evaluate((places) => ({
      here: window.__stillHere === true,
      depth: window.history.state?.['hilight-open'] === true ? (window.history.state.depth ?? 1) : 0,
      open: places.filter(([, selector]) => document.querySelector(selector)).map(([name]) => name),
      book: Boolean(document.querySelector('#reader-area.open')),
    }), PLACES)
    .catch((error) => ({ here: false, error: error.message }));

async function openSpanish(ctx) {
  const page = await ctx.newPage(PHONE);
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await markPage(page);
  return page;
}

async function back(page) {
  await page.evaluate(() => window.history.back());
  await settle(page, 600);
  return where(page);
}

/** Back closes the place, the book stays, and no step of the app's is left behind. */
async function backClosesThePlace(page, name, selector) {
  const open = await where(page);
  assert.ok(open.open.includes(name), `${name} is open`);
  assert.equal(open.depth, 1, `${name} stands on one step of its own, the menu's taken over`);
  const after = await back(page);
  assert.ok(after.here, `Back with ${name} open stays in HiLight (${after.error ?? ''})`);
  assert.equal(await page.evaluate((s) => document.querySelector(s) !== null, selector), false, `Back closed ${name}`);
  assert.ok(after.book, `the book is still open after ${name}`);
  assert.equal(after.depth, 0, `no step is left after ${name} closed`);
}

export async function backClosesEveryPlaceOpenedFromTheMenu(ctx) {
  const page = await openSpanish(ctx);
  for (const [name, selector] of PLACES) {
    await openPlace(page, name, selector);
    await backClosesThePlace(page, name, selector);
  }
}

export async function backClosesAPlaceAfterThePhoneIsTurned(ctx) {
  const page = await openSpanish(ctx);
  const turn = (width, height) => page.session.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 2, mobile: true });
  for (const [name, selector] of PLACES.filter(([place]) => ['Vocabulary', 'Contents', 'Settings'].includes(place))) {
    await openPlace(page, name, selector);
    await turn(812, 375);
    await settle(page, 500);
    await turn(375, 812);
    await settle(page, 500);
    await backClosesThePlace(page, name, selector);
  }
}

/** On a slow device Escape can be pressed before the place is drawn: it then lies over Menu, and is closed by pressing again. */
async function closeThePlaceThatCameLate(page) {
  const menuInReach = () => {
    const menu = document.querySelector('#btn-desk');
    const { left, top, width, height } = menu.getBoundingClientRect();
    return menu.getAttribute('aria-label') === 'Menu' && menu.contains(document.elementFromPoint(left + width / 2, top + height / 2));
  };
  for (let press = 0; press < 3; press++) {
    const free = await page.waitFor(menuInReach, { timeout: 1000 }).catch(() => false);
    if (free) return;
    await page.key('Escape');
  }
}

export async function quickOpenAndCloseLeavesOneStepPerPlace(ctx) {
  const page = await openSpanish(ctx);
  // Places pressed and closed again without waiting, as a hurried reader does.
  for (let round = 0; round < 2; round++) {
    for (const [name] of PLACES) {
      await page.openDesk();
      await page.evaluate((n) => window.__e2e.button(n, '#desk')?.scrollIntoView({ block: 'nearest' }), name);
      const at = await page.buttonCenter(name, { within: '#desk' });
      await page.click(at.x, at.y);
      await page.key('Escape');
      await closeThePlaceThatCameLate(page);
    }
  }
  await closeAll(page);
  const settled = await where(page);
  assert.ok(settled.here, 'HiLight is still open');
  assert.deepEqual(settled.open, [], 'everything is closed');
  assert.equal(settled.depth, 0, 'no step is left behind');
  // A Back that comes as a place opens still only closes that place.
  await page.openDesk();
  const contents = await page.buttonCenter('Contents', { within: '#desk' });
  await page.click(contents.x, contents.y);
  await page.evaluate(() => window.history.back());
  await settle(page, 800);
  const after = await where(page);
  assert.ok(after.here && after.book, 'a Back as Contents opens stays in HiLight');
  await closeAll(page);
  await openPlace(page, 'Contents', '#toc-panel.open');
  await backClosesThePlace(page, 'Contents', '#toc-panel.open');
}

export async function backStepsOutOfAWordPageInVocabulary(ctx) {
  const page = await openFullReader(ctx, PHONE);
  await markPage(page);
  await openPlace(page, 'Vocabulary', '#vocab-panel.open');
  const row = await page.waitFor(
    () => {
      const first = document.querySelector('#vocab-panel [role="row"], #vocab-panel .vb-row');
      return first ? window.__e2e.rect(first) : null;
    },
    { message: 'Vocabulary lists the words' },
  );
  await page.click(row.x, row.y);
  await settle(page, 600);
  assert.equal((await where(page)).depth, 2, "a word's page is a step inside Vocabulary");
  const first = await back(page);
  assert.ok(first.here && first.open.includes('Vocabulary'), 'the first Back goes back to the list');
  assert.equal(first.depth, 1);
  await backClosesThePlace(page, 'Vocabulary', '#vocab-panel.open');
}
