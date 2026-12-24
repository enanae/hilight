/**
 * A very long Korean book is split into words by its language pack before its pages are laid out (src/app/split-first.ts),
 * so that the pack and the pages are never in memory together. The reader sees the loading page they always saw, and
 * whatever happens meanwhile (the page loaded again, no connection, another book, a pack that does not download), the
 * book opens where it was left and is never lost. HiLight closed meanwhile: crash-guard.e2e.mjs, aLongKoreanBook….
 */
import assert from 'node:assert/strict';
import model from '../src/text/analysers/kiwi-files.json' with { type: 'json' };
import { LONG_KOREAN_TITLE, longKoreanBook } from './fixtures/long-korean-book.mjs';
import { cutRequests } from './lib/network.mjs';
import { keptKorean, koreanReader, packRuns } from './lib/korean-pack.mjs';

export const knownDefects = {};
export const timeouts = {
  theBookWaitsUnderOneLoadingPageThenOpensAgainWithoutThePack: 300_000,
  loadedAgainOfflineItGoesOnFromWhereItGotTo: 300_000,
  anotherBookOrHomeMeanwhileIsWhatTheReaderSees: 300_000,
  aPackThatDoesNotDownloadLeavesTheBookToRead: 300_000,
};

const SPLIT_TIMEOUT = { timeout: 180_000 };
const inputFor = 'input[type="file"][accept*=".epub"]';
const kept = (page) => page.evaluate(keptKorean);
const words = () => window.__e2e.words().length;
const covered = () => document.querySelector('.hl-loading-overlay.first:not(.lifting)') !== null;

/** Choose the long book and wait until the pack has kept `parts` parts of it on the device. */
async function openUntilKept(page, parts) {
  await page.setInputFiles(inputFor, [longKoreanBook()]);
  await keptAtLeast(page, parts);
}
const keptAtLeast = (page, parts) => page.waitFor(`(async () => (await (${keptKorean})()).parts >= ${parts} || null)()`, { ...SPLIT_TIMEOUT, message: `${parts} parts of the book kept` });

/** The book open and finished: words on screen, the loading page gone, the pack's worker ended. */
async function bookReady(page) {
  await page.waitForBook(SPLIT_TIMEOUT);
  await page.waitFor(() => (window.__e2e.words().length > 0 && !document.querySelector('.hl-loading-overlay.first')) || null, { ...SPLIT_TIMEOUT, message: 'the loading page gone' });
}

/** Whether a pack's worker ever held the turn from now on, asked with window.__packRan. */
const WATCH_PACK = `window.__packRan = false; setInterval(() => { if ((${packRuns})()) window.__packRan = true; }, 50);`;

export async function theBookWaitsUnderOneLoadingPageThenOpensAgainWithoutThePack(ctx) {
  const page = await koreanReader(ctx);
  // A frame at a time: the loading page's bar and step, and whether any of the book's words were in the page yet.
  await page.evaluate(() => {
    window.__seen = [];
    (function look() {
      const overlay = document.querySelector('.hl-loading-overlay.first:not(.lifting)');
      const bar = overlay?.querySelector('.hl-opening-bar b');
      if (bar) window.__seen.push({ bar: parseFloat(bar.style.width), step: overlay.querySelector('[aria-current]')?.textContent ?? '', words: window.__e2e.words().length });
      requestAnimationFrame(look);
    })();
  });
  await openUntilKept(page, 1);
  assert.equal(await page.evaluate(words), 0, 'no page of the book while the pack splits it');
  assert.equal(await page.evaluate(covered), true, 'the loading page is up');
  await bookReady(page);
  const seen = await page.evaluate(() => window.__seen);
  assert.ok(seen.some(({ step }) => step === 'Getting the Korean language pack ready' || step.startsWith('Downloading the Korean language pack')), 'the step names the pack');
  const back = seen.findIndex(({ bar }, i) => i > 0 && bar < seen[i - 1].bar - 0.5);
  assert.equal(back, -1, `the bar never goes back: ${JSON.stringify(seen.slice(Math.max(0, back - 2), back + 2))}`);
  assert.equal((await kept(page)).complete, true, 'the whole book is kept on the device');

  // Read on, then open it again: the same place, without the pack.
  await page.goToChapter('3');
  await page.waitForBookKept();
  await page.waitForPlaceKept();
  const place = await page.evaluate(() => JSON.parse(localStorage.getItem('hilight-book-positions'))[0].sectionIndex);
  await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: WATCH_PACK });
  await page.reload();
  await bookReady(page);
  await page.settled({ atLeast: 1500 });
  assert.equal(await page.evaluate(() => window.__packRan), false, 'the pack did not run again');
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('hilight-book-positions'))[0].sectionIndex), place, 'the place is kept');
}

export async function loadedAgainOfflineItGoesOnFromWhereItGotTo(ctx) {
  const page = await koreanReader(ctx);
  await page.waitForOfflineReady();
  await openUntilKept(page, 2);
  await page.setOffline(true);
  const before = await kept(page);
  assert.equal(before.complete, false, 'cut short partway');
  // A page left and loaded again, twice, with no connection.
  for (let time = 1; time <= 2; time++) {
    await page.reload({ timeout: 30_000 });
    await page.waitFor((title) => document.querySelector('.hl-opening-title')?.textContent === title || null, { timeout: 15_000, message: 'the loading page names the book' }, LONG_KOREAN_TITLE);
    assert.ok((await kept(page)).parts >= before.parts, 'what was kept stays');
    if (time === 1) await keptAtLeast(page, before.parts + 1);
  }
  await bookReady(page);
  assert.equal((await kept(page)).complete, true, 'the whole book is split in the end');
  assert.equal(await page.evaluate(() => document.querySelector('.error-toast')?.textContent ?? null), null, 'nothing went wrong');
}

export async function anotherBookOrHomeMeanwhileIsWhatTheReaderSees(ctx) {
  const page = await koreanReader(ctx);
  await page.openBook(ctx.books.spanish);
  await page.waitForBookKept();
  // Over a book already open: the loading page stands there, not that book.
  await openUntilKept(page, 1);
  assert.equal(await page.evaluate(covered), true, 'the loading page is up in place of the book before');
  await page.setInputFiles(inputFor, [ctx.books.spanish]);
  await bookReady(page);
  await page.waitFor(`(${packRuns})() === null || null`, { timeout: 30_000, message: 'the pack ends once its book is left' });
  await page.settled({ atLeast: 1500 });
  const heading = () => document.querySelector('#reader-area h1')?.textContent ?? '';
  assert.notEqual(await page.evaluate(heading), LONG_KOREAN_TITLE, 'the book chosen last stays');
  const left = await kept(page);
  assert.equal(left.complete, false, 'the long book was left partway');

  // Chosen again it goes on, and Home leaves it: it does not come up over the start page.
  await openUntilKept(page, left.parts + 1);
  await page.evaluate(() => document.querySelector('#btn-shelf').click());
  await page.clickButton('Home', { within: '#shelf' });
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the start page' });
  await page.waitFor(`(${packRuns})() === null || null`, { timeout: 30_000, message: 'the pack ends once its book is left' });
  await page.settled({ atLeast: 1500 });
  assert.equal(await page.evaluate(words), 0, 'the start page stays');
  assert.equal(await page.evaluate(() => document.querySelector('.hl-loading-overlay.first')), null, 'no loading page is left');

  // And it is on the shelf, to go on with.
  await page.setInputFiles(inputFor, [longKoreanBook()]);
  await bookReady(page);
  assert.equal(await page.evaluate(heading), LONG_KOREAN_TITLE);
  assert.equal((await kept(page)).complete, true, 'the whole book is split');
}

export async function aPackThatDoesNotDownloadLeavesTheBookToRead(ctx) {
  const page = await koreanReader(ctx);
  // The browser's own cache stays out of it (see download-cut.e2e.mjs).
  await page.session.send('Network.enable');
  await page.session.send('Network.setCacheDisabled', { cacheDisabled: true });
  const cut = cutRequests(page, model.files[1].name);
  await page.openBook(longKoreanBook(), { timeout: 60_000 });
  const said = await page.waitFor(() => document.querySelector('.error-toast')?.textContent ?? null, { timeout: 60_000, message: 'the message that the download failed' });
  assert.match(said, /Could not download the Korean language pack\. Check your internet connection, then press Try again\./);
  await bookReady(page);
  cut.restore();
  await page.clickButton('Try again', { within: '.error-toast' });
  await page.waitFor(`(async () => (await (${keptKorean})()).complete || null)()`, { ...SPLIT_TIMEOUT, message: 'the book split after Try again' });
  await bookReady(page);
}
