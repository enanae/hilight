/**
 * Launch checklist 2.6: a connection lost during a download says so, and the download can be tried again from the
 * message itself. The Korean language pack (the real Kiwi files of the build, one of them cut off) and the offline
 * translation offered at a chapter end (a stand-in for the browser's own translator whose first download fails).
 */
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import model from '../src/text/analysers/kiwi-files.json' with { type: 'json' };
import { cutRequests } from './lib/network.mjs';

export const knownDefects = {};

const PHONE = { width: 375, height: 812, mobile: true };
const KOREAN = new URL('../tests/fixtures/bang-jeonghwan.epub', import.meta.url).pathname;

/** The model file whose request is cut while `cut.on`: the second, so the download is under way when it stops. */
const CUT_FILE = model.files[1].name;

/** The text of the message line about a failure, or null. */
const errorLine = (page) => page.evaluate(() => document.querySelector('.error-toast')?.textContent ?? null);

export async function aLanguagePackCutOffSaysSoAndTryAgainDownloadsIt(ctx) {
  const missing = model.files.map((f) => join(ctx.buildDir, 'kiwi', model.version, f.name)).filter((path) => !existsSync(path));
  assert.deepEqual(missing, [], 'the Kiwi model is in the build: run `npm run kiwi-model`, then build again (not --reuse)');
  const page = await ctx.newPage(PHONE);
  await page.goto(ctx.appUrl);
  await page.evaluate(() => localStorage.setItem('hilight-analysers', JSON.stringify({ ko: 'yes' })));
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  // Each test runs in a browser context of its own, whose HTTP cache lives in memory: the model file cut off half-way
  // left an entry there that the next download could not write (ERR_CACHE_WRITE_FAILURE), which a reader's browser,
  // caching on disk, does not do. The test is about the app trying again, so the browser cache stays out of it.
  await page.session.send('Network.enable');
  await page.session.send('Network.setCacheDisabled', { cacheDisabled: true });
  const cut = cutRequests(page, CUT_FILE);
  await page.openBook(KOREAN, { timeout: 30_000 });

  const said = await page.waitFor(() => document.querySelector('.error-toast')?.textContent ?? null, { timeout: 60_000, message: 'the message that the download failed' });
  assert.match(said, /Could not download the Korean language pack\. Check your internet connection, then press Try again\./);
  assert.ok(cut.count >= 1, 'the model file was cut off');
  // The book is still there to read, split more simply.
  assert.ok((await page.evaluate(() => window.__e2e.words().length)) > 50, 'the page has words');
  assert.equal(await page.evaluate(() => localStorage.getItem('hilight-analysers')), JSON.stringify({ ko: 'yes' }), 'the choice to use the pack is kept');

  cut.restore();
  await page.clickButton('Try again', { within: '.error-toast' });
  assert.equal(await errorLine(page), null, 'the message goes once Try again is pressed');
  // Split by Kiwi: no word keeps a polite ending. The simpler splitting before it already has words ending in 다, so
  // those alone said nothing: right after Try again, before the download's progress showed, the wait passed on them.
  await page.waitFor(
    () => {
      const words = window.__e2e.words().map((s) => s.dataset.word);
      return document.querySelector('.language-pack-progress, [data-hl-finishing]') === null && words.some((w) => w.endsWith('다')) && !words.some((w) => w.endsWith('습니다'));
    },
    { timeout: 120_000, message: 'the Korean language pack downloaded and splitting the book (no word keeps a polite ending)' },
  );
  assert.equal(await errorLine(page), null, 'no new failure');
}

/**
 * A failure is said while a word is open on a phone (25 Dec 2026: the message was behind the word panel): it is seen
 * whole above the panel, clear of the level buttons, and Try again and × can be pressed. Closed, the word leaves the
 * message on the page.
 */
export async function aFailureIsSeenAndPressedWithAWordOpen(ctx) {
  const page = await ctx.newPage(PHONE);
  await page.goto(ctx.appUrl);
  await page.evaluate(() => localStorage.setItem('hilight-analysers', JSON.stringify({ ko: 'yes' })));
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  const cut = cutRequests(page, CUT_FILE);
  await page.openBook(KOREAN, { timeout: 30_000 });
  await page.waitFor(() => document.querySelector('.slip-area .error-toast') !== null, { timeout: 60_000, message: 'the message that the download failed' });

  const openWord = async () => {
    const at = await page.evaluate(() => window.__e2e.rect(window.__e2e.words().find((word) => window.__e2e.inView(word))));
    await page.click(at.x, at.y);
    await page.waitFor(() => window.__e2e.popup()?.querySelector('.level-band'), { message: 'the word panel' });
    await page.settled({ atLeast: 500 });
  };
  await openWord();
  const line = await page.evaluate(() => {
    const [toast, ...others] = document.querySelectorAll('.error-toast');
    const box = toast.getBoundingClientRect();
    const levels = document.querySelector('.hl-popup .level-band').getBoundingClientRect();
    const reached = [...toast.querySelectorAll('button')].map((button) => {
      const r = button.getBoundingClientRect();
      return button.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
    });
    return { others: others.length, onScreen: box.top >= 0 && box.bottom <= window.innerHeight, clearOfLevels: box.bottom <= levels.top, reached };
  });
  assert.deepEqual(line, { others: 0, onScreen: true, clearOfLevels: true, reached: [true, true] }, 'the message is seen, clear of the levels, and both its buttons can be pressed');

  // Still cut off: Try again fails again, and that is said above the word too, or on the page if the word was closed.
  const tries = cut.count;
  await page.clickButton('Try again', { within: '.error-toast' });
  const until = Date.now() + 30_000;
  while (cut.count === tries && Date.now() < until) await new Promise((r) => setTimeout(r, 100));
  assert.ok(cut.count > tries, 'Try again asked for the file again');
  await page.waitFor(() => document.querySelector('.error-toast') !== null, { timeout: 60_000, message: 'the second failure said' });
  await page.clickButton('Dismiss', { within: '.error-toast' });
  await page.waitFor(() => document.querySelector('.error-toast') === null, { message: 'the message put away' });
  cut.restore();
}

/** A browser translator whose language pair must be downloaded first; the first download fails as a lost connection does. */
const TRANSLATOR = `
  let downloaded = false;
  let tries = 0;
  globalThis.Translator = {
    availability: async () => (downloaded ? 'available' : 'downloadable'),
    create: async ({ monitor } = {}) => {
      tries += 1;
      const target = new EventTarget();
      monitor?.(target);
      const event = new Event('downloadprogress');
      event.loaded = 0.4;
      target.dispatchEvent(event);
      await new Promise((resolve) => setTimeout(resolve, 150));
      if (tries === 1) throw new DOMException('The download was interrupted.', 'NetworkError');
      downloaded = true;
      return { translate: async (text) => text };
    },
  };
`;

export async function aTranslationDownloadCutOffSaysSoAtTheCardAndTryAgainDownloadsIt(ctx) {
  const page = await ctx.newPage(PHONE);
  await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: TRANSLATOR });
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  await page.waitFor(() => !window.__e2e.busy() && window.__e2e.words().length > 0, { message: 'the book' });
  const word = await page.wordRect('casa', 0, { scroll: true });
  await page.longPress(word.x, word.y);
  await page.waitFor(() => document.querySelector('.word-panel-low-line'), { message: 'the low word panel' });
  await page.key('Escape');
  await page.evaluate(() => {
    const s = window.__e2e.scroller();
    s.scrollTop = s.scrollHeight;
  });
  await page.settled({ atLeast: 300 });
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-request') !== null, { message: 'the offer at the chapter end' });
  await page.evaluate(() => window.__e2e.root().querySelector('.hl-request').scrollIntoView({ block: 'center' }));
  await page.settled({ atLeast: 300 });

  const pressIn = async (name) => {
    const rect = await page.waitFor(
      (n) => {
        const b = [...window.__e2e.root().querySelectorAll('.hl-request button')].find((x) => x.textContent.trim() === n);
        return b ? window.__e2e.rect(b) : null;
      },
      { message: `${name} on the card` },
      name,
    );
    await page.click(rect.x, rect.y);
  };
  await pressIn('Download');
  const failed = await page.waitFor(() => window.__e2e.root().querySelector('.hl-request-done [role="alert"]')?.textContent ?? null, { message: 'the card says the download failed', timeout: 8000 });
  assert.match(failed, /Could not download offline translation for Spanish\./);

  await pressIn('Try again');
  const said = await page.waitFor(
    () => {
      const text = window.__e2e.root().querySelector('.hl-request-done')?.textContent ?? '';
      return /is downloaded/.test(text) ? text : null;
    },
    { message: 'the card says the translation is downloaded', timeout: 8000 },
  );
  assert.match(said, /Offline translation for Spanish is downloaded\./);
  assert.doesNotMatch(said, /Could not/);
}
