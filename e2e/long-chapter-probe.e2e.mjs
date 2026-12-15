/**
 * A measuring run, not a test: how fast the full-size book (fixtures/full-book.mjs) opens, changes chapter and
 * scrolls, for the well-used reader, on a phone (touch, processor slowed 4×) and on a laptop. Each case runs twice:
 * as Chrome reads it, and as Safari's path (navigator.vendor set to Apple's, so the app takes the steps it takes in
 * Safari; Chrome still does the drawing). For each case it prints one PROBE line:
 *  - firstWords: ms from the press (or the reload) to the first frame with the chapter's words on screen;
 *  - done: ms to the frame after the app stopped working (every word marked);
 *  - worstGap / over50: the longest time between two frames, and how many gaps were over 50 ms, while it worked;
 *  - longFrameMs: the main thread's time in frames over 50 ms;
 *  - nodes: the page's DOM nodes at the end.
 * Not part of a full run (onlyWhenNamed): node e2e/run.mjs --files=long-chapter-probe.e2e.mjs
 * PROBE_ONLY=phone|laptop narrows it; PROBE_PATHS=chrome|safari too.
 * Thread "Speed up long chapters and laptop hover", 8 Dec 2026.
 */
import { setTimeout as sleep } from 'node:timers/promises';
import { FULL_CHAPTERS, READER_PLACE } from './fixtures/full-book.mjs';
import { LAPTOP, PHONE, openFullReader, settle } from './lib/full-reader.mjs';
import { RELOAD_WATCH, SAFARI, jumpsScrollingUp, summedUp } from './lib/late-layout.mjs';

export const knownDefects = {};
export const onlyWhenNamed = true;

const NEXT_CHAPTER = FULL_CHAPTERS[READER_PLACE.chapter + 1].title;

/**
 * Start watching in the page: frames, long animation frames, and from the next `type` event (or now, when null)
 * the time to the first frame with words on screen and to the frame after the app is no longer busy.
 */
const startWatch = (page, type, chapter) =>
  page.evaluate(
    (eventType, title) => {
      const w = { frames: [], loaf: [], start: null, firstWords: null, done: null };
      window.__long = w;
      const onScreen = () => {
        const root = window.__e2e?.root?.();
        if (!root) return false;
        const scroller = document.querySelector('.epub-scroller');
        const box = scroller?.getBoundingClientRect();
        if (!box || box.height === 0) return false;
        const hit = root.elementFromPoint?.(box.left + box.width / 2, box.top + box.height / 2);
        const inChapter = !title || document.querySelector('#footline')?.textContent.includes(title);
        return inChapter && hit !== null && hit !== undefined && root.contains(hit) && (hit.textContent ?? '').trim().length > 0;
      };
      const tick = (t) => {
        w.frames.push(t);
        if (w.start !== null) {
          if (w.firstWords === null && onScreen()) w.firstWords = t - w.start;
          if (w.firstWords !== null && w.done === null && !window.__e2e.busy()) w.done = t - w.start;
        }
        if (w.done === null || t - w.start < w.done + 300) requestAnimationFrame(tick);
      };
      const begin = () => {
        w.start = performance.now();
        requestAnimationFrame(tick);
      };
      w.obs = new PerformanceObserver((list) => {
        for (const e of list.getEntries()) w.loaf.push({ t: e.startTime, d: e.duration });
      });
      w.obs.observe({ type: 'long-animation-frame' });
      if (eventType) addEventListener(eventType, begin, { capture: true, once: true });
      else begin();
    },
    type,
    chapter ?? null,
  );

/** Wait until the watch is done and sum it up. */
async function result(page) {
  await page.waitFor(() => window.__long?.done !== null && window.__long.done !== undefined && window.__long, { timeout: 120_000, interval: 200, message: 'the chapter done' });
  await sleep(400);
  return { ...(await page.evaluate(summedUp)), nodes: await page.evaluate(() => window.__e2e.root().querySelectorAll('*').length) };
}

/** Frames while a finger (phone) or the wheel (laptop) scrolls the chapter down `screens` screens and back up. */
async function scrollCase(page, screens) {
  await page.evaluate(() => {
    const w = { frames: [], loaf: [], on: true };
    window.__scroll = w;
    const tick = (t) => {
      w.frames.push(t);
      if (w.on) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    w.obs = new PerformanceObserver((list) => {
      for (const e of list.getEntries()) w.loaf.push(e.duration);
    });
    w.obs.observe({ type: 'long-animation-frame' });
  });
  const box = await page.evaluate(() => window.__e2e.rect(document.querySelector('.epub-scroller')));
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  for (const dir of [1, -1]) {
    for (let i = 0; i < screens; i++) {
      if (page.mobile) {
        const step = dir * 300;
        await page.touch('touchStart', [{ x, y: y + step / 2 }]);
        for (let k = 1; k <= 6; k++) {
          await page.touch('touchMove', [{ x, y: y + step / 2 - (step * k) / 6 }]);
          await sleep(16);
        }
        await page.touch('touchEnd', []);
        await sleep(250);
      } else {
        for (let k = 0; k < 8; k++) {
          await page.session.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY: dir * 100 });
          await sleep(16);
        }
        await sleep(100);
      }
    }
  }
  await sleep(500);
  return page.evaluate(() => {
    const w = window.__scroll;
    w.on = false;
    w.obs.disconnect();
    const gaps = w.frames.slice(1).map((t, i) => t - w.frames[i]).sort((a, b) => a - b);
    return {
      frames: w.frames.length,
      p95Gap: Math.round(gaps[Math.floor(gaps.length * 0.95)] ?? 0),
      worstGap: Math.round(gaps.at(-1) ?? 0),
      over50: gaps.filter((g) => g > 50).length,
      longFrameMs: Math.round(w.loaf.reduce((s, d) => s + d, 0)),
    };
  });
}

async function run(ctx, sizeName, size, path, slower) {
  // openFullReader makes its own tab; the Safari vendor is set before the app loads with a reload after.
  const page = await openFullReader(ctx, size);
  if (path === 'safari') {
    await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: SAFARI });
    await page.reload({ timeout: 30_000 });
    await page.waitForBook({ timeout: 60_000 });
    await settle(page, 800);
  }
  const vendor = await page.evaluate(() => navigator.vendor);
  const print = (what, row) => console.log(`PROBE ${JSON.stringify({ size: sizeName, path, vendor, cpu: `${slower}×`, what, ...row })}`);
  await page.session.send('Emulation.setCPUThrottlingRate', { rate: slower });

  // 1. A reload: the book comes back at the place in chapter 9.
  await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: RELOAD_WATCH });
  await page.reload({ timeout: 60_000 });
  print('reload at the place', await result(page));
  await settle(page, 800);
  print('scroll up from the place, a third of a screen at a time', await jumpsScrollingUp(page, 12));

  // 2. The next chapter (the longest, about 8,400 words) from Contents.
  await page.openPlace('Contents');
  await page.waitFor(() => document.querySelector('#toc-panel.open'), { message: 'Contents', timeout: 30_000 });
  await settle(page, 600);
  const entry = await page.buttonCenter(NEXT_CHAPTER, { within: '#toc-panel' });
  await startWatch(page, 'click', NEXT_CHAPTER);
  await page.click(entry.x, entry.y);
  print('next chapter from Contents', await result(page));
  if (await page.evaluate(() => document.querySelector('#toc-panel.open') !== null)) await page.clickButton('Close', { within: '#footline' });
  await settle(page, 1000);

  // 3. A jump far down in one go (a fast fling, or the scroll bar dragged), past paragraphs never drawn, and back up.
  await page.evaluate(() => {
    const s = window.__e2e.scroller();
    s.scrollTop += 8 * s.clientHeight;
  });
  await settle(page, 600);
  print('scroll up after jumping 8 screens down', await jumpsScrollingUp(page, 30));
  await page.evaluate(() => (window.__e2e.scroller().scrollTop = 0));
  await settle(page, 600);

  // 4. Scrolling it, five screens down and back.
  print('scroll 5 screens down and up', await scrollCase(page, 5));
  await page.session.send('Emulation.setCPUThrottlingRate', { rate: 1 });
}

const sizes = [
  ['phone', PHONE, 4],
  ['laptop', LAPTOP, 1],
].filter(([name]) => !process.env.PROBE_ONLY || process.env.PROBE_ONLY === name);
const paths = ['chrome', 'safari'].filter((p) => !process.env.PROBE_PATHS || process.env.PROBE_PATHS.split(',').includes(p));

export async function longChapterProbe(ctx) {
  for (const [name, size, slower] of sizes) for (const path of paths) await run(ctx, name, size, path, slower);
}
