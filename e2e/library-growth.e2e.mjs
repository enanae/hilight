/**
 * No action takes more work because the reader has saved more words or keeps more books (Ane, 23 Dec 2026: "design the
 * code for extended use and change"). The same steps are taken in the same long book by a reader with 500 saved words
 * and one with 30,000, and with one book on the shelf and with six.
 *
 * What is compared is how many times each piece of the app's code runs in a step, as Chrome counts it, not how long the
 * step takes: a shared machine makes the same step take twice as long now and then, but the code runs as many times. A
 * piece that runs many thousand times more for the larger library goes through all of the words or books, and is named.
 *
 *   node e2e/run.mjs --files=library-growth.e2e.mjs
 */
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { longBookReader } from './fixtures/long-books.mjs';
import { runsOfEachPiece, startCounting } from './lib/code-runs.mjs';

export const knownDefects = {};
export const timeouts = { noActionGoesThroughAllSavedWords: 600_000, noActionGoesThroughAllBooks: 600_000 };

const FEW_WORDS = 500;
const MANY_WORDS = 30_000;
/**
 * How many more times a piece of code may run for the larger library. A chapter of the book has about 2,000 words, and
 * more of them are marked for the reader with more saved words; going through all the words takes 29,500 more.
 */
const MORE_RUNS_ALLOWED = 10_000;

/** The shelf with `count` books: the book the reader is in, and others opened before it. */
function withBooks(backup, count) {
  const [book] = backup.books;
  const others = Array.from({ length: count - 1 }, (_, i) => ({ ...book, id: `Novela ${i}\n${book.author}`, title: `Novela ${i}`, openedAt: book.openedAt - (i + 1) * 1000 }));
  return { ...backup, books: [book, ...others] };
}

/** Until the page has worked less than 30 ms in a second: what a step set going in the background has ended. */
async function untilIdle(page) {
  const worked = async () => (await page.session.send('Performance.getMetrics')).metrics.find((m) => m.name === 'TaskDuration').value * 1000;
  let before = await worked();
  for (let second = 0; second < 90; second++) {
    await sleep(1000);
    const now = await worked();
    if (now - before < 30) return;
    before = now;
  }
  throw new Error('the page is still working a minute and a half after the step');
}

/** The message that saved words are now listed under their dictionary forms lies over the menu button until it is closed. */
async function closeWhatsNew(page) {
  await page.waitFor(() => document.querySelector('.what-changed'), { timeout: 30_000, message: 'the What’s new message' });
  // A press within moments of the message coming up is taken as meant for something else (unasked.ts).
  await page.settled({ atLeast: 600 });
  await page.clickButton('Close', { within: '.what-changed' });
  await page.waitFor(() => document.querySelector('.what-changed') === null, { message: 'the What’s new message closed' });
}

async function openReader(ctx, { words, books }) {
  const { backup } = longBookReader('es', { words });
  const path = join(tmpdir(), `hilight-growth-${process.pid}-${words}-${books}.json`);
  writeFileSync(path, JSON.stringify(withBooks(backup, books)));
  // With the tables of word forms, as on the site: held back, the Spanish one was read in whichever step the service
  // worker first let it through, once before the counting began and once in the tap.
  const page = await ctx.newPage({ width: 393, height: 852, formTables: 'real' });
  await page.session.send('Performance.enable');
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('.start-back .backup-open-input'), { message: 'Restore from backup on the start screen' });
  await page.setInputFiles('.start-back .backup-open-input', [path]);
  await page.waitFor(() => [...document.querySelectorAll('button')].some((b) => b.textContent.includes('Add from this backup')) || null, { timeout: 120_000, message: 'the backup read' });
  await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent.includes('Add from this backup')).click());
  await page.waitFor(() => document.querySelector('.data-row-message')?.textContent.includes('Added from the backup') || null, { timeout: 180_000, message: 'the backup added' });
  await page.escapeOut({ message: 'Backups closed' });
  await page.clickButton('Continue reading', { timeout: 10_000 });
  await page.waitForBook({ timeout: 60_000 });
  await page.waitFor(() => performance.getEntriesByType('resource').some((r) => r.name.includes('paradigms.es.txt') && r.responseStatus === 200) || null, { timeout: 30_000, message: 'the Spanish table of word forms is fetched ahead' });
  await untilIdle(page);
  await closeWhatsNew(page);
  return page;
}

/** What a reader does most, a step at a time. */
const STEPS = {
  async 'tap a word'(page) {
    const word = await page.evaluate(() => window.__e2e.rect(window.__e2e.words().filter((w) => window.__e2e.inView(w))[4]));
    await page.click(word.x, word.y);
    await page.waitFor(() => window.__e2e.popup(), { message: 'the word panel' });
  },
  async 'mark the word'(page) {
    await page.key('3');
  },
  async 'Next word'(page) {
    await page.clickButton('Next word', { partial: true });
  },
  async 'close the panel'(page) {
    await page.key('Escape');
    await page.waitFor(() => window.__e2e.popup() === null, { message: 'the word panel closed' });
  },
  async 'scroll the page'(page) {
    await page.evaluate(() => document.querySelector('.epub-scroller').scrollBy(0, window.innerHeight * 0.8));
    await page.scrollSettled();
  },
  async 'go to another chapter'(page) {
    await page.goToChapter('3', { message: 'the third chapter' });
  },
};

/** How many times each piece of the app's code runs in each step. */
async function runsInEachStep(ctx, library) {
  const page = await openReader(ctx, library);
  await startCounting(page);
  const steps = new Map();
  for (const [name, take] of Object.entries(STEPS)) {
    await runsOfEachPiece(page);
    await take(page);
    await untilIdle(page);
    steps.set(name, await runsOfEachPiece(page));
  }
  await page.close();
  return steps;
}

/** The pieces of code that run more often for the larger library than anything on the reader's page explains. */
function grown(small, large) {
  const found = [];
  for (const [step, pieces] of large) {
    for (const [piece, runs] of pieces) {
      const before = small.get(step).get(piece) ?? 0;
      if (runs - before > MORE_RUNS_ALLOWED) found.push(`${step}: ${piece} runs ${runs} times, ${before} with the smaller library`);
    }
  }
  return found;
}

async function compare(ctx, small, large) {
  assert.deepEqual(grown(await runsInEachStep(ctx, small), await runsInEachStep(ctx, large)), []);
}

export async function noActionGoesThroughAllSavedWords(ctx) {
  await compare(ctx, { words: FEW_WORDS, books: 1 }, { words: MANY_WORDS, books: 1 });
}

export async function noActionGoesThroughAllBooks(ctx) {
  await compare(ctx, { words: FEW_WORDS, books: 1 }, { words: FEW_WORDS, books: 6 });
}
