/**
 * Settings opened from inside something else gives the reader back that place and task with one press: its Close,
 * or Escape on a computer. Help comes back scrolled where it was, the Text sheet comes back open, the word list
 * comes back as it was left, and the desk's Settings returns to the same words on the page. Every case runs at phone
 * size and at desktop size, so that the button that opened Settings is under the finger again.
 */
import assert from 'node:assert/strict';

/** These tests were written for the settings that tests started with before 7 Dec 2026 (a tap changes the level; move-on and the bottom toolbar off), not a new reader's: see newPage in run.mjs. */
export const startsWithOldSettings = true;

export const knownDefects = {};

const SIZES = {
  phone: {},
  desktop: { width: 1280, height: 800, mobile: false },
};

/** The ways of closing Settings that must each take one press: its Close button, and Escape on a computer. */
const CLOSES = { phone: ['button'], desktop: ['button', 'escape'] };

async function openSpanish(ctx, size) {
  const page = await ctx.newPage(SIZES[size]);
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  return page;
}

function settingsOpen(page) {
  return page.waitFor(() => document.querySelector('.modal.settings-book .book-page'), { message: 'Settings open' });
}

async function closeSettingsBy(page, how) {
  // Escape goes one step at a time (story CF8): from a page inside Settings, first to its tab, then out.
  if (how === 'escape') {
    await page.key('Escape');
    if (await page.evaluate(() => document.querySelector('.modal.settings-book') !== null)) await page.key('Escape');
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
    await page.evaluate(() => window.__e2e.button('What HiLight sends', '.modal.help-content').scrollIntoView({ block: 'center' }));
    const before = await buttonRect(page, 'What HiLight sends', '.modal.help-content');
    await page.clickButton('What HiLight sends', { within: '.modal.help-content' });
    await settingsOpen(page);
    assert.ok(await page.evaluate(() => document.querySelector('.book-page[data-page="privacy"]')), `${size}: Settings opens at what leaves the device`);
    await closeSettingsBy(page, how);
    await page.waitFor(() => document.querySelector('.modal.help-content'), { message: `${size}, ${how}: Help open again` });
    assertSamePlace(before, await buttonRect(page, 'What HiLight sends', '.modal.help-content'), `${size}, ${how}: What HiLight sends`);
    await page.close?.();
  });
}

export async function textSheetComesBackOpen(ctx) {
  await forEachSizeAndClose(ctx, async (size, how) => {
    const page = await openSpanish(ctx, size);
    await page.openPlace('Text');
    await page.waitFor(() => document.querySelector('#text-sheet.open'), { message: 'the Text sheet open' });
    const before = await buttonRect(page, 'Settings ›', '#text-sheet');
    await page.clickButton('Settings ›', { within: '#text-sheet' });
    await settingsOpen(page);
    await closeSettingsBy(page, how);
    await page.waitFor(() => document.querySelector('#text-sheet.open'), { message: `${size}, ${how}: the Text sheet open again` });
    assertSamePlace(before, await buttonRect(page, 'Settings ›', '#text-sheet'), `${size}, ${how}: Settings ›`);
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
      ['Privacy & data', '.start-links'],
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
        const rect = await page.wordRect(word, 0, { scroll: true });
        await page.click(rect.x, rect.y);
        await page.waitFor((w) => window.__e2e.levelsOf(w)[0] === '1', { message: `"${word}" saved` }, word);
      }
      await page.openPlace('Practice');
      await page.waitFor(() => document.querySelector('.practice-content .practice-sources'), { message: 'the practice start' });
      // A choice made before: it must still be chosen with the settings open and shut again.
      await page.clickButton('Any of my Spanish words', { within: '.practice-content', partial: true });
      const before = await buttonRect(page, 'Practice settings', '.practice-content');
      await page.clickButton('Practice settings', { within: '.practice-content' });
      await page.waitFor(() => document.querySelector('#practice-settings .ink-pill'), { message: `${size}: the practice choices folded out` });
      assertSamePlace(before, await buttonRect(page, 'Practice settings', '.practice-content'), `${size}: Practice settings`);
      if (shotsDir) await page.screenshot(`${shotsDir}/practice-settings-${size}-${theme}.png`);
      await page.clickButton('Practice settings', { within: '.practice-content' });
      await page.waitFor(() => document.querySelector('#practice-settings') === null, { message: `${size}: folded in again` });
      const chosen = await page.evaluate(() => document.querySelector('.practice-sources [aria-pressed="true"] .practice-source-name')?.textContent);
      assert.equal(chosen, 'Any of my Spanish words', `${size}: the choice made before is still chosen`);
      assert.ok(await page.evaluate(() => document.querySelector('.practice-content')), `${size}: still in practice`);
      await page.close?.();
    }
  }
}
