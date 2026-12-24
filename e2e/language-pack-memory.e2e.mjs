/**
 * The Korean language pack gives its memory back while the reader reads (Ane, 14 Dec 2026: reading Korean on her
 * iPhone, the screen went white and the page started over). Kiwi holds about 650 MB in its worker, the page about
 * 1 GB in all with it, and an iPhone closes a page that big. So once the book is split and the worker has gone
 * unasked for a while, it is ended (SleepingWorker in src/text/analysers/prepared.ts), and stepping through the
 * words with Next word, which looks up each word, its sentence and its dictionary form, must not start it again.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';

export const knownDefects = {};
export const timeouts = { koreanPackGivesItsMemoryBackWhileReading: 300_000, koreanBookOpensAgainWithoutThePack: 300_000 };

const KOREAN = new URL('../tests/fixtures/bang-jeonghwan.epub', import.meta.url).pathname;
/** SLEEP_AFTER_MS in prepared.ts, and a little more. */
const SLEEP_AFTER_MS = 20_000;
const STEPS = 30;

/** Every word has a short entry of its own, so each step shows a definition and looks the next words up. */
function anEntryForEveryWord(request) {
  const url = new URL(request.url);
  if (!url.hostname.endsWith('wiktionary.org')) return null;
  if (request.method === 'OPTIONS') return [204, ''];
  const REST = '/api/rest_v1/page/definition/';
  if (!url.pathname.startsWith(REST)) return [200, JSON.stringify({ error: { code: 'missingtitle' } })];
  const word = decodeURIComponent(url.pathname.slice(REST.length));
  return [200, JSON.stringify({ ko: [{ partOfSpeech: 'Noun', language: 'ko', definitions: [{ definition: `the word ${word}` }] }] })];
}

/** Keep count of the page's language pack workers as they start and end; returns the count now. */
async function watchAnalyserWorkers(page) {
  const running = new Set();
  page.session.on('Target.attachedToTarget', ({ sessionId, targetInfo }) => {
    if (/(kiwi|sudachi)\.worker/.test(targetInfo.url)) running.add(sessionId);
  });
  page.session.on('Target.detachedFromTarget', ({ sessionId }) => running.delete(sessionId));
  await page.session.send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: false, flatten: true });
  return () => running.size;
}

/** The memory of Chrome's page processes in MB, for the printed numbers only (where `ps` can tell). */
function pageProcessesMb() {
  try {
    const lines = execFileSync('ps', ['-eo', 'rss=,args='], { encoding: 'utf8' }).split('\n');
    const sizes = lines.filter((line) => line.includes('--type=renderer')).map((line) => Number(line.trim().split(/\s+/)[0]) / 1024);
    return Math.round(Math.max(0, ...sizes));
  } catch {
    return null;
  }
}

export async function koreanPackGivesItsMemoryBackWhileReading(ctx) {
  const page = await ctx.newPage({ width: 393, height: 852 });
  page.answerOutside(anEntryForEveryWord);
  const analyserWorkers = await watchAnalyserWorkers(page);
  await page.goto(ctx.appUrl);
  await page.evaluate(() => localStorage.setItem('hilight-analysers', JSON.stringify({ ko: 'yes' })));
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(KOREAN, { timeout: 60_000 });
  await page.waitFor(() => document.querySelector('.language-pack-progress, [data-hl-finishing]') === null, { timeout: 180_000, message: 'the Korean language pack ready' });
  assert.equal(analyserWorkers(), 1, 'Kiwi runs in its worker while the book is split');
  const withPack = pageProcessesMb();

  const deadline = Date.now() + SLEEP_AFTER_MS + 40_000;
  while ((analyserWorkers()) > 0 && Date.now() < deadline) await sleep(1000);
  assert.equal(analyserWorkers(), 0, 'the Kiwi worker ends once the book is split and it has gone unasked a while');
  const asleep = pageProcessesMb();

  const first = await page.evaluate(() => window.__e2e.rect(window.__e2e.words().find((w) => window.__e2e.inView(w))));
  await page.click(first.x, first.y);
  await page.waitFor(() => window.__e2e.popup(), { message: 'the word panel' });
  for (let i = 0; i < STEPS; i++) {
    await page.clickButton('Next word', { partial: true });
    await sleep(400);
    assert.equal(analyserWorkers(), 0, `reading on (Next word ${i + 1}) does not start Kiwi again`);
  }
  if (withPack !== null && asleep !== null) {
    ctx.measure('page memory with Kiwi running', withPack, 'MB');
    ctx.measure('page memory once Kiwi has ended', asleep, 'MB');
  }
}

/** The words of the first spans on the page by their dictionary forms, as the language pack split them. */
const firstWords = (page) => page.evaluate(() => window.__e2e.words().slice(0, 60).map((span) => span.dataset.word ?? ''));

/**
 * Every launch of the Home Screen app showed "Getting the Korean language pack ready" before the book, for as long as
 * Kiwi took to start and split the whole book again (Ane, 15 Dec 2026). Opened again, a book the pack split before
 * shows its page at once, with the same words, and the pack (its memory) is not started at all
 * (kept-splits.ts, readyForBook in prepared.ts).
 */
export async function koreanBookOpensAgainWithoutThePack(ctx) {
  const page = await ctx.newPage({ width: 393, height: 852 });
  page.answerOutside(anEntryForEveryWord);
  const analyserWorkers = await watchAnalyserWorkers(page);
  await page.goto(ctx.appUrl);
  await page.evaluate(() => localStorage.setItem('hilight-analysers', JSON.stringify({ ko: 'yes' })));
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(KOREAN, { timeout: 60_000 });
  await page.waitFor(() => document.querySelector('.language-pack-progress, [data-hl-finishing]') === null, { timeout: 180_000, message: 'the Korean language pack ready' });
  await page.waitForBookKept();
  // The book's splits, then its dictionary forms', kept on the device: a long split is kept in parts as it goes, and
  // the last part of the dictionary forms says they are all there.
  await page.waitFor(
    async () => {
      const cache = await caches.open('hilight-book-splits');
      const parts = (await cache.keys()).filter((request) => /\/ko\/kiwi-[^/]+\/[^/]+\/\d+$/.test(request.url));
      const whole = await Promise.all(parts.map(async (request) => (await (await cache.match(request)).json()).forms === 'all'));
      return whole.includes(true) && (await cache.keys()).some((request) => request.url.endsWith('/ko/names'));
    },
    { timeout: 120_000, message: 'the book’s splits kept on the device, and its name' },
  );
  const before = await firstWords(page);

  await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: `new MutationObserver(() => { window.__waitedForPack ||= /language pack/.test(document.querySelector('.hl-opening-steps [aria-current="step"]')?.textContent ?? ''); }).observe(document, { childList: true, subtree: true, attributes: true, characterData: true });` });
  const started = Date.now();
  await page.reload();
  await page.waitFor(() => window.__e2e?.words?.().length > 0 && document.querySelector('.language-pack-progress, [data-hl-finishing]') === null, { timeout: 30_000, message: 'the book’s page after the launch' });
  const shownAfter = Date.now() - started;
  ctx.measure('Korean book shown again after a launch', shownAfter, 'ms');
  assert.deepEqual(await firstWords(page), before, 'the page’s words are split as the language pack split them');
  assert.equal(await page.evaluate(() => window.__waitedForPack ?? false), false, 'the page is drawn with the language pack’s words from the start, not a second time once the pack is ready');
  await sleep(5_000);
  assert.equal(analyserWorkers(), 0, 'the language pack is not started for a book it split before');
  assert.ok(shownAfter < 10_000, `the book shows again in ${shownAfter} ms`);
}
