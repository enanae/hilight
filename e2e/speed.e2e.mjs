/**
 * How quickly the places that read a lot answer a well-used reader on a slow phone (edge-paths, situations finding 4
 * and motion finding 2, Dec 2026): the well-used reader (4,000 words) with the full-size book, at phone size, the
 * processor slowed four times. Times are taken in the page: from the press to the first frame that shows the result,
 * and the longest time between two frames while it comes (a freeze). Every number is printed.
 *
 * The ceilings are loose, for a cloud machine about twice as slow as a Mac, but well under what was measured before
 * the fixes, to catch a return of their causes: Vocabulary reading the whole book before it listed anything, the
 * list built again at each key typed in its search, Sort reading its pile in the frames it rose in, and a place's
 * leave started in the long frame that takes the place away.
 *
 * SPEED_PROFILE=1 prints the busiest functions of each step (Chrome's sampling profiler).
 */
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openFullReader, PHONE, closeAll, settle } from './lib/full-reader.mjs';

/** Timed against fixed budgets: run alone, not beside other runs (run.mjs, --jobs). */
export const runsAlone = true;

export const timeouts = { vocabularyOpensAndSearchesQuickly: 180_000, sortOpensQuickly: 180_000, placesStartLeavingAtOnce: 180_000 };

const SLOWER = 4;
const PROFILE = process.env.SPEED_PROFILE === '1';

/** Motion on, as a reader has it (the harness starts every page with reduced motion). */
const withMotion = (page) => page.session.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });

/**
 * From the next pointerdown, in the page: the time to the first frame where `shows` holds (`shown`), the longest gap
 * between two frames until then and for `after` ms more (`gap`), and the longest of those `after` ms alone (`gapAfter`).
 */
async function armPress(page, shows, after = 300) {
  await page.evaluate(
    (source, after) => {
      const shows = new Function(`return (${source})()`);
      const seen = { down: null, shown: null, gap: 0, gapAfter: 0, done: false };
      window.__press = seen;
      addEventListener(
        'pointerdown',
        () => {
          seen.down = performance.now();
          let last = seen.down;
          const tick = () => {
            const now = performance.now();
            seen.gap = Math.max(seen.gap, now - last);
            if (seen.shown !== null) seen.gapAfter = Math.max(seen.gapAfter, now - last);
            last = now;
            if (seen.shown === null && shows()) seen.shown = now;
            if (seen.shown !== null && now - seen.shown > after) return void (seen.done = true);
            requestAnimationFrame(tick);
          };
          requestAnimationFrame(tick);
        },
        { capture: true, once: true },
      );
    },
    shows.toString(),
    after,
  );
  return async () => {
    await page.waitFor(() => window.__press.done, { timeout: 60_000, message: 'the press answered' });
    return page.evaluate(() => ({ shown: Math.round(window.__press.shown - window.__press.down), gap: Math.round(window.__press.gap), gapAfter: Math.round(window.__press.gapAfter) }));
  };
}

/** The longest from a key or input to the next frame (Event Timing), while `action` runs. */
async function keysToPaint(page, action) {
  await page.evaluate(() => {
    window.__events = [];
    window.__eventObserver?.disconnect();
    window.__eventObserver = new PerformanceObserver((list) => window.__events.push(...list.getEntries().map((e) => ({ name: e.name, duration: e.duration }))));
    window.__eventObserver.observe({ type: 'event', durationThreshold: 16 });
  });
  await action();
  await sleep(600);
  const seen = (await page.evaluate(() => window.__events)).filter((e) => ['keydown', 'keyup', 'input', 'beforeinput'].includes(e.name));
  return seen.length ? Math.max(...seen.map((e) => e.duration)) : 16;
}

const BUILD = process.env.HILIGHT_BUILD_DIR || join(dirname(fileURLToPath(import.meta.url)), '.artifacts', 'build');
const maps = new Map();
/** Vite's own source-map reader (a package it brings), loaded only when profiling. */
let traceMapping = null;

/** Where a profiled function of the build is in the sources, by the build's source maps: "VocabPanel.tsx:700". */
function sourceOf(frame) {
  const file = frame.url.split('/hilight/')[1];
  if (!file || !file.endsWith('.js')) return null;
  if (!maps.has(file)) {
    const path = join(BUILD, `${file}.map`);
    maps.set(file, existsSync(path) ? new traceMapping.TraceMap(readFileSync(path, 'utf8')) : null);
  }
  const map = maps.get(file);
  const found = map && traceMapping.originalPositionFor(map, { line: frame.lineNumber + 1, column: frame.columnNumber });
  return found?.source ? `${found.source.split('/').pop()}:${found.line} ${found.name ?? ''}`.trim() : null;
}

/** Run `action` under the sampling profiler and print the functions that took longest, when SPEED_PROFILE=1. */
async function profiled(page, label, action) {
  if (!PROFILE) return action();
  traceMapping ??= await import('@jridgewell/trace-mapping');
  await page.session.send('Profiler.enable');
  await page.session.send('Profiler.setSamplingInterval', { interval: 200 });
  await page.session.send('Profiler.start');
  const result = await action();
  const { profile } = await page.session.send('Profiler.stop');
  const self = new Map();
  const byId = new Map(profile.nodes.map((n) => [n.id, n]));
  profile.samples.forEach((id, k) => {
    const frame = byId.get(id).callFrame;
    const key = sourceOf(frame) ?? `${frame.functionName || '(anonymous)'} ${frame.url.split('/').pop()}:${frame.lineNumber}`;
    self.set(key, (self.get(key) ?? 0) + (profile.timeDeltas[k] ?? 0) / 1000);
  });
  const top = [...self].filter(([key]) => !key.startsWith('(idle)') && !key.startsWith('(program)')).sort((a, b) => b[1] - a[1]).slice(0, 15);
  console.log(`PROFILE ${label}\n  ${top.map(([key, ms]) => `${Math.round(ms)} ms ${key}`).join('\n  ')}`);
  return result;
}

/**
 * The well-used reader with the book open, after reading for a few seconds: the app has read the book through in the
 * background by then (book-words.ts), as it has when a reader opens a place after reading a while.
 */
async function readingAWhile(ctx) {
  const page = await openFullReader(ctx, PHONE);
  await sleep(4000);
  return page;
}

/** Press a place's button in the menu, the processor slowed, and time it to the frame where `shows` holds. */
async function pressPlace(page, name, shows) {
  await page.openDesk();
  await page.evaluate((n) => window.__e2e.button(n, '#desk')?.scrollIntoView({ block: 'nearest' }), name);
  await settle(page, 300);
  const button = await page.buttonCenter(name, { within: '#desk' });
  await page.session.send('Emulation.setCPUThrottlingRate', { rate: SLOWER });
  const done = await armPress(page, shows);
  const timing = await profiled(page, `${name} open`, async () => {
    await page.click(button.x, button.y);
    return done();
  });
  await page.session.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  return timing;
}

export async function vocabularyOpensAndSearchesQuickly(ctx) {
  const page = await readingAWhile(ctx);
  // The first open in a sitting: before the fix, the rows waited for the whole book to be read.
  const first = await pressPlace(page, 'Vocabulary', () => document.querySelectorAll('#vocab-panel.open .vb-row').length > 5);
  ctx.measure('CPU slowed 4×: Vocabulary, first open, press to the first rows', first.shown);
  ctx.measure('CPU slowed 4×: Vocabulary, first open, longest frame', first.gap);
  await settle(page, 1500);

  // Typing in the search, one letter at a time.
  await page.evaluate(() => {
    const field = document.querySelector('#vocab-panel .vocab-search');
    field.scrollIntoView({ block: 'nearest' });
    field.focus();
  });
  await page.session.send('Emulation.setCPUThrottlingRate', { rate: SLOWER });
  const key = await profiled(page, 'Vocabulary search', () =>
    keysToPaint(page, async () => {
      for (const letter of 'cas') {
        await page.session.send('Input.dispatchKeyEvent', { type: 'keyDown', text: letter, key: letter });
        await page.session.send('Input.dispatchKeyEvent', { type: 'keyUp', key: letter });
        await sleep(250);
      }
    }),
  );
  await page.session.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  ctx.measure('CPU slowed 4×: Vocabulary, a key typed in the search to the next frame', key);
  await page.waitFor(() => document.querySelector('#vocab-panel .vocab-search').value === 'cas', { message: 'the search typed' });
  const found = await page.evaluate(() => [...document.querySelectorAll('#vocab-panel .vb-row')].map((row) => row.dataset.key));
  assert.ok(found.length > 0, 'the search finds words');
  assert.ok(found.every((word) => typeof word === 'string'), 'each row found has its word');

  // Opened again: the book's read is kept.
  await closeAll(page);
  const again = await pressPlace(page, 'Vocabulary', () => document.querySelectorAll('#vocab-panel.open .vb-row').length > 5);
  ctx.measure('CPU slowed 4×: Vocabulary, second open, press to the first rows', again.shown);

  // A level pressed in a word's panel in the book, Vocabulary closed: the word's mark on the page.
  await closeAll(page);
  const word = await page.evaluate(() => {
    const span = window.__e2e.words().find((s) => window.__e2e.inView(s) && s.dataset.word && s.getBoundingClientRect().top > 150 && s.getBoundingClientRect().top < 350);
    return { ...window.__e2e.rect(span), word: span.dataset.word };
  });
  await page.click(word.x, word.y);
  await page.waitFor(() => window.__e2e.popup() !== null, { message: 'the word panel' });
  await settle(page, 800);
  const level = await page.evaluate(() => window.__e2e.rect([...document.querySelectorAll('.hl-popup .level-band button')].find((b) => b.getAttribute('aria-pressed') !== 'true')));
  await page.evaluate(({ x, y }) => (window.__mark = window.__e2e.root().elementFromPoint(x, y)?.closest('.hl-word')?.dataset.level), word);
  await page.session.send('Emulation.setCPUThrottlingRate', { rate: SLOWER });
  const marked = await armPress(page, new Function(`return () => window.__e2e.root().elementFromPoint(${word.x}, ${word.y})?.closest('.hl-word')?.dataset.level !== window.__mark`)());
  const mark = await profiled(page, 'level press', async () => {
    await page.click(level.x, level.y);
    return marked();
  });
  await page.session.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  ctx.measure('CPU slowed 4×: a level pressed to the word marked on the page, Vocabulary opened before', mark.shown);

  // Measured before the fix in the cloud (about twice as slow as a Mac, and busy): 1,300 to 2,100 ms to the first rows,
  // 1,100 to 1,400 ms without a frame, 830 to 1,060 ms a key. After: 500 to 900, 260 to 900, 430 to 660.
  assert.ok(first.shown < 1200, `Vocabulary took ${first.shown} ms to list its first rows`);
  assert.ok(first.gap < 1100, `Vocabulary froze the page for ${first.gap} ms while it opened`);
  assert.ok(key < 750, `a key typed in Vocabulary's search took ${Math.round(key)} ms to show`);
  assert.ok(again.shown < 800, `Vocabulary took ${again.shown} ms to open again`);
}

export async function sortOpensQuickly(ctx) {
  const page = await readingAWhile(ctx);
  await withMotion(page);
  // The menu calls it Sort words since PR 613.
  const opened = await pressPlace(page, 'Sort words', () => document.querySelector('.sort-column[open] .sort button') !== null);
  ctx.measure('CPU slowed 4×: Sort, press to the sheet with its first screen', opened.shown);
  ctx.measure('CPU slowed 4×: Sort, longest frame while it rises', opened.gapAfter);
  // Before the fix, in the cloud: 1,100 ms without a frame as it rose, the rise lost. After: under 20 ms.
  assert.ok(opened.gapAfter < 150, `Sort froze the page for ${opened.gapAfter} ms while it rose`);
  assert.ok(opened.shown < 900, `Sort took ${opened.shown} ms to show its first screen`);
}

/**
 * From the next pointerdown, in the page, until a place's leaving copy (motion.ts) has come and gone: each frame drawn
 * with the copy (when, and how far down or across it is), and how far the copy of the box marked data-e2e-scrolled
 * was scrolled.
 */
async function armLeave(page) {
  await page.evaluate(() => {
    const seen = { frames: [], appeared: false, done: false, scrolled: 0 };
    window.__leave = seen;
    addEventListener(
      'pointerdown',
      () => {
        const start = performance.now();
        const tick = () => {
          const now = performance.now();
          const copy = document.querySelector('.leaving');
          if (copy) {
            seen.appeared = true;
            const box = copy.matches('[data-e2e-scrolled]') ? copy : copy.querySelector('[data-e2e-scrolled]');
            seen.scrolled = Math.max(seen.scrolled, box?.scrollTop ?? 0);
            // Its paper: on a phone the page stays, and its card alone slides (page-card.ts).
            const r = (copy.querySelector('.frame-body') ?? copy).getBoundingClientRect();
            seen.frames.push({ at: now, moved: Math.max(r.top, r.left) });
          } else if (seen.appeared || now - start > 3000) return void (seen.done = true);
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      },
      { capture: true, once: true },
    );
  });
  return async () => {
    await page.waitFor(() => window.__leave.done, { timeout: 30_000, message: 'the place gone' });
    return page.evaluate(() => {
      const { frames, appeared, scrolled } = window.__leave;
      // The frames of the leave once the copy has started to move: the longest time between two of them, and how far
      // the first of them had gone already.
      const moving = frames.findIndex((f) => f.moved > frames[0].moved + 1);
      const leave = moving < 0 ? [] : frames.slice(moving - 1);
      const gaps = leave.slice(1).map((f, i) => f.at - leave[i].at);
      return { appeared, scrolled, frames: leave.length, gap: Math.round(Math.max(0, ...gaps)), firstStep: moving < 0 ? null : Math.round(frames[moving].moved - frames[0].moved) };
    });
  };
}

export async function placesStartLeavingAtOnce(ctx) {
  const page = await openFullReader(ctx, PHONE);
  await withMotion(page);
  for (const [name, selector] of [
    ['Reading log', '.diary-content[open]'],
    ['Practice', '.practice-content[open]'],
    ['Settings', '.settings-book[open]'],
  ]) {
    await page.openPlace(name);
    await page.waitFor((s) => document.querySelector(s), { message: `${name} open`, timeout: 15_000 }, selector);
    await settle(page, 800);
    // Scrolled a little, so that the leaving copy has a scroll to keep.
    const scrolled = await page.evaluate((s) => {
      const place = document.querySelector(s);
      const scroller = [place, ...place.querySelectorAll('*')].find((el) => el.scrollHeight > el.clientHeight + 40 && /auto|scroll/.test(getComputedStyle(el).overflowY));
      if (!scroller) return 0;
      scroller.scrollTop = 40;
      scroller.dataset.e2eScrolled = '';
      return scroller.scrollTop;
    }, selector);
    await settle(page, 300);
    const close = (await page.buttonCenter('Close', { within: '#footline' })) ?? (await page.buttonCenter('Close', { within: selector, partial: true }));
    assert.ok(close, `${name} has a Close`);
    await page.session.send('Emulation.setCPUThrottlingRate', { rate: SLOWER });
    const left = await profiled(page, `${name} close`, async () => {
      const done = await armLeave(page);
      // Close, as a reader closes a place on a phone.
      await page.click(close.x, close.y);
      return done();
    });
    await page.session.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    ctx.measure(`CPU slowed 4×: ${name}, frames drawn of its leave`, left.frames, 'frames');
    ctx.measure(`CPU slowed 4×: ${name}, longest frame of its leave`, left.gap);
    ctx.measure(`CPU slowed 4×: ${name}, how far its first moving frame had gone`, left.firstStep ?? 0, 'px');
    assert.ok(left.appeared, `${name} left without a copy going out`);
    assert.equal(left.scrolled, scrolled, `${name}'s leaving copy kept its scroll`);
    // Before the fix the first frame came after the leave's 200 ms were mostly spent: the place jumped most of the way
    // (History: 0 to 194 px in its first frame) or was gone in one frame.
    assert.ok(left.frames >= 4, `${name}'s leave was seen in ${left.frames} frames`);
    assert.ok(left.gap < 120, `${name}'s leave had a frame of ${left.gap} ms`);
    await closeAll(page);
  }
}
