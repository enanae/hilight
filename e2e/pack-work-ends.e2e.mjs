/**
 * With a language pack, looking a word up ends: the page asks the pack for a few splits, then for no more, and its
 * memory stays where it was. On 23 Dec 2026 a word opened in a Japanese or Chinese book asked for its own split again
 * without end, and the tab grew past 3 GB in seconds (prepared.ts, readKept).
 *
 * Each pack is walked the same way, as each has its own answers and its own words to ask about.
 */
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';

export const knownDefects = {};
export const timeouts = { chinesePackComesToRest: 150_000, japanesePackComesToRest: 150_000, largerJapanesePackComesToRest: 240_000, koreanPackComesToRest: 240_000 };

const book = (name) => new URL(`../tests/fixtures/${name}.epub`, import.meta.url).pathname;

/** How much more of the page's memory the steps may take, in MB: they take about 10; the fault took 3,000. */
const MORE_MEMORY_MB = 60;
/** How many times the steps may ask the pack: a few for each word looked up. */
const REQUESTS = 60;
/** The page answers within this, however busy: a page that asks itself again without end never does. */
const ANSWERS_WITHIN_MS = 10_000;

/** Put in the page before its scripts: counts the requests for splits sent to a pack's worker. */
const COUNT_REQUESTS = `
  window.__splitRequests = 0;
  const post = Worker.prototype.postMessage;
  Worker.prototype.postMessage = function (message, ...rest) {
    if (message?.type === 'analyse') window.__splitRequests++;
    return post.call(this, message, ...rest);
  };
`;

/** How many times the pack was asked so far, and the page's memory in MB, without what the browser can throw away. */
async function state(page, after) {
  const read = (async () => {
    await page.session.send('HeapProfiler.collectGarbage');
    return { requests: await page.evaluate(() => window.__splitRequests), memory: Math.round((await page.memory()).jsHeapUsed / 1e6) };
  })();
  const stuck = sleep(ANSWERS_WITHIN_MS).then(() => null);
  const now = await Promise.race([read.catch(() => null), stuck]);
  assert.ok(now, `the page answers within ${ANSWERS_WITHIN_MS / 1000} seconds after ${after}`);
  return now;
}

/** Wait until the pack has been asked for nothing for 3 seconds. */
async function atRest(page, after) {
  let last = await state(page, after);
  for (let tries = 0; tries < 15; tries++) {
    await sleep(3000);
    const now = await state(page, after);
    if (now.requests === last.requests) return now;
    last = now;
  }
  throw new Error(`the pack is still asked for splits 45 seconds after ${after}`);
}

async function lookWordsUp(ctx, { language, file, wordData }) {
  const page = await ctx.newPage({ width: 393, height: 852 });
  await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: COUNT_REQUESTS });
  await page.goto(ctx.appUrl);
  await page.evaluate(
    (code, data) => {
      localStorage.setItem('hilight-analysers', JSON.stringify({ [code]: 'yes' }));
      if (data) localStorage.setItem('hilight-japanese-word-data', data);
    },
    language,
    wordData ?? null,
  );
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(file, { timeout: 60_000 });
  await page.waitFor(() => document.querySelector('.language-pack-progress, [data-hl-finishing]') === null, { timeout: 180_000, message: 'the language pack ready' });
  const before = await atRest(page, 'the book was opened');
  assert.ok(before.requests > 0, 'the pack split the book');

  const word = await page.evaluate(() => window.__e2e.rect(window.__e2e.words().find((span) => window.__e2e.inView(span) && span.textContent.length > 1)));
  await page.click(word.x, word.y);
  await page.waitFor(() => window.__e2e.popup(), { message: 'the word panel' });
  await atRest(page, 'a word was tapped');
  for (let i = 0; i < 3; i++) {
    await page.clickButton('Next word', { partial: true });
    await sleep(500);
  }
  await atRest(page, 'Next word');
  await page.clickButton('Open in Vocabulary', { within: '.hl-popup' });
  await page.waitFor(() => document.querySelector('#vocab-panel.open .vt-word'), { timeout: 30_000, message: 'the word’s page in Vocabulary' });
  const after = await atRest(page, 'the word’s page was opened');

  ctx.measure(`${language}: requests to the pack after opening the book`, after.requests - before.requests, 'requests');
  ctx.measure(`${language}: memory gained`, after.memory - before.memory, 'MB');
  assert.ok(after.requests - before.requests <= REQUESTS, `${after.requests - before.requests} requests to the pack for five words looked up`);
  assert.ok(after.memory - before.memory <= MORE_MEMORY_MB, `the page grew from ${before.memory} to ${after.memory} MB`);
}

export async function chinesePackComesToRest(ctx) {
  await lookWordsUp(ctx, { language: 'zh', file: ctx.books.chinese });
}

export async function japanesePackComesToRest(ctx) {
  await lookWordsUp(ctx, { language: 'ja', file: book('rashomon'), wordData: 'ipadic' });
}

export async function largerJapanesePackComesToRest(ctx) {
  await lookWordsUp(ctx, { language: 'ja', file: book('rashomon'), wordData: 'sudachi' });
}

export async function koreanPackComesToRest(ctx) {
  await lookWordsUp(ctx, { language: 'ko', file: book('bang-jeonghwan') });
}
