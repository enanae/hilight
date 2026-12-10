/**
 * A measuring run, not a test: the presses a reader makes most while reading, on a slowed phone (CPU 4×, motion on),
 * with the well-used reader and the full-size book. For each press it prints the time from the press to the first
 * frame that shows the result, and the longest gap between two frames in the 400 ms after the press. Run it on two
 * builds to compare them (thread "Find what made the app slower today", 10 Dec 2026):
 *   HILIGHT_BUILD_DIR=… node e2e/run.mjs --files=today-speed-probe.e2e.mjs
 */
import { setTimeout as sleep } from 'node:timers/promises';
import { openFullReader, PHONE, closeAll, settle } from './lib/full-reader.mjs';

export const onlyWhenNamed = true;
export const knownDefects = {};
export const timeouts = { readingPresses: 600_000 };

const SLOWER = Number(process.env.PROBE_SLOWER ?? 4);
const ROUNDS = Number(process.env.PROBE_ROUNDS ?? 4);

const withMotion = (page) => page.session.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });

/** From the next pointerdown: time to the first frame where `shows` holds, longest frame gap for 400 ms, long tasks. */
async function arm(page, shows) {
  await page.evaluate((source) => {
    const shows = new Function(`return (${source})()`);
    const seen = { down: null, shown: null, gap: 0, done: false, long: 0 };
    window.__press = seen;
    window.__longObs?.disconnect();
    window.__longObs = new PerformanceObserver((list) => {
      for (const e of list.getEntries()) if (seen.down !== null && e.startTime >= seen.down - 5) seen.long += e.duration;
    });
    window.__longObs.observe({ type: 'longtask' });
    addEventListener(
      'pointerdown',
      () => {
        seen.down = performance.now();
        let last = seen.down;
        const tick = () => {
          const now = performance.now();
          seen.gap = Math.max(seen.gap, now - last);
          last = now;
          if (seen.shown === null && shows()) seen.shown = now;
          if (now - seen.down > 3000 || (seen.shown !== null && now - seen.down > 400 && now - seen.shown > 200)) return void (seen.done = true);
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      },
      { capture: true, once: true },
    );
  }, shows.toString());
  return async () => {
    await page.waitFor(() => window.__press.done, { timeout: 60_000, message: 'the press answered' });
    return page.evaluate(() => ({ shown: window.__press.shown === null ? -1 : Math.round(window.__press.shown - window.__press.down), gap: Math.round(window.__press.gap), long: Math.round(window.__press.long) }));
  };
}

const METRICS = ['LayoutCount', 'RecalcStyleCount', 'LayoutDuration', 'RecalcStyleDuration', 'ScriptDuration', 'TaskDuration'];
async function metrics(page) {
  const { metrics } = await page.session.send('Performance.getMetrics');
  return Object.fromEntries(metrics.filter((m) => METRICS.includes(m.name)).map((m) => [m.name, m.value]));
}
/** The work done in the 1.2 s after a press: layouts, style recalcs, and their time, in ms. */
async function measured(page, act) {
  await page.session.send('Performance.enable');
  const before = await metrics(page);
  const result = await act();
  await sleep(Math.max(0, 1200 - 400));
  const after = await metrics(page);
  const d = (k) => after[k] - before[k];
  return { ...result, layouts: d('LayoutCount'), styles: d('RecalcStyleCount'), layoutMs: Math.round(d('LayoutDuration') * 1000), styleMs: Math.round(d('RecalcStyleDuration') * 1000), scriptMs: Math.round(d('ScriptDuration') * 1000), taskMs: Math.round(d('TaskDuration') * 1000) };
}

async function timed(page, at, shows) {
  await page.session.send('Emulation.setCPUThrottlingRate', { rate: SLOWER });
  const done = await arm(page, shows);
  const result = await measured(page, async () => {
    await page.click(at.x, at.y);
    return done();
  });
  await page.session.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  return result;
}

const results = new Map();
const note = (name, r) => {
  if (!results.has(name)) results.set(name, []);
  results.get(name).push(r);
  console.log(`  ${name}: shown ${r.shown} ms, longest frame ${r.gap} ms, long tasks ${r.long} ms | layouts ${r.layouts} (${r.layoutMs} ms), style recalcs ${r.styles} (${r.styleMs} ms), script ${r.scriptMs} ms, all ${r.taskMs} ms`);
};

/** An unmarked-or-any word on screen in the reading area, away from the panel. */
const pickWord = (page, k) =>
  page.evaluate((k) => {
    const spans = window.__e2e.words().filter((s) => window.__e2e.inView(s) && s.dataset.word && s.getBoundingClientRect().top > 120 && s.getBoundingClientRect().top < 300 && s.textContent.length > 3);
    const span = spans[(k * 7) % spans.length];
    return span ? { ...window.__e2e.rect(span), word: span.dataset.word } : null;
  }, k);

const buttonIn = (page, label, within) => page.evaluate(({ label, within }) => { const b = [...document.querySelectorAll(`${within} button`)].find((b) => b.getAttribute('aria-label') === label && window.__e2e.rect(b)); return b ? window.__e2e.rect(b) : null; }, { label, within });

export async function readingPresses(ctx) {
  const page = await openFullReader(ctx, PHONE);
  await withMotion(page);
  await sleep(4000);

  for (let k = 0; k < ROUNDS; k++) {
    await closeAll(page);
    const word = await pickWord(page, k);
    if (!word) continue;
    // 1. Tap a word: the low word panel.
    note('Tap a word, panel shows', await timed(page, word, () => (window.__e2e.popup()?.textContent.trim().length ?? 0) > 3));
    await settle(page, 900);

    // 2. A level pressed: the word's mark on the page.
    const level = await page.evaluate(() => { const b = [...document.querySelectorAll('.hl-popup .level-band button')].find((b) => b.getAttribute('aria-pressed') !== 'true'); return b ? window.__e2e.rect(b) : null; });
    const popupWord = await page.evaluate(() => window.__e2e.popup()?.textContent.slice(0, 60));
    await page.evaluate(({ x, y }) => (window.__mark = window.__e2e.root().elementFromPoint(x, y)?.closest('.hl-word')?.dataset.level), word);
    if (level) {
      note(
        'Level pressed, word marked',
        await timed(page, level, new Function(`return () => window.__e2e.root().elementFromPoint(${word.x}, ${word.y})?.closest('.hl-word')?.dataset.level !== window.__mark`)()),
      );
      await settle(page, 900);
    }

    // 3. Next word.
    if (!(await page.evaluate(() => window.__e2e.popup()))) {
      await page.click(word.x, word.y);
      await settle(page, 900);
    }
    const next = await buttonIn(page, 'Next word', '.hl-popup');
    if (next) {
      await page.evaluate(() => (window.__was = window.__e2e.popup()?.textContent.slice(0, 60)));
      note('Next word', await timed(page, next, () => window.__e2e.popup() && window.__e2e.popup().textContent.slice(0, 60) !== window.__was));
      await settle(page, 900);
    }

    // 4. Open in Vocabulary: the word's page.
    const open = await buttonIn(page, 'Open in Vocabulary', '.hl-popup');
    if (open) {
      note('Open in Vocabulary, word page shows', await timed(page, open, () => !!document.querySelector('#vocab-panel.open .vt-word') && window.__e2e.rect(document.querySelector('#vocab-panel.open .vt-word')) !== null));
      await settle(page, 1200);
    }
    await closeAll(page);

    // 5. Scroll the book: a finger swipe up, frames while it moves.
    const at = { x: 187, y: 500 };
    await page.session.send('Emulation.setCPUThrottlingRate', { rate: SLOWER });
    const done = await arm(page, () => true);
    const scroll = await measured(page, async () => {
      await page.touch('touchStart', [{ x: at.x, y: at.y }]);
      for (let i = 1; i <= 10; i++) {
        await page.touch('touchMove', [{ x: at.x, y: at.y - i * 30 }]);
        await sleep(16);
      }
      await page.touch('touchEnd', []);
      return done();
    });
    await page.session.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    note('Scroll the book', scroll);
    await settle(page, 800);
  }

  console.log('\nMEDIANS');
  for (const [name, rs] of results) {
    const med = (key) => {
      const v = rs.map((r) => r[key]).sort((a, b) => a - b);
      return v[Math.floor(v.length / 2)];
    };
    console.log(`MEDIAN ${name}: shown ${med('shown')} ms, longest frame ${med('gap')} ms, long tasks ${med('long')} ms | layouts ${med('layouts')} (${med('layoutMs')} ms), styles ${med('styles')} (${med('styleMs')} ms), script ${med('scriptMs')} ms, all ${med('taskMs')} ms (n=${rs.length})`);
    ctx.measure?.(`${name}: shown`, med('shown'));
  }
}
