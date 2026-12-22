/**
 * After the page is closed while it is on screen, as iOS closes a page that holds too much memory (src/app/crash-guard.ts):
 * the next visit is light and says so; after two in a row, the start page opens instead of the book, with a button
 * to open it again. A reload, or a second tab, is not an unexpected close. The renderer is crashed with DevTools'
 * Page.crash, which, like iOS, lets the page run no more script.
 */
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';

export const knownDefects = {};

const toast = () => document.querySelector('.action-toast')?.textContent ?? '';

async function crashAndReopen(page, ctx) {
  // Never answered: the page is gone.
  void page.session.send('Page.crash').catch(() => {});
  await sleep(1000);
  await page.goto(ctx.appUrl);
}

export async function aPageClosedWhileReadingOpensLightThenOnTheStartPage(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await page.settled({ atLeast: 300 });

  // A reload is no unexpected close.
  await page.reload();
  await page.waitForBook({ timeout: 30_000 });
  await page.settled({ atLeast: 1000 });
  assert.doesNotMatch(await page.evaluate(toast), /closed unexpectedly/, 'nothing said after a reload');

  await crashAndReopen(page, ctx);
  await page.waitForBook({ timeout: 30_000 });
  await page.waitFor(() => document.querySelector('.action-toast')?.textContent.includes('closed unexpectedly') || null, { timeout: 15_000, message: 'the message after the first close' });
  assert.match(await page.evaluate(toast), /HiLight closed unexpectedly\. To use less memory, HiLight has turned off language packs and voices\./);
  assert.match(await page.evaluate(toast), /Turn them back on/);

  await crashAndReopen(page, ctx);
  await page.waitFor(() => document.querySelector('.action-toast')?.textContent.includes('twice') || null, { timeout: 15_000, message: 'the message after the second close' });
  assert.match(await page.evaluate(toast), /HiLight closed unexpectedly twice while you were reading .+\. Your words are saved\./);
  assert.equal(await page.evaluate(() => window.__e2e.words().length), 0, 'the start page, not the book');

  // A message that came up on its own takes no press in its first half second (unasked.ts): read first, as a reader does.
  await page.settled({ atLeast: 600 });
  await page.clickButton('Open the book again');
  await page.waitForBook({ timeout: 30_000 });
}

export async function aSecondTabIsNoUnexpectedClose(ctx) {
  const first = await ctx.newPage();
  await first.goto(ctx.appUrl);
  await first.openBook(ctx.books.spanish);
  await first.settled({ atLeast: 300 });
  const second = await ctx.newPage();
  await second.goto(ctx.appUrl);
  await second.settled({ atLeast: 2000 });
  assert.doesNotMatch(await second.evaluate(toast), /closed unexpectedly/, 'the first tab is still open');
}

/** The big worker this page's tab holds, as crash-guard.ts keeps it. */
const holders = () => Object.values(JSON.parse(localStorage.getItem('hilight-in-use') ?? '{"tabs":{}}').tabs).map((tab) => tab.holder?.kind ?? null);
const packRuns = () => Object.values(JSON.parse(localStorage.getItem('hilight-in-use') ?? '{"tabs":{}}').tabs).some((tab) => tab.holder?.kind === 'pack') || null;

export async function aCloseWhileTheKoreanPackRunsReopensWithoutIt(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.evaluate(() => localStorage.setItem('hilight-analysers', JSON.stringify({ ko: 'yes' })));
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(new URL('../tests/fixtures/bang-jeonghwan.epub', import.meta.url).pathname);
  await page.waitFor(() => document.querySelector('.language-pack-progress, [data-hl-finishing]') === null, { message: 'the language pack loaded', timeout: 90_000 });
  await page.waitFor(packRuns, { message: 'the Korean pack holding the turn', timeout: 30_000 });

  await crashAndReopen(page, ctx);
  await page.waitForBook({ timeout: 30_000 });
  await page.waitFor(() => document.querySelector('.action-toast')?.textContent.includes('closed unexpectedly') || null, { timeout: 15_000, message: 'the message' });
  assert.match(await page.evaluate(toast), /HiLight closed unexpectedly while the Korean language pack was in use\. To use less memory, HiLight has turned the language pack off\./);
  // Reading on starts no pack.
  const word = await page.evaluate(() => window.__e2e.rect(window.__e2e.words().find((w) => window.__e2e.inView(w))));
  await page.click(word.x, word.y);
  await page.waitFor(() => window.__e2e.popup(), { message: 'the word panel' });
  await sleep(3000);
  assert.ok(!(await page.evaluate(holders)).includes('pack'), 'no language pack runs on a light visit');

  await page.key('Escape');
  await page.waitFor(() => [...document.querySelectorAll('.action-toast button')].some((b) => b.textContent.includes('Turn it back on')) || null, { message: 'the offer back' });
  // A message that came up on its own takes no press in its first half second (unasked.ts): read first, as a reader does.
  await page.settled({ atLeast: 600 });
  await page.clickButton('Turn it back on');
  await page.waitFor(packRuns, { message: 'the Korean pack running again', timeout: 60_000 });
}
