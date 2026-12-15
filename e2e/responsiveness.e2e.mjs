/**
 * How quickly the app answers a finger on a phone (thread "Make dragging and scrolling smooth on phone", 4 Dec
 * 2026): at phone size, with the processor slowed four times as a stand-in for a phone, in the section of
 * about 30,000 words. Work on the page's main thread is read from Chrome's own counters (Performance.getMetrics),
 * which cost nothing to keep, and the time from a press to the next frame from the Event Timing API.
 * Every number is printed; the ceilings are loose (several times today's numbers), to catch a return of the
 * causes found then: the word panel drawn again at every move of a finger dragging it, sizes read at every
 * render, and the whole chapter counted again at each mark.
 */
import assert from 'node:assert/strict';

export const knownDefects = {};
/** Timed against fixed budgets: run alone, not beside other runs (run.mjs, --jobs). */
export const runsAlone = true;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const SLOWER = 4;

/** Chrome's counters of main-thread work, in ms, and how many layouts, while `action` runs and `after` ms more. */
async function work(page, action, after = 300) {
  await page.session.send('Performance.enable');
  const read = async () => Object.fromEntries((await page.session.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]));
  const before = await read();
  await action();
  await sleep(after);
  const now = await read();
  const ms = (name) => (now[name] - before[name]) * 1000;
  return { task: ms('TaskDuration'), script: ms('ScriptDuration'), layouts: now.LayoutCount - before.LayoutCount };
}

/** Watch for presses; the returned function gives the longest from a press to the next frame (Event Timing, in steps of 8 ms). */
async function pressToPaint(page) {
  await page.evaluate(() => {
    window.__events = [];
    window.__eventObserver?.disconnect();
    window.__eventObserver = new PerformanceObserver((list) => window.__events.push(...list.getEntries().map((e) => ({ name: e.name, duration: e.duration }))));
    window.__eventObserver.observe({ type: 'event', durationThreshold: 16 });
  });
  return async () => {
    await sleep(400);
    const seen = (await page.evaluate(() => window.__events)).filter((e) => ['pointerdown', 'pointerup', 'click'].includes(e.name));
    // Under the threshold nothing is reported: the press painted within a frame.
    return seen.length ? Math.max(...seen.map((e) => e.duration)) : 16;
  };
}

async function inTheLongSection(ctx) {
  const page = await ctx.newPage({ newReaderDefaults: true });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.large);
  await page.goToChapter('La parte larga');
  await page.waitFor(() => !window.__e2e.busy() && window.__e2e.words().length > 25_000, { timeout: 60_000, message: 'the long section marked' });
  // Once marked, the section's far paragraphs are laid out a slice a frame in the background (late-layout.ts
  // layOutSome; the speed budget judges that work). The presses and the scroll below are timed after it, so that what
  // is measured is their own work: timed while it ran, the scroll's count swung from 0.3 to 1.7 s with how many
  // slices fell inside it.
  await page.waitFor(() => window.__e2e.root().querySelector('.book-content p:not([data-hl-laid])') === null, { timeout: 60_000, message: 'the long section laid out' });
  await sleep(1000);
  return page;
}

/** A word on screen in the upper part of the page, clear of the sheet that opens below it. */
const wordOnScreen = (page) =>
  page.evaluate(() => {
    const span = window.__e2e.words().find((s) => window.__e2e.inView(s) && s.dataset.word && s.getBoundingClientRect().top > 120 && s.getBoundingClientRect().top < 300);
    return { ...window.__e2e.rect(span), word: span.dataset.word };
  });

export async function theWordPanelFollowsADraggingFinger(ctx) {
  const page = await inTheLongSection(ctx);
  // A word with a definition (the test dictionary's), so that the panel is as full as when reading.
  const word = await page.wordRect('casa', 3, { scroll: true });
  await page.click(word.x, word.y);
  await page.waitFor(() => window.__e2e.popup()?.textContent.includes('house'), { message: 'the word panel with its definition' });
  await sleep(800);
  // The low panel has no handle (Ane, 10 Dec): the finger takes its line.
  const handle = await page.evaluate(() => window.__e2e.rect(window.__e2e.popup().querySelector('.word-panel-low-word')));
  await page.session.send('Emulation.setCPUThrottlingRate', { rate: SLOWER });
  const moves = 80;
  const spent = await work(page, async () => {
    await page.touch('touchStart', [{ x: handle.x, y: handle.y }]);
    for (let i = 1; i <= moves / 2; i++) {
      await page.touch('touchMove', [{ x: handle.x, y: handle.y - i * 8 }]);
      await sleep(16);
    }
    for (let i = moves / 2; i >= 1; i--) {
      await page.touch('touchMove', [{ x: handle.x, y: handle.y - i * 8 }]);
      await sleep(16);
    }
    await page.touch('touchEnd', []);
  }, 0);
  await page.session.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  ctx.measure('CPU slowed 4×: main-thread work per finger move, dragging the word panel', spent.task / moves);
  ctx.measure('CPU slowed 4×: script per finger move, dragging the word panel', spent.script / moves);
  ctx.measure('layouts per finger move, dragging the word panel', spent.layouts / moves, 'layouts');
  // Before the fix: the whole panel was drawn again at each move (8 ms of script per move here), and its sizes read.
  assert.ok(spent.script / moves < 3, `script per move ${(spent.script / moves).toFixed(1)} ms: the panel is drawn again as the finger moves`);
  assert.ok(spent.layouts <= moves * 1.5, `${spent.layouts} layouts for ${moves} moves: sizes are read at each move`);
  // The sheet came back to its default height, drawn as Preact last drew it (see restoreDrawnPose).
  await sleep(500);
  const shown = await page.evaluate(() => {
    const sheet = window.__e2e.popup();
    return sheet && { expanded: sheet.querySelector('.word-panel-low') ? 'false' : 'true', transform: sheet.style.transform, bottom: Math.round(sheet.getBoundingClientRect().bottom) };
  });
  assert.ok(shown, 'the panel is still open after a drag back to where it started');
  assert.equal(shown.expanded, 'false', 'at its default height, low');
  assert.equal(shown.transform, '', 'not pushed down');
}

export async function pressesAnswerWithinAFewFrames(ctx) {
  const page = await inTheLongSection(ctx);
  await page.session.send('Emulation.setCPUThrottlingRate', { rate: SLOWER });

  // A finger scrolling down the page: the browser scrolls; the page's own work stays small.
  const scrolled = await work(page, () => page.session.send('Input.synthesizeScrollGesture', { x: 190, y: 600, yDistance: -2500, speed: 1500, gestureSourceType: 'touch' }), 1000);
  ctx.measure('CPU slowed 4×: main-thread work over a finger scroll of 2,500 px and the second after', scrolled.task);

  // A tap on a word: its panel.
  const word = await wordOnScreen(page);
  let painted = await pressToPaint(page);
  const opened = await work(page, async () => {
    await page.click(word.x, word.y);
    await page.waitFor(() => window.__e2e.popup() !== null, { timeout: 10_000, interval: 10, message: 'the word panel' });
  });
  const open = await painted();
  ctx.measure('CPU slowed 4×: tap on a word to the next frame', open);
  ctx.measure('CPU slowed 4×: main-thread work for that tap', opened.task);
  await sleep(1000);

  // A level pressed in the panel: every copy of the word repainted and the counts redone.
  const copies = await page.evaluate((w) => window.__e2e.levelsOf(w).length, word.word);
  const level = await page.evaluate(() => {
    const button = [...document.querySelectorAll('.hl-popup .level-band button')].find((b) => b.getAttribute('aria-pressed') !== 'true');
    return window.__e2e.rect(button);
  });
  painted = await pressToPaint(page);
  const marked = await work(page, () => page.click(level.x, level.y));
  const mark = await painted();
  ctx.measure(`CPU slowed 4×: level pressed to the next frame (${copies} copies repainted)`, mark);
  ctx.measure('CPU slowed 4×: main-thread work for that mark', marked.task);
  await sleep(800);

  // Next word, from the panel.
  const next = await page.evaluate(() => window.__e2e.rect(document.querySelector('.hl-popup [aria-label="Next word"]')));
  painted = await pressToPaint(page);
  const stepped = await work(page, () => page.click(next.x, next.y));
  const step = await painted();
  ctx.measure('CPU slowed 4×: Next word to the next frame', step);
  ctx.measure('CPU slowed 4×: main-thread work for Next word', stepped.task);
  await page.key('Escape');
  await sleep(500);

  // A tap at the right edge: the next screen.
  painted = await pressToPaint(page);
  const turned = await work(page, () => page.click(370, 400), 800);
  const turn = await painted();
  ctx.measure('CPU slowed 4×: tap at the edge to the next frame (page turn)', turn);
  ctx.measure('CPU slowed 4×: main-thread work for that page turn', turned.task);
  await page.session.send('Emulation.setCPUThrottlingRate', { rate: 1 });

  const memory = await page.memory();
  ctx.measure('JS heap in use in the long section', memory.usedSize / 2 ** 20, 'MB');

  // Loose: a few times today's numbers on a slowed processor.
  for (const [what, ms] of Object.entries({ open, mark, step, turn })) assert.ok(ms < 800, `${what}: ${Math.round(ms)} ms from the press to the next frame`);
  assert.ok(scrolled.task < 1000, `the page worked ${Math.round(scrolled.task)} ms during a finger scroll`);
}
