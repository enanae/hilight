/**
 * Reopening the app with a long book and months of saved words, on a phone (12 Dec 2026, Ane: "a big lagging moment
 * when I reopened the updated app", and the reading stayed laggy for a while). Each time the app opens, a lot happens
 * behind the book: the table of word forms is read and every saved word joined to its dictionary form, the page's
 * levels and saved phrases are drawn again with it, the book is read through for its counts, the tables of forms for
 * Practice are read. Each of these once ran in one piece on the page, from 0.3 to 0.6 s at a phone's speed, while the
 * reader was already scrolling. They now run beside the page (a worker) or a few milliseconds at a time.
 *
 * The rule kept here: once the book's words are on screen, no piece of script holds the page for longer than
 * LIMIT_MS, at phone size with the processor slowed four times and the real tables of forms. The first drawing of the
 * chapter itself (before its words show) is not counted.
 */
import assert from 'node:assert/strict';
import { openFullReader, PHONE } from './lib/full-reader.mjs';

export const knownDefects = {};
/** Timed against fixed budgets: run alone, not beside other runs (run.mjs, --jobs). */
export const runsAlone = true;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const SLOWER = 4;
/** On 12 Dec the longest after the words showed was about 100 ms; before the fix, 390 to 610 ms. */
const LIMIT_MS = 250;
/** How long after the book shows the page is watched: by then everything an opening starts is done. */
const WATCH_MS = 12_000;

/** Put in every page before its scripts: the long frames' scripts, and when the book's words first showed. */
const WATCH = `(() => {
  const w = { scripts: [], wordsAt: null };
  window.__reopen = w;
  new PerformanceObserver((list) => {
    for (const frame of list.getEntries())
      for (const s of frame.scripts ?? []) w.scripts.push({ start: Math.round(s.startTime), ms: Math.round(s.duration), what: s.invoker + ' ' + (s.sourceURL || '').split('/').pop() + ':' + s.sourceCharPosition });
  }).observe({ type: 'long-animation-frame', buffered: true });
  const look = (t) => {
    if (w.wordsAt === null && window.__e2e?.words?.().some((span) => window.__e2e.inView(span))) w.wordsAt = Math.round(t);
    if (w.wordsAt === null) requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
})();`;

/** Reopen once and watch: when the book's words showed, and the scripts after that, longest first. */
async function scriptsAfterReopening(page) {
  await page.reload({ timeout: 60_000 });
  await page.waitFor(() => window.__reopen?.wordsAt !== null && window.__reopen?.wordsAt !== undefined, { timeout: 60_000, message: 'the book’s words on screen after reopening' });
  await sleep(WATCH_MS);
  const { scripts, wordsAt } = await page.evaluate(() => window.__reopen);
  return { wordsAt, after: scripts.filter((s) => s.start >= wordsAt).sort((a, b) => b.ms - a.ms) };
}

export async function reopeningWithALongBookNeverHoldsThePage(ctx) {
  const page = await openFullReader(ctx, { ...PHONE, formTables: 'real' });
  // Let the first opening store the tables and the book, as a reader's earlier visits did.
  await sleep(4000);
  await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: WATCH });
  await page.session.send('Emulation.setCPUThrottlingRate', { rate: SLOWER });
  const isOver = ({ ms }) => ms > LIMIT_MS;
  try {
    let reopened = await scriptsAfterReopening(page);
    // A busy machine can hold one script up (251 ms on GitHub, 25 Dec 2026, on code that passed before and after). Slow
    // code is slow each time, so it must be over the limit twice.
    if (reopened.after.some(isOver)) reopened = await scriptsAfterReopening(page);
    const { wordsAt, after } = reopened;
    ctx.measure('reopen: longest script after the words showed', after[0]?.ms ?? 0, 'ms');
    ctx.measure('reopen: words on screen', wordsAt, 'ms');
    assert.deepEqual(after.filter(isOver), [], `after the book showed (${wordsAt} ms), these held the page for over ${LIMIT_MS} ms at ${SLOWER}x slower, reopened twice`);
  } finally {
    await page.session.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  }
}

/**
 * 13 Dec (Ane, "still insanely laggy"): soon after reopening, the first Next word froze the page for 3 s at phone
 * speed, because the word panel built the list of every form of every word in the tables on the spot. That list is
 * now made in pieces while the tables load. The rule: a tap and the Next word presses after it, a few seconds after
 * reopening, never hold the page longer than STEP_LIMIT_MS (before the fix: 3,075 ms; after: about 200-400 ms).
 */
const STEP_LIMIT_MS = 800;
const STEPS = 4;

export async function steppingSoonAfterReopeningNeverFreezes(ctx) {
  const page = await openFullReader(ctx, { ...PHONE, formTables: 'real' });
  await sleep(4000);
  await page.session.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `window.__frames = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__frames.push({ t: e.startTime, d: e.duration }); }).observe({ type: 'long-animation-frame', buffered: true });`,
  });
  await page.session.send('Emulation.setCPUThrottlingRate', { rate: SLOWER });
  try {
    await page.reload({ timeout: 60_000 });
    await page.waitFor(() => window.__e2e?.words?.().some((s) => window.__e2e.inView(s)), { timeout: 60_000, message: 'words on screen after reopening' });
    await sleep(3000);
    const word = await page.evaluate(() => {
      const span = window.__e2e.words().find((s) => window.__e2e.inView(s) && s.getBoundingClientRect().top > 150 && s.getBoundingClientRect().top < 300 && s.dataset.word?.length > 3);
      return window.__e2e.rect(span);
    });
    const from = await page.evaluate(() => performance.now());
    await page.click(word.x, word.y);
    await page.waitFor(() => window.__e2e.popup()?.querySelector('.word-panel-low-word'), { timeout: 60_000, message: 'the word panel' });
    for (let i = 0; i < STEPS; i++) {
      await sleep(600);
      await page.nextWord();
    }
    const longest = await page.evaluate((t) => Math.max(0, ...window.__frames.filter((e) => e.t + e.d >= t).map((e) => e.d)), from);
    ctx.measure('reopen: longest frame while stepping', Math.round(longest), 'ms');
    assert.ok(longest <= STEP_LIMIT_MS, `a frame of ${Math.round(longest)} ms while tapping and pressing Next word soon after reopening (limit ${STEP_LIMIT_MS} ms at ${SLOWER}x slower)`);
  } finally {
    await page.session.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  }
}
