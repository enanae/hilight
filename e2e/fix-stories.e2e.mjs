/**
 * Fix stories from the first simulated round of user testing, at phone size with touch:
 *
 * - S4: at the end of a chapter, "Mark unknown words in this chapter as known"
 *   asks once with the number of words, marks them, and offers Undo.
 */
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';

export const knownDefects = {};

async function openBook(ctx, options = {}) {
  const page = await ctx.newPage(options);
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  await page.waitFor(() => !window.__e2e.busy() && window.__e2e.words().length > 0, { message: 'the book' });
  return page;
}

/** Tap a button inside the reader's shadow root, scrolled into view first. */
async function tapInBook(page, selector) {
  const rect = await page.waitFor(
    (sel) => {
      const b = window.__e2e.root().querySelector(sel);
      if (!b || b.closest('[hidden]')) return null;
      b.scrollIntoView({ block: 'center' });
      return window.__e2e.rect(b);
    },
    { message: `the button ${selector}` },
    selector,
  );
  await sleep(300);
  const again = await page.evaluate((sel) => window.__e2e.rect(window.__e2e.root().querySelector(sel)), selector);
  await page.click(again?.x ?? rect.x, again?.y ?? rect.y);
}

export async function markRestAtChapterEnd(ctx) {
  const page = await openBook(ctx);
  const before = await page.evaluate(() => window.__e2e.counts());
  assert.ok(before.unknown > 0, 'the chapter starts with unknown words');
  await tapInBook(page, '.hl-mark-rest-btn');
  const question = await page.waitFor(() => window.__e2e.root().querySelector('.hl-mark-rest-question')?.textContent, { message: 'the question' });
  assert.match(question, /^Mark \d+ unknown words? as known\?$/);
  // Nothing changes before the answer.
  assert.equal((await page.evaluate(() => window.__e2e.counts())).unknown, before.unknown);
  if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/s4-question.png`);
  await tapInBook(page, '.hl-mark-rest-yes');
  await page.waitFor(() => window.__e2e.counts().unknown === 0, { message: 'every unknown word known' });
  const toast = await page.waitFor(() => [...document.querySelectorAll('.undo-toast')].map((t) => t.textContent).find((t) => /as known/.test(t)), { message: 'the undo toast' });
  assert.match(toast, /Undo/);
  if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/s4-done.png`);
  // Undo puts them back.
  await page.clickButton('Undo');
  await page.waitFor((n) => window.__e2e.counts().unknown === n, { message: 'the words back at unknown' }, before.unknown);
}
