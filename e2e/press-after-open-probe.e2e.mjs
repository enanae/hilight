/**
 * A measuring run, not a test: the well-used reader reopens the full-size book on a phone (processor slowed 4×) and,
 * soon after, taps a word and presses Next word again and again, as Ane did on 13 Dec ("still insanely laggy"). Prints
 * each press's time to the next word in the panel and the longest frame around it.
 *   node e2e/run.mjs --files=press-after-open-probe.e2e.mjs
 * PROBE_WAIT_MS: how long after the words show before the first tap (default 3000). PROBE_PROFILE=1: busiest functions.
 */
import { setTimeout as sleep } from 'node:timers/promises';
import { openFullReader, PHONE } from './lib/full-reader.mjs';

export const onlyWhenNamed = true;
export const knownDefects = {};
export const timeouts = { pressesAfterReopening: 600_000 };

const WAIT_MS = Number(process.env.PROBE_WAIT_MS ?? 3000);
const STEPS = Number(process.env.PROBE_STEPS ?? 12);
const READ_MS = Number(process.env.PROBE_READ_MS ?? 800);

export async function pressesAfterReopening(ctx) {
  const page = await openFullReader(ctx, { ...PHONE, formTables: 'real' });
  await sleep(4000);
  await page.session.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `window.__loaf = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__loaf.push({ t: e.startTime, d: e.duration }); }).observe({ type: 'long-animation-frame', buffered: true });`,
  });
  await page.session.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await page.reload({ timeout: 60_000 });
  await page.waitFor(() => window.__e2e?.words?.().some((s) => window.__e2e.inView(s)), { timeout: 60_000, message: 'words on screen' });
  await sleep(WAIT_MS);
  if (process.env.PROBE_PROFILE) {
    await page.session.send('Profiler.enable');
    await page.session.send('Profiler.setSamplingInterval', { interval: 500 });
    await page.session.send('Profiler.start');
  }
  const word = await page.evaluate(() => {
    const span = window.__e2e.words().find((s) => window.__e2e.inView(s) && s.getBoundingClientRect().top > 150 && s.getBoundingClientRect().top < 300 && s.dataset.word?.length > 3);
    return window.__e2e.rect(span);
  });
  const now = () => page.evaluate(() => performance.now());
  const shownWord = () => page.evaluate(() => window.__e2e.popup()?.querySelector('.word-panel-low-word')?.textContent ?? null);
  let t = await now();
  await page.click(word.x, word.y);
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.word-panel-low-word'), { timeout: 60_000, message: 'the panel' });
  const results = [];
  results.push({ what: 'tap', ms: Math.round((await now()) - t) });
  for (let i = 0; i < STEPS; i++) {
    await sleep(READ_MS);
    const before = await shownWord();
    t = await now();
    await page.clickButton('Next word', { partial: true });
    await page.waitFor((b) => (window.__e2e.popup()?.querySelector('.word-panel-low-word')?.textContent ?? null) !== b, { timeout: 60_000, interval: 10, message: 'the next word' }, before);
    const end = await now();
    const worst = await page.evaluate((from, to) => Math.max(0, ...window.__loaf.filter((e) => e.t + e.d >= from && e.t <= to).map((e) => e.d)), t, end);
    results.push({ what: `next ${i + 1} (${before?.slice(0, 14)})`, ms: Math.round(end - t), worst: Math.round(worst) });
  }
  for (const r of results) console.log(`  ${r.what.padEnd(26)} ${String(r.ms).padStart(6)} ms${r.worst !== undefined ? `   longest frame ${r.worst} ms` : ''}`);
  const nexts = results.slice(1).map((r) => r.ms).sort((a, b) => a - b);
  console.log(`PROBE next word: median ${nexts[Math.floor(nexts.length / 2)]} ms, worst ${nexts.at(-1)} ms`);
  if (process.env.PROBE_PROFILE) {
    const { profile } = await page.session.send('Profiler.stop');
    const { writeFileSync } = await import('node:fs');
    writeFileSync('/tmp/press-probe.cpuprofile', JSON.stringify(profile));
  }
  await page.session.send('Emulation.setCPUThrottlingRate', { rate: 1 });
}
