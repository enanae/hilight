/**
 * HiLight in two tabs at once (Ane, 25 Dec 2026: "how do multiple tabs work with memory, especially if one tab is running
 * korean and the other another heavy language pack?"). Each tab has a page process and a language pack of its own. A tab
 * out of sight gives its pack's memory back, on a phone even in the middle of a book, and goes on from there once it is
 * seen; and a tab that the phone closed comes back with its own book, not with the one opened last in another tab.
 *
 * Headless Chrome calls every tab visible, so the tests say themselves which one the reader sees.
 */
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { longKoreanBook } from './fixtures/long-korean-book.mjs';
import { keptKorean, koreanReader } from './lib/korean-pack.mjs';
import { watchPackWorkers } from './lib/pack-workers.mjs';

export const knownDefects = {};
export const timeouts = { aPhoneTabOutOfSightRestsAndGoesOnFromThere: 300_000, aLaptopTabOutOfSightGoesOnThenGivesTheMemoryBack: 300_000 };

const KOREAN = new URL('../tests/fixtures/bang-jeonghwan.epub', import.meta.url).pathname;
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';

const show = (page, visibility) =>
  page.evaluate((now) => {
    Object.defineProperty(document, 'visibilityState', { value: now, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  }, visibility);

const title = () => document.querySelector('#book-title')?.textContent.trim() ?? '';
const packReady = () => window.__e2e?.words?.().length > 0 && document.querySelector('.language-pack-progress, [data-hl-finishing]') === null;

/** Chooses the file, without waiting for the book: its language pack is to be met while it splits it. */
const startOpening = (page, path) => page.setInputFiles('input[type="file"][accept*=".epub"]', [path]);

/** Waits in the test, not in the page, for the number of pack workers. */
async function untilWorkers(count, wanted, message, ms = 10_000) {
  const end = Date.now() + ms;
  while (count() !== wanted && Date.now() < end) await sleep(50);
  assert.equal(count(), wanted, message);
}

export async function eachTabComesBackWithItsOwnBook(ctx) {
  // Both tabs are opened before either has a book: a new tab of a test starts with the settings of a new reader.
  const first = await ctx.newPage();
  await first.goto(ctx.appUrl);
  const second = await ctx.newPage();
  await second.goto(ctx.appUrl);
  await first.openBook(ctx.books.spanish);
  await first.waitForBookKept();
  const spanish = await first.evaluate(title);
  await second.openBook(ctx.books.german);
  await second.waitForBookKept();
  const german = await second.evaluate(title);
  assert.notEqual(spanish, german);

  await first.reload();
  await first.waitForBook();
  assert.equal(await first.evaluate(title), spanish, 'the first tab shows its own book again');

  // Closed by the phone while the other tab was in front, and opened again.
  await show(first, 'hidden');
  await first.crash();
  await first.goto(ctx.appUrl);
  await first.waitForBook();
  assert.equal(await first.evaluate(title), spanish, 'also after its page was closed');
  await second.reload();
  await second.waitForBook();
  assert.equal(await second.evaluate(title), german, 'and the second tab its own');
}

export async function aPhoneTabOutOfSightRestsAndGoesOnFromThere(ctx) {
  const page = await koreanReader(ctx);
  await page.session.send('Emulation.setUserAgentOverride', { userAgent: IPHONE });
  await page.reload();
  const workers = await watchPackWorkers(page);
  await startOpening(page, longKoreanBook());
  await page.waitFor(`(async () => (await (${keptKorean})()).parts >= 1 || null)()`, { message: 'a part of the book kept', timeout: 120_000 });
  await untilWorkers(workers, 1, 'the pack is splitting the book');

  await show(page, 'hidden');
  await untilWorkers(workers, 0, 'out of sight, the pack ends in the middle of the book', 2_000);
  const kept = (await page.evaluate(keptKorean)).parts;
  await sleep(3_000);
  assert.equal(workers(), 0, 'and does not start again there');
  assert.equal((await page.evaluate(keptKorean)).parts, kept, 'nothing more is split meanwhile');

  await show(page, 'visible');
  await untilWorkers(workers, 1, 'seen again, the pack goes on');
  await page.waitFor(`(async () => (await (${keptKorean})()).complete || null)()`, { message: 'the whole book split and kept', timeout: 200_000 });
  await page.waitFor(packReady, { message: 'the book shown', timeout: 30_000 });
  assert.equal(await page.evaluate(() => document.querySelector('.toast-area')?.textContent ?? ''), '', 'nothing is said of it');

  await show(page, 'hidden');
  await untilWorkers(workers, 0, 'an idle pack ends at once', 2_000);
}

export async function aLaptopTabOutOfSightGoesOnThenGivesTheMemoryBack(ctx) {
  const page = await koreanReader(ctx);
  const workers = await watchPackWorkers(page);
  await startOpening(page, KOREAN);
  await untilWorkers(workers, 1, 'the pack is splitting the book', 60_000);
  await show(page, 'hidden');
  await page.waitFor(`(async () => (await (${keptKorean})()).complete || null)()`, { message: 'the book split out of sight', timeout: 120_000 });
  await page.waitFor(packReady, { message: 'the book ready', timeout: 60_000 });

  await show(page, 'visible');
  const word = await page.evaluate(() => window.__e2e.rect(window.__e2e.words().find((w) => window.__e2e.inView(w))));
  await page.click(word.x, word.y);
  await page.waitFor(() => window.__e2e.popup(), { message: 'the word panel' });
  await show(page, 'hidden');
  await untilWorkers(workers, 0, 'an idle pack ends as soon as the tab is out of sight', 2_000);
}
