/**
 * A brand-new reader's first session, tried hard (break test, 17 Dec 2026): an empty device, a shaky connection,
 * storage the browser keeps from the app, fast double taps.
 *
 * - The reader's code that fails to download once (a phone on a shaky connection, on its first visit, before the
 *   service worker keeps the app's files) is tried again: "Start with this book" opens the book, and a tap made while
 *   the code is still missing opens it once the connection is back. Before, the tap did nothing until a reload.
 */
import assert from 'node:assert/strict';
import { answerSetup, startFromTitlePage, waitForSetup } from './lib/before-reading.mjs';

export const knownDefects = {};

const READER_FAILED = 'Could not load the reader. Check your internet connection. HiLight tries again on its own.';
const messages = () => [...document.querySelectorAll('.message-line-text')].map((m) => m.textContent.trim());

async function startPageWithoutTheReader(ctx) {
  const page = await ctx.newPage({ firstVisit: true, sortFirst: true, titlePage: true });
  await page.session.send('Network.setBlockedURLs', { urls: ['*/assets/reading-part-*.js'] });
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('[aria-label^="Language you are learning"]'), { message: 'the start page' });
  await page.waitFor(() => [...document.querySelectorAll('.message-line-text')].some((x) => x.textContent.startsWith('Could not load the reader')), { message: 'the reader could not load' });
  return page;
}

const pressStart = (page) => page.evaluate(() => window.__e2e.button('Start with this book', document, true).click());

async function intoTheBook(page) {
  await answerSetup(page, 'New to');
  await startFromTitlePage(page);
  await page.waitFor(() => !window.__e2e.busy() && window.__e2e.words().length > 0, { message: 'the first chapter', timeout: 15_000 });
}

export async function phoneReaderThatFailedToDownloadOnceStillOpensTheFreeBook(ctx) {
  const page = await startPageWithoutTheReader(ctx);
  await page.session.send('Network.setBlockedURLs', { urls: [] });
  await pressStart(page);
  await waitForSetup(page);
  await intoTheBook(page);
  assert.deepEqual(
    (await page.evaluate(messages)).filter((m) => m === READER_FAILED || /could not load/i.test(m)),
    [],
    'no message about the reader once it has come',
  );
}

export async function phoneFreeBookTappedWhileTheReaderIsMissingOpensOnceItComes(ctx) {
  const page = await startPageWithoutTheReader(ctx);
  // Still missing when the book is chosen: the tap tries again, and the book's opening shows while it waits.
  await pressStart(page);
  await page.waitFor(() => !document.querySelector('[aria-label^="Language you are learning"]')?.checkVisibility(), { message: 'the start page gives way to the opening book' });
  await page.session.send('Network.setBlockedURLs', { urls: [] });
  // Tried again on its own after a few seconds, with no reload and no second tap.
  await page.waitFor(() => document.querySelector('dialog.before-page[open]'), { message: 'the setup page, once the reader came', timeout: 20_000 });
  await intoTheBook(page);
}

/** The middle of a button and whether a finger there touches it (and not a message lying over it). */
const startButtonReachable = () => {
  const b = window.__e2e.button('Start with this book', document, true);
  const r = b.getBoundingClientRect();
  const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, reachable: b === hit || b.contains(hit), hit: hit?.className ?? null };
};

export async function phoneAMessageOnTheStartPageLeavesStartWithThisBookFree(ctx) {
  // A browser that keeps no storage for the app (some private windows): the start page says so at once.
  const page = await ctx.newPage({ firstVisit: true, sortFirst: true, titlePage: true });
  await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: `try { Object.defineProperty(window, 'indexedDB', { get: () => undefined }); } catch {}` });
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('.message-line-text')?.textContent.includes("can't save"), { message: "the message that HiLight can't save" });
  await page.settled({ quietMs: 300 });
  const start = await page.evaluate(startButtonReachable);
  assert.ok(start.reachable, `a finger on Start with this book touches the button, not ${start.hit}`);
  const line = await page.evaluate(() => document.querySelector('.message-line').getBoundingClientRect().bottom);
  const band = await page.evaluate(() => document.querySelector('.start-band').getBoundingClientRect().top);
  assert.ok(line <= band, `the message sits above the band (its foot at ${line}, the band's top at ${band})`);
  await page.click(start.x, start.y);
  await waitForSetup(page);
  await intoTheBook(page);
}
