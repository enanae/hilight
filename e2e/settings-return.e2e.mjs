/**
 * Settings opened from inside something else: one step back out of it (Escape on a computer, the phone's back) gives
 * the reader back that place and task. Help comes back scrolled where it was, the Text sheet comes back open, the word
 * list comes back as it was left, and the desk's Settings returns to the same words on the page. Its Close closes: from
 * Help or the Text sheet it goes to the book, not back to them (R23 sam-6, margit-12: a second Close was needed to
 * read on). Every case runs at phone size and at desktop size, so that the button that opened Settings is under the
 * finger again.
 */
import assert from 'node:assert/strict';
import { DUE_OR_NEW, chooseDueOrNew } from './lib/practice-start.mjs';

export const knownDefects = {};

const SIZES = {
  phone: {},
  desktop: { width: 1280, height: 800, mobile: false },
};

/** The ways out of Settings, each one press: its Close button; Escape on a computer and the phone's back go one step back. */
const CLOSES = { phone: ['button', 'back'], desktop: ['button', 'escape'] };
/** Whether a way out goes back to where Settings was opened from, rather than closing to the book. */
const stepsBack = (how) => how !== 'button';

async function openSpanish(ctx, size) {
  const page = await ctx.newPage(SIZES[size]);
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  return page;
}

function settingsOpen(page) {
  return page.waitFor(() => document.querySelector('.modal.settings-book .book-page'), { message: 'Settings open' });
}

/** How many of the app's own steps the phone's back can take before it leaves HiLight (back-closes.ts). */
const stepsOpen = () => (window.history.state?.['hilight-open'] ? window.history.state.depth : 0);

/**
 * One step back, once the open place has its step, and until the step is taken. Chrome answers history.back() later: on
 * a busy machine Settings was still there after a moment, and a second step back left the app (26 Dec 2026).
 */
async function goBack(page) {
  await page.waitFor(stepsOpen, { message: 'a step to go back' });
  // Heard, not counted: Help or the Text sheet that comes back takes a step of its own at once.
  await page.evaluate(() => {
    window.__wentBack = false;
    window.addEventListener('popstate', () => (window.__wentBack = true), { once: true });
    window.history.back();
  });
  await page.waitFor(() => window.__wentBack, { message: 'the step back taken' });
}

async function closeSettingsBy(page, how) {
  // Escape goes one step at a time (story CF8): from a page inside Settings, first to its tab, then out.
  if (how === 'escape') {
    await page.key('Escape');
    if (await page.evaluate(() => document.querySelector('.modal.settings-book') !== null)) await page.key('Escape');
  }
  // The phone's back gesture (back-closes.ts): one step, as Escape.
  else if (how === 'back') {
    await goBack(page);
    await page.settled();
    if (await page.evaluate(() => document.querySelector('.modal.settings-book') !== null)) await goBack(page);
  }
  // Its own Close row on a phone and on the start page; in the column on a computer, the footline's Close (round E).
  else if (await page.buttonCenter('Close', { within: '.modal.settings-book' })) await page.clickButton('Close', { within: '.modal.settings-book' });
  else await page.clickButton('Close', { within: '#footline' });
  await page.waitFor(() => document.querySelector('.modal.settings-book') === null, { message: `Settings closed (${how})` });
}

function firstWordOnScreen(page) {
  return page.evaluate(() => window.__e2e.firstVisible()?.textContent ?? null);
}

/** Where a button is on screen, by its accessible name. */
function buttonRect(page, name, within) {
  return page.evaluate((n, w) => {
    const b = window.__e2e.button(n, w);
    return b ? window.__e2e.rect(b) : null;
  }, name, within);
}

function assertSamePlace(before, after, what) {
  assert.ok(before && after, `${what} is on screen before and after`);
  assert.ok(Math.abs(before.y - after.y) <= 2 && Math.abs(before.x - after.x) <= 2, `${what} stays in place: ${JSON.stringify(before)} then ${JSON.stringify(after)}`);
}

async function forEachSizeAndClose(ctx, run) {
  for (const size of Object.keys(SIZES)) {
    for (const how of CLOSES[size]) await run(size, how);
  }
}

export async function deskSettingsReturnsToTheSamePage(ctx) {
  await forEachSizeAndClose(ctx, async (size, how) => {
    const page = await openSpanish(ctx, size);
    const before = await firstWordOnScreen(page);
    await page.openPlace('Settings');
    await settingsOpen(page);
    await closeSettingsBy(page, how);
    assert.equal(await firstWordOnScreen(page), before, `${size}, ${how}: the same words on the page`);
    assert.equal(await page.evaluate(() => document.querySelector('.modal') === null), true, `${size}, ${how}: nothing else open`);
    await page.close?.();
  });
}

export async function helpComesBackWhereItWasLeft(ctx) {
  await forEachSizeAndClose(ctx, async (size, how) => {
    const page = await openSpanish(ctx, size);
    await page.openPlace('Help');
    await page.waitFor(() => document.querySelector('.modal.help-content'), { message: 'Help open' });
    await page.clickButton('Your words', { within: '.modal.help-content' });
    await page.evaluate(() => window.__e2e.button('Privacy', '.modal.help-content').scrollIntoView({ block: 'center' }));
    const before = await buttonRect(page, 'Privacy', '.modal.help-content');
    await page.clickButton('Privacy', { within: '.modal.help-content' });
    await settingsOpen(page);
    assert.ok(await page.evaluate(() => document.querySelector('.book-page[data-page="privacy"]')), `${size}: Settings opens at what leaves the device`);
    await closeSettingsBy(page, how);
    if (!stepsBack(how)) {
      await page.settled({ atLeast: 300 });
      assert.equal(await page.evaluate(() => document.querySelector('.modal') === null), true, `${size}, ${how}: Close closes, Help does not come back`);
      assert.ok(await page.evaluate(() => document.querySelector('#reader-area.open') !== null), `${size}, ${how}: the book is there`);
      await page.close?.();
      return;
    }
    await page.waitFor(() => document.querySelector('.modal.help-content'), { message: `${size}, ${how}: Help open again` });
    assertSamePlace(before, await buttonRect(page, 'Privacy', '.modal.help-content'), `${size}, ${how}: Privacy`);
    await page.close?.();
  });
}

export async function textSheetComesBackOpen(ctx) {
  await forEachSizeAndClose(ctx, async (size, how) => {
    const page = await openSpanish(ctx, size);
    await page.openPlace('Text');
    await page.waitFor(() => document.querySelector('#text-sheet.open'), { message: 'the Text sheet open' });
    const before = await buttonRect(page, 'Settings', '#text-sheet');
    await page.clickButton('Settings', { within: '#text-sheet' });
    await settingsOpen(page);
    await closeSettingsBy(page, how);
    if (!stepsBack(how)) {
      await page.settled({ atLeast: 300 });
      assert.equal(await page.evaluate(() => document.querySelector('#text-sheet.open') === null && document.querySelector('.modal') === null), true, `${size}, ${how}: Close closes to the book, the Text sheet does not come back`);
      await page.close?.();
      return;
    }
    await page.waitFor(() => document.querySelector('#text-sheet.open'), { message: `${size}, ${how}: the Text sheet open again` });
    assertSamePlace(before, await buttonRect(page, 'Settings', '#text-sheet'), `${size}, ${how}: Settings ›`);
    await page.close?.();
  });
}

export async function wordListComesBackAsItWasLeft(ctx) {
  // The word list's one door to Settings: "Find names in this book" in a Chinese book read without the language pack,
  // which opens Settings at Fix to say why the search cannot run here.
  await forEachSizeAndClose(ctx, async (size, how) => {
    const page = await ctx.newPage(SIZES[size]);
    await page.goto(ctx.appUrl);
    await page.evaluate(() => localStorage.setItem('hilight-analysers', JSON.stringify({ zh: 'no' })));
    await page.reload();
    await page.openBook(ctx.books.chinese);
    await page.openPlace('Vocabulary');
    await page.waitFor(() => document.querySelector('#vocab-panel.open'), { message: 'the word list open' });
    await page.waitFor(() => window.__e2e.button('Find names in this book', '#vocab-panel'), { message: 'the words listed, the button under them' });
    await page.evaluate(() => window.__e2e.button('Find names in this book', '#vocab-panel').scrollIntoView({ block: 'center' }));
    const before = await buttonRect(page, 'Find names in this book', '#vocab-panel');
    await page.clickButton('Find names in this book', { within: '#vocab-panel' });
    await settingsOpen(page);
    assert.ok(await page.evaluate(() => document.querySelector('.book-page[data-page="edits"]')), `${size}: Settings opens at Edits`);
    await closeSettingsBy(page, how);
    await page.waitFor(() => document.querySelector('#vocab-panel.open'), { message: `${size}, ${how}: the word list still open` });
    assertSamePlace(before, await buttonRect(page, 'Find names in this book', '#vocab-panel'), `${size}, ${how}: Find names in this book`);
    await page.close?.();
  });
}

export async function startPageSettingsReturnToTheStartPage(ctx) {
  await forEachSizeAndClose(ctx, async (size, how) => {
    const page = await ctx.newPage(SIZES[size]);
    await page.goto(ctx.appUrl);
    for (const [name, within] of [
      ['Privacy', '.start-links'],
      ['Settings', '.app-header'],
    ]) {
      await page.evaluate((n, w) => window.__e2e.button(n, w).scrollIntoView({ block: 'center' }), name, within);
      const before = await buttonRect(page, name, within);
      await page.clickButton(name, { within });
      await settingsOpen(page);
      await closeSettingsBy(page, how);
      assertSamePlace(before, await buttonRect(page, name, within), `${size}, ${how}: ${name} on the start page`);
    }
    await page.close?.();
  });
}

/** Shots of the practice start with its settings folded out, for the design review (E2E_SHOTS=<dir>). */
const shotsDir = process.env.E2E_SHOTS ?? null;

export async function practiceSettingsFoldOutInPractice(ctx) {
  for (const size of Object.keys(SIZES)) {
    for (const theme of shotsDir ? ['light', 'sepia', 'dark'] : ['light']) {
      const page = await ctx.newPage(SIZES[size]);
      await page.goto(ctx.appUrl);
      await page.evaluate((t) => localStorage.setItem('hilight-theme', t), theme);
      await page.reload();
      await page.openBook(ctx.books.spanish);
      for (const word of ['casa', 'ventana', 'jardín']) {
        await page.markWord(word);
        await page.waitFor((w) => window.__e2e.levelsOf(w)[0] === '1', { message: `"${word}" saved` }, word);
      }
      await page.openPlace('Practice');
      await page.waitFor(() => document.querySelector('.practice-content .practice-sources'), { message: 'the practice start' });
      // A choice made before: it must still be chosen with the settings open and shut again.
      await chooseDueOrNew(page, { within: '.practice-content' });
      // On a laptop 800 px tall the start page is longer than its column: the page scrolls under the pinned band, so
      // bring the button out from under it, as a reader would.
      await page.evaluate(() => window.__e2e.button('Practice settings', '.practice-content').scrollIntoView({ block: 'center' }));
      const before = await buttonRect(page, 'Practice settings', '.practice-content');
      await page.clickButton('Practice settings', { within: '.practice-content' });
      await page.waitFor(() => document.querySelector('#practice-settings .level-practice'), { message: `${size}: the practice choices folded out` });
      assertSamePlace(before, await buttonRect(page, 'Practice settings', '.practice-content'), `${size}: Practice settings`);
      if (shotsDir) await page.screenshot(`${shotsDir}/practice-settings-${size}-${theme}.png`);
      await page.clickButton('Practice settings', { within: '.practice-content' });
      await page.waitFor(() => document.querySelector('#practice-settings') === null, { message: `${size}: folded in again` });
      const chosen = await page.evaluate(() => document.querySelector('.practice-sources [aria-pressed="true"] .practice-source-name')?.textContent);
      assert.match(chosen, DUE_OR_NEW, `${size}: the choice made before is still chosen`);
      assert.ok(await page.evaluate(() => document.querySelector('.practice-content')), `${size}: still in practice`);
      await page.close?.();
    }
  }
}
