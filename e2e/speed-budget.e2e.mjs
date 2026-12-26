/**
 * The speed budget (13 Dec 2026, Ane: "page got laggy again with those updates ... keep track of these things so it
 * doesn't keep happening AFTER the update goes out"). Each PR that changes the app runs this before it merges.
 *
 * One reader's minute, on a phone with the processor slowed four times, with the full-size book, the well-used
 * reader's 4,000 saved words and the real tables of word forms (the case of Ane's Spanish Harry Potter):
 *   reopen the app on the book, tap a word, press Next word a few times, press a level, close the panel, scroll the
 *   page with the finger, tap another word, open Vocabulary from it.
 * The browser's own record of long frames (Long Animation Frames) is kept for each step. A step fails when one frame
 * holds the page longer than its budget, or when the page is blocked for longer than its budget in all (the time each
 * long frame went past 50 ms, added up: what the reader feels as lag).
 *
 * The budgets sit about a third above the worst median main measured on 13 Dec 2026 (cloud and GitHub's machines,
 * three rounds each), so ordinary noise passes and a real slowdown fails. If a change must make a step slower, say so in its PR and raise the budget here, with the
 * reason, in the same PR. See docs/speed-budget.md.
 *
 *   node e2e/run.mjs --files=speed-budget.e2e.mjs
 * The minute runs three times (SPEED_ROUNDS to change it) and each step is judged by its median. The step that draws the
 * page after reopening is judged by its shortest try as well (`lowest`, see BUDGETS).
 */
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { closeAll, LAPTOP, openFullReader, PHONE } from './lib/full-reader.mjs';

export const knownDefects = {};
/** Timed against fixed budgets: run alone, not beside other runs (run.mjs, --jobs). */
export const runsAlone = true;
export const timeouts = { aReadersMinuteStaysWithinTheSpeedBudget: 600_000, laptopWheelScrollingStaysSmooth: 300_000 };

const SLOWER = 4;
const ROUNDS = Number(process.env.SPEED_ROUNDS ?? 3);

const REOPEN = 'reopen, after the words show';
/** The app is reopened at most this many times to find the shortest time its page takes to be drawn. */
const MOST_REOPENINGS = 10;

/**
 * Per step: the longest frame (ms) and the time blocked in all (ms), at 4x slower. See the table this test prints for
 * what main measures; the budgets are set from those numbers (docs/speed-budget.md).
 */
export const BUDGETS = {
  // One frame draws the page here, and how long it takes swings with the machine: 198 to 574 ms for the same build on a
  // cloud machine, where the median of three went over 350 ms about one time in eight (24 Dec 2026, 112 reopenings of
  // four builds in turns). The shortest of seven stayed between 198 and 259 ms in all 16 runs. So the shortest is what
  // tells a slower app from a busy machine: work added to this frame is in every try. The median still has a budget,
  // for a slowdown that comes only some of the time.
  [REOPEN]: { frame: 500, blocked: 1000, lowest: 270 },
  'tap a word': { frame: 350, blocked: 400 },
  // The word family file is read once the browser is idle after reopening, and that often falls here (~400 ms).
  'Next word': { frame: 550, blocked: 1000 },
  'press a level': { frame: 300, blocked: 350 },
  'close the panel': { frame: 500, blocked: 550 },
  'scroll the page': { frame: 200, blocked: 250 },
  'open Vocabulary': { frame: 850, blocked: 1200 },
};

/** Put in the page before its scripts: every long frame, with the step it fell in and its longest script. */
const WATCH = `(() => {
  const w = { step: 'reopen, before the words show', frames: [] };
  window.__speed = w;
  new PerformanceObserver((list) => {
    for (const f of list.getEntries()) {
      const top = [...(f.scripts ?? [])].sort((a, b) => b.duration - a.duration)[0];
      w.frames.push({ step: w.step, ms: Math.round(f.duration), blocked: Math.round(f.blockingDuration ?? Math.max(0, f.duration - 50)),
        what: top ? top.invoker + ' ' + (top.sourceFunctionName || '') + ' ' + (top.sourceURL || '').split('/').pop() + ':' + top.sourceCharPosition : '',
        scripts: (f.scripts ?? []).map((s) => ({ ms: Math.round(s.duration), layout: Math.round(s.forcedStyleAndLayoutDuration), what: s.invoker + ' ' + (s.sourceFunctionName || '') + ' ' + (s.sourceURL || '').split('/').pop() + ':' + s.sourceCharPosition })) });
    }
  }).observe({ type: 'long-animation-frame', buffered: true });
  const look = () => {
    if (window.__e2e?.words?.().some((span) => window.__e2e.inView(span))) w.step = 'reopen, after the words show';
    else requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
})();`;

const step = (page, name) => page.evaluate((name) => (window.__speed.step = name), name);

/** A word in the middle of the screen, away from the bars and the panel; `k` picks another one each time. */
const wordOnScreen = (page, k) =>
  page.evaluate((k) => {
    const spans = window.__e2e.words().filter((s) => window.__e2e.inView(s) && s.dataset.word && s.getBoundingClientRect().top > 140 && s.getBoundingClientRect().top < 320 && s.textContent.length > 3);
    const span = spans[(k * 7) % spans.length];
    return span ? window.__e2e.rect(span) : null;
  }, k);

async function tapAWord(page, k) {
  const word = await wordOnScreen(page, k);
  assert.ok(word, 'a word on screen to tap');
  await page.click(word.x, word.y);
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.word-panel-low-word'), { timeout: 60_000, message: 'the word panel' });
}

async function swipeUp(page, distance) {
  const at = { x: 187, y: 560 };
  await page.touch('touchStart', [{ x: at.x, y: at.y }]);
  for (let i = 1; i <= 12; i++) {
    await page.touch('touchMove', [{ x: at.x, y: at.y - (i * distance) / 12 }]);
    await sleep(16);
  }
  await page.touch('touchEnd', []);
}

/** Reopen the app on the book and let it settle; returns the long frames so far. */
async function reopen(page) {
  await page.reload({ timeout: 60_000 });
  await page.waitFor((name) => window.__speed?.step === name, { timeout: 60_000, message: 'the book’s words on screen after reopening' }, REOPEN);
  await sleep(4000);
  return page.evaluate(() => window.__speed.frames);
}

/** One reader's minute; returns the long frames of each step. */
async function aReadersMinute(page, k) {
  await reopen(page);

  await step(page, 'tap a word');
  await tapAWord(page, k);
  await sleep(1200);

  await step(page, 'Next word');
  for (let i = 0; i < 4; i++) {
    await page.nextWord();
    await sleep(600);
  }

  await step(page, 'press a level');
  const level = await page.evaluate(() => {
    const b = [...document.querySelectorAll('.hl-popup .level-band button')].find((b) => b.getAttribute('aria-pressed') !== 'true');
    return b ? window.__e2e.rect(b) : null;
  });
  assert.ok(level, 'a level button in the word panel');
  await page.click(level.x, level.y);
  await sleep(1500);

  await step(page, 'close the panel');
  await closeAll(page);
  await sleep(1000);

  await step(page, 'scroll the page');
  for (let i = 0; i < 3; i++) {
    await swipeUp(page, 300);
    await sleep(900);
  }
  await sleep(1200);

  await step(page, 'open Vocabulary');
  await tapAWord(page, k + 1);
  await sleep(800);
  await page.clickButton('Open in Vocabulary', { partial: true });
  await page.waitFor(() => document.querySelector('#vocab-panel.open .vt-word'), { timeout: 60_000, message: 'the word’s page in Vocabulary' });
  await sleep(1500);

  await step(page, 'done');
  return page.evaluate(() => window.__speed.frames);
}

/** The longest frame of a step in one round. */
const longestFrame = (frames, name) => Math.max(0, ...frames.filter((f) => f.step === name).map((f) => f.ms));

/** The shortest time the page takes to be drawn after reopening, over the rounds and, while over its budget, more reopenings. */
async function shortestReopening(page, rounds) {
  const times = rounds.map((round) => longestFrame(round, REOPEN));
  while (Math.min(...times) > BUDGETS[REOPEN].lowest && times.length < MOST_REOPENINGS) times.push(longestFrame(await reopen(page), REOPEN));
  return { lowest: Math.min(...times), times };
}

const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
};

export async function aReadersMinuteStaysWithinTheSpeedBudget(ctx) {
  const page = await openFullReader(ctx, { ...PHONE, formTables: 'real' });
  // Let the first opening store the tables and the book, as a reader's earlier visits did.
  await sleep(4000);
  await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: WATCH });
  await page.session.send('Emulation.setCPUThrottlingRate', { rate: SLOWER });
  const rounds = [];
  let reopened;
  try {
    for (let k = 0; k < ROUNDS; k++) rounds.push(await aReadersMinute(page, k));
    reopened = await shortestReopening(page, rounds);
  } finally {
    await page.session.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  }

  if (process.env.SPEED_DETAIL) {
    for (const f of rounds.flat().filter((f) => f.step === process.env.SPEED_DETAIL || process.env.SPEED_DETAIL === 'all')) console.log(`  ${f.step}: ${f.ms} ms`, JSON.stringify(f.scripts));
  }
  const over = [];
  console.log(`\n  Speed budget, phone at ${SLOWER}x slower (${ROUNDS} round${ROUNDS === 1 ? '' : 's'}): longest frame / blocked in all, against the budget`);
  for (const [name, budget] of Object.entries(BUDGETS)) {
    const frames = rounds.map((round) => round.filter((f) => f.step === name));
    const frame = median(rounds.map((round) => longestFrame(round, name)));
    const blocked = median(frames.map((fs) => fs.reduce((sum, f) => sum + f.blocked, 0)));
    const worst = frames.flat().sort((a, b) => b.ms - a.ms)[0];
    const bad = frame > budget.frame || blocked > budget.blocked;
    console.log(`  ${bad ? 'OVER' : 'ok  '} ${name.padEnd(30)} ${String(frame).padStart(5)} / ${String(blocked).padStart(5)} ms   (budget ${budget.frame} / ${budget.blocked})${worst ? '   longest: ' + worst.what : ''}`);
    ctx.measure(`speed: ${name}, longest frame`, frame, 'ms');
    ctx.measure(`speed: ${name}, blocked`, blocked, 'ms');
    if (bad) over.push(`${name}: longest frame ${frame} ms (budget ${budget.frame}), blocked ${blocked} ms (budget ${budget.blocked}); longest script: ${worst?.what ?? '?'}`);
  }
  const { lowest, times } = reopened;
  const { lowest: lowestBudget } = BUDGETS[REOPEN];
  console.log(`  ${lowest > lowestBudget ? 'OVER' : 'ok  '} ${REOPEN}, shortest of ${times.length}: ${lowest} ms   (budget ${lowestBudget}; ${times.join(', ')})`);
  if (lowest > lowestBudget) over.push(`${REOPEN}: the shortest longest frame of ${times.length} reopenings is ${lowest} ms (budget ${lowestBudget})`);
  assert.deepEqual(over, [], `over the speed budget at ${SLOWER}x slower (see docs/speed-budget.md)`);
}

/**
 * Scrolling the page with a laptop's wheel or trackpad (Ane, 14 Dec 2026: "scrolling on the browser is just a liiiittle
 * bit laggy and i'd like it to be guaranteed smooth always"). Two causes were found, and each has a check here:
 *
 * 1. A wheel listener that may cancel the scroll (not passive), on the book's scroller, anything in it or above it,
 *    makes the browser wait for the page's code before each turn of the wheel moves the text. Without one, the browser
 *    scrolls on its own even while the page is busy. Listeners of that kind are allowed only in vertical text, where the
 *    wheel is turned into sideways scrolling.
 * 2. The work the page does while it scrolls: script, style and layout for a fixed scroll (40 turns of the wheel down
 *    and back up) with the processor slowed four times. Before 14 Dec the bottom bar measured the whole chapter for
 *    "pages left", the message line looked for footers several times a frame and every word on screen read the
 *    screen's size again: main measured about 1,050 ms in the cloud (median, rounds 909-1,087 ms). Afterwards medians
 *    of 550-750 ms (rounds 546-849 ms); the budget sits between the two.
 */
export const WHEEL_BUDGET = { work: 900 };
const WHEEL_ROUNDS = Number(process.env.SPEED_WHEEL_ROUNDS ?? 5);

/** The wheel listeners that may cancel a scroll, on the book's scroller, in it (the book's shadow root too) and above it. */
async function cancelableWheelListeners(page) {
  const targets = ['window', 'document', "document.querySelector('.epub-scroller')"];
  const found = [];
  const seen = new Set();
  for (const expression of targets) {
    const { result } = await page.session.send('Runtime.evaluate', { expression });
    const { listeners } = await page.session.send('DOMDebugger.getEventListeners', { objectId: result.objectId, depth: -1, pierce: true });
    for (const l of listeners) {
      const key = `${l.type} ${l.scriptId}:${l.lineNumber}:${l.columnNumber}`;
      if ((l.type === 'wheel' || l.type === 'mousewheel') && !l.passive && !seen.has(key)) {
        seen.add(key);
        found.push(key);
      }
    }
  }
  // Ancestors of the scroller (the window and document are counted above).
  const ancestors = await page.session.send('Runtime.evaluate', {
    expression: "(() => { const out = []; for (let e = document.querySelector('.epub-scroller')?.parentElement; e; e = e.parentElement) out.push(e); return out; })()",
  });
  const { result: list } = await page.session.send('Runtime.getProperties', { objectId: ancestors.result.objectId, ownProperties: true });
  for (const prop of list.filter((p) => /^\d+$/.test(p.name))) {
    const { listeners } = await page.session.send('DOMDebugger.getEventListeners', { objectId: prop.value.objectId });
    for (const l of listeners) if ((l.type === 'wheel' || l.type === 'mousewheel') && !l.passive) found.push(`${l.type} on an ancestor ${l.scriptId}:${l.lineNumber}:${l.columnNumber}`);
  }
  return found;
}

export async function laptopWheelScrollingStaysSmooth(ctx) {
  const page = await openFullReader(ctx, { ...LAPTOP, formTables: 'real' });
  // Let the opening's work in the background end, as it has for a reader who has been reading a while.
  await sleep(8000);

  assert.deepEqual(await cancelableWheelListeners(page), [], 'no wheel listener that can cancel the scroll on the page, in the book or above it, in text that runs across: each one makes the wheel wait for the page');

  await page.session.send('Performance.enable');
  await page.session.send('Emulation.setCPUThrottlingRate', { rate: SLOWER });
  const metrics = async () => Object.fromEntries((await page.session.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]));
  const at = { x: LAPTOP.width / 2, y: LAPTOP.height / 2 };
  const works = [];
  try {
    // Rounds of the same scroll swing by a third on one machine: five, judged by their median.
    for (let round = 0; round < WHEEL_ROUNDS; round++) {
      await page.mouse('mouseMoved', at.x, at.y);
      await sleep(1500);
      const before = await metrics();
      for (const sign of [1, -1]) {
        for (let i = 0; i < 40; i++) {
          await page.mouse('mouseWheel', at.x, at.y, { deltaX: 0, deltaY: sign * 100 });
          await sleep(16);
        }
        await sleep(800);
      }
      const after = await metrics();
      const ms = (key) => (after[key] - before[key]) * 1000;
      works.push(Math.round(ms('ScriptDuration') + ms('RecalcStyleDuration') + ms('LayoutDuration')));
    }
  } finally {
    await page.session.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  }
  const work = median(works);
  console.log(`\n  Laptop wheel scrolling at ${SLOWER}x slower: script, style and layout ${work} ms (rounds ${works.join(', ')}; budget ${WHEEL_BUDGET.work})`);
  ctx.measure('speed: laptop wheel scrolling, work', work, 'ms');
  assert.ok(work <= WHEEL_BUDGET.work, `scrolling with the wheel made the page work ${work} ms at ${SLOWER}x slower (budget ${WHEEL_BUDGET.work}); run e2e/scroll-probe.e2e.mjs with PROBE_PROFILE=1 to see where it goes (docs/speed-budget.md)`);
}
