/**
 * Probe: HiLight on a weak device (24 Dec 2026, "smooth for readers of less tested device and screen types"): an old
 * phone or an e-ink tablet, whose processor is much slower than the phone slowed 4 times that the speed budget
 * measures. Prints, for each thing a reader does most, how long it took to show and the longest time the page stood
 * still meanwhile. Asserts nothing.
 *
 *   node e2e/run.mjs --files=weak-device-probe.e2e.mjs weakPhone     WEAK_SLOWDOWN=8 (default)
 */
import { closeAll, openFullReader, PLACES } from './lib/full-reader.mjs';

export const onlyWhenNamed = true;
export const timeouts = { weakPhone: 600_000 };

const SLOWDOWN = Number(process.env.WEAK_SLOWDOWN ?? 8);

/** Notes when the last press came and every long task, and tells when something shows, by the frame that drew it. */
function watch() {
  window.__weak = { pressed: 0, tasks: [] };
  for (const type of ['pointerdown', 'keydown']) addEventListener(type, () => (window.__weak.pressed = performance.now()), true);
  new PerformanceObserver((list) => window.__weak.tasks.push(...list.getEntries().map((t) => [t.startTime, t.duration]))).observe({ entryTypes: ['longtask'] });
  window.__weak.start = () => Object.assign(window.__weak, { pressed: 0, tasks: [], shown: null });
  window.__weak.await = (shows) => {
    const look = () => {
      if (window.__weak.pressed && shows()) requestAnimationFrame(() => (window.__weak.shown = performance.now() - window.__weak.pressed));
      else requestAnimationFrame(look);
    };
    look();
  };
}

export async function weakPhone(ctx) {
  const page = await openFullReader(ctx, { width: 360, height: 640, mobile: true });
  await page.evaluate(watch);
  await page.session.send('Emulation.setCPUThrottlingRate', { rate: SLOWDOWN });

  const measure = async (name, shows, press, settleMs = 1500) => {
    await page.evaluate((source) => {
      window.__weak.start();
      window.__weak.await(new Function(`return ${source}`));
    }, shows);
    await press();
    await page.waitFor(() => window.__weak.shown, { message: name, timeout: 60_000 });
    await page.settled({ atLeast: settleMs });
    const { shown, blocked, longest } = await page.evaluate(() => {
      const times = window.__weak.tasks.map(([, ms]) => ms);
      return { shown: Math.round(window.__weak.shown), blocked: Math.round(times.reduce((sum, ms) => sum + ms, 0)), longest: Math.round(Math.max(0, ...times)) };
    });
    console.log(`PROBE ${name} | shown after ${shown} ms | longest standstill ${longest} ms | all ${blocked} ms`);
  };

  const word = await page.evaluate(() => {
    const words = window.__e2e.words().filter((w) => window.__e2e.inView(w) && w.dataset.level === '0' && w.textContent.length > 3);
    return window.__e2e.rect(words[Math.floor(words.length / 3)]);
  });
  await measure('tap a word', "document.querySelector('.hl-popup')", () => page.click(word.x, word.y));
  for (let i = 1; i <= 3; i++) {
    await page.evaluate(() => (window.__was = document.querySelector('.word-panel-low-word').textContent));
    await measure(`Next word ${i}`, "document.querySelector('.word-panel-low-word')?.textContent !== window.__was", () => page.clickButton('Next word', { within: '.hl-popup' }), 600);
  }
  // A level given moves on to the next word by itself (word-mode.ts).
  await page.evaluate(() => (window.__was = document.querySelector('.word-panel-low-word').textContent));
  await measure('mark it Learning', "document.querySelector('.word-panel-low-word')?.textContent !== window.__was", () => page.clickButton('Learning', { within: '.hl-popup', prefix: true }));
  await measure('close the panel', "!document.querySelector('.hl-popup')", () => page.clickButton('Close', { within: '.hl-popup' }));
  for (const [name, selector] of PLACES) {
    await measure(`open ${name}`, `document.querySelector('${selector}')`, () => page.openPlace(name)).catch((e) => console.log(`PROBE ${name} FAILED ${e.message}`));
    await closeAll(page);
  }
  const frames = await page.evaluate(async () => {
    const scroller = window.__e2e.scroller();
    const gaps = [];
    let last = performance.now();
    for (let i = 0; i < 60; i++) {
      scroller.scrollTop += 40;
      await new Promise(requestAnimationFrame);
      const now = performance.now();
      gaps.push(now - last);
      last = now;
    }
    return gaps.sort((a, b) => a - b).map(Math.round);
  });
  console.log(`PROBE scrolling | middle frame ${frames[30]} ms | slowest ${frames.at(-1)} ms | over 50 ms: ${frames.filter((ms) => ms > 50).length} of 60`);
  await page.close();
}
