/**
 * A page with a book open that counts its lookups, for the tests of what a reader sees around a word. With E2E_SHOTS set to
 * a folder, the tests also save screenshots of what they check there.
 */
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { pointsAlong } from './points.mjs';

export const PHONE = { width: 375, height: 812, mobile: true };
export const DESKTOP = { width: 1280, height: 800, mobile: false };
const SHOTS = process.env.E2E_SHOTS || null;

export async function shot(page, name) {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  await page.settled({ atLeast: 250 });
  await page.screenshot(join(SHOTS, `${name}.png`));
}

/** Counts the page's Wiktionary requests, and can hold them until released. */
const FETCH_SCRIPT = `(() => {
  const orig = window.fetch.bind(window);
  const s = (window.__dict = { count: 0, words: [], entries: [], hold: false, held: [] });
  window.fetch = (input, init) => {
    const url = String(input && input.url ? input.url : input);
    if (!url.includes('wiktionary.org')) return orig(input, init);
    s.count++;
    s.words.push(decodeURIComponent(url.split('/').pop().split('?')[0]));
    const at = url.indexOf('/page/definition/');
    if (at >= 0) s.entries.push(decodeURIComponent(url.slice(at + 17).split('?')[0]));
    if (s.hold) return new Promise((resolve, reject) => s.held.push(() => orig(input, init).then(resolve, reject)));
    return orig(input, init);
  };
  window.__release = () => {
    s.hold = false;
    for (const go of s.held.splice(0)) go();
  };
})();`;

/**
 * A page with a book open. Fetch-ahead is off (the tests count the reader's own lookups) and the first
 * visit's hint is taken as seen (so no tips show), unless `hint`.
 */
export async function open(ctx, { size = PHONE, book = ctx.books.spanish, settings = {}, hint = false } = {}) {
  const page = await ctx.newPage({ ...size, firstVisit: hint });
  await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: FETCH_SCRIPT });
  await page.goto(ctx.appUrl);
  const all = { 'hilight-fetch-ahead': 'off', ...settings };
  await page.evaluate((s) => {
    for (const [key, value] of Object.entries(s)) localStorage.setItem(key, value);
  }, all);
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  if (book) await page.openBook(book);
  return page;
}

/** Long press a word and wait for its popup's header. */
export async function press(page, text, nth = 0) {
  const rect = await page.wordRect(text, nth, { scroll: true });
  assert.ok(rect, `"${text}" is in the book`);
  await page.longPress(rect.x, rect.y);
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.word-panel-tabs, .word-panel-low, .phrase-text'), { message: `the popup of ${text}` });
  return rect;
}

/** Slide a finger along `count` words of one line from the word `from`, and wait for the phrase's sheet. */
export async function slide(page, from, count) {
  const run = await page.evaluate(
    (start, n) => {
      const h = window.__e2e;
      const words = h.words();
      const first = words.findIndex((s) => h.inView(s) && s.textContent === start);
      return words.slice(first, first + n).map((s) => h.rect(s));
    },
    from,
    count,
  );
  assert.equal(run.length, count, `${count} words from "${from}"`);
  await page.dragFinger(pointsAlong(run[0], run.at(-1)));
  await page.settled();
  await page.waitFor(() => (window.__e2e.popupLabel() ?? '').startsWith('Phrase: '), { message: 'the phrase sheet' });
  await page.settled({ atLeast: 200 });
}
