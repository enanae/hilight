/**
 * Story R7, Recall: a Learning word opens with its definition covered: the low panel's line holds Show definition
 * where the definition goes, and Show puts the definition there. Marking a word while its panel is open never covers
 * its definition. Settings, Study: "Cover the definition of Learning words", on by default.
 */
import assert from 'node:assert/strict';

const PHONE = { width: 375, height: 812, mobile: true };

/** These tests were written for the settings that tests started with before 7 Dec 2026 (a tap changes the level; move-on and the bottom toolbar off), not a new reader's: see newPage in run.mjs. */
export const startsWithOldSettings = true;

export const knownDefects = {};

async function openBook(ctx, settings = {}) {
  const page = await ctx.newPage(PHONE);
  await page.goto(ctx.appUrl);
  await page.evaluate((s) => {
    for (const [key, value] of Object.entries(s)) localStorage.setItem(key, value);
  }, { 'hilight-word-mode-move-on': 'off', 'hilight-test-learning-words': 'on', ...settings });
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  return page;
}

/** Long press the nth "text" and wait for its panel with its controls. */
async function define(page, text, nth = 0) {
  const rect = await page.wordRect(text, nth, { scroll: true });
  assert.ok(rect, `"${text}" (${nth}) is in the book`);
  await new Promise((resolve) => setTimeout(resolve, 150));
  const fresh = await page.wordRect(text, nth);
  await page.longPress(fresh.x, fresh.y);
  await page.waitFor(
    (t) => {
      const popup = window.__e2e.popup();
      const pressed = window.__e2e.words().find((s) => s.classList.contains('hl-pressed'));
      return popup !== null && pressed?.textContent === t && popup.querySelector('.hl-popup-controls') !== null;
    },
    { message: `the panel of ${text}`, timeout: 8000 },
    text,
  );
  await new Promise((resolve) => setTimeout(resolve, 300));
}

const panel = (page) =>
  page.evaluate(() => {
    const popup = window.__e2e.popup();
    const show = popup.querySelector('.word-panel-low-show');
    return {
      covered: show !== null,
      definition: popup.querySelector('.word-panel-low-gloss')?.textContent ?? null,
      show: show ? window.__e2e.rect(show) : null,
    };
  });

async function close(page) {
  await page.clickButton('Close', { within: '.hl-popup' });
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'the panel closed' });
}

export async function phoneLearningWordOpensCoveredAndShowUncovers(ctx) {
  const page = await openBook(ctx);
  // A new word: its definition showing. Marking it Learning while the panel is open does not cover it.
  await define(page, 'casa');
  const fresh = await panel(page);
  assert.ok(fresh.definition, 'the definition shows');
  await page.clickButton('Learning', { within: '.hl-popup .level-band', partial: true });
  await page.waitFor(() => window.__e2e.levelsOf('casa')[0] === '1', { message: 'casa learning' });
  await new Promise((resolve) => setTimeout(resolve, 300));
  const marked = await panel(page);
  assert.equal(marked.covered, false, 'marking never covers the open definition');
  assert.ok(marked.definition, 'the definition still shows');
  await close(page);

  // The same word in another sentence: its definition covered, Show definition in its place on the line.
  await define(page, 'casa', 1);
  const covered = await panel(page);
  assert.ok(covered.covered, 'Show definition on the line');
  assert.equal(covered.definition, null, 'the definition is covered');

  await page.clickButton('Show definition', { within: '.hl-popup' });
  await page.waitFor(() => window.__e2e.popup().querySelector('.word-panel-low-gloss') !== null, { message: 'the definition shown' });
  const shown = await panel(page);
  assert.equal(shown.covered, false);
  assert.ok(shown.definition, 'the definition shows');
  await page.close();
}

export async function phoneCoverSwitchedOffOpensLearningWordsOnHere(ctx) {
  const page = await openBook(ctx, { 'hilight-test-learning-words': 'off' });
  await define(page, 'casa');
  await page.clickButton('Learning', { within: '.hl-popup .level-band', partial: true });
  await page.waitFor(() => window.__e2e.levelsOf('casa')[0] === '1', { message: 'casa learning' });
  await close(page);
  await define(page, 'casa', 1);
  const open = await panel(page);
  assert.equal(open.covered, false);
  assert.ok(open.definition, 'the definition shows');
  await page.close();
}
