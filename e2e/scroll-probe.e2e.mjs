/**
 * A measuring run, not a test: scrolling the reading page with a mouse wheel or trackpad on a laptop (1440 × 900),
 * in the full-size book with the well-used reader, and in the Korean starter book. For each run it prints the frames
 * the page drew while it scrolled (gaps between frames), the main thread's work (script, style, layout) and, with
 * PROBE_PROFILE=1, the busiest functions. Thread "Make browser scrolling always smooth", 14 Dec 2026.
 *   node e2e/run.mjs --files=scroll-probe.e2e.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { epub, paragraphs } from './fixtures/books.mjs';
import { setTimeout as sleep } from 'node:timers/promises';
import { originalPositionFor, TraceMap } from '@jridgewell/trace-mapping';
import { LAPTOP, openFullReader } from './lib/full-reader.mjs';

export const knownDefects = {};
export const onlyWhenNamed = true;
export const timeouts = { laptopWheelScrolling: 900_000 };

const SLOWER = (process.env.PROBE_SLOWER ?? '1,4').split(',').map(Number);

const GAPS = `(() => {
  const w = { gaps: [], long: [], on: false };
  window.__scrollProbe = w;
  let last = 0;
  const tick = (t) => { if (w.on && last) w.gaps.push(t - last); last = t; requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  new PerformanceObserver((list) => {
    for (const f of list.getEntries()) if (w.on) w.long.push({ ms: Math.round(f.duration),
      scripts: (f.scripts ?? []).map((s) => ({ ms: Math.round(s.duration), layout: Math.round(s.forcedStyleAndLayoutDuration), what: s.invoker + ' ' + (s.sourceFunctionName || '') + ' ' + (s.sourceURL || '').split('/').pop() + ':' + s.sourceCharPosition })) });
  }).observe({ type: 'long-animation-frame' });
})();`;

async function metrics(page) {
  const { metrics } = await page.session.send('Performance.getMetrics');
  return Object.fromEntries(metrics.map((m) => [m.name, m.value]));
}

/** Wheel down `ticks` times, 100 px each, a frame apart, then back up. */
async function wheel(page, ticks) {
  const at = { x: LAPTOP.width / 2, y: LAPTOP.height / 2 };
  await page.mouse('mouseMoved', at.x, at.y);
  for (const sign of [1, -1]) {
    for (let i = 0; i < ticks; i++) {
      await page.mouse('mouseWheel', at.x, at.y, { deltaX: 0, deltaY: sign * 100 });
      await sleep(16);
    }
    await sleep(800);
  }
}

async function measure(page, label) {
  await page.session.send('Performance.enable');
  for (const slower of SLOWER) {
    await page.session.send('Emulation.setCPUThrottlingRate', { rate: slower });
    await sleep(1500);
    if (process.env.PROBE_PROFILE) {
      await page.session.send('Profiler.enable');
      await page.session.send('Profiler.setSamplingInterval', { interval: 200 });
      await page.session.send('Profiler.start');
    }
    console.log(`  message lines showing: ${JSON.stringify(await page.evaluate(() => document.querySelector('.toast-area')?.textContent ?? null))}`);
    const top0 = await page.evaluate(() => document.querySelector('.epub-scroller')?.scrollTop ?? -1);
    await page.evaluate(() => {
      window.__scrollProbe.gaps = [];
      window.__scrollProbe.long = [];
      window.__scrollProbe.on = true;
    });
    const m0 = await metrics(page);
    const t0 = Date.now();
    await wheel(page, 40);
    const m1 = await metrics(page);
    const ms = Date.now() - t0;
    const { gaps, long } = await page.evaluate(() => {
      window.__scrollProbe.on = false;
      return window.__scrollProbe;
    });
    const top1 = await page.evaluate(() => document.querySelector('.epub-scroller')?.scrollTop ?? -1);
    const d = (k) => Math.round((m1[k] - m0[k]) * (k.endsWith('Duration') ? 1000 : 1));
    const sorted = [...gaps].sort((a, b) => b - a);
    console.log(`\n  ${label}, CPU ${slower}x: ${gaps.length} frames in ${ms} ms; scrollTop ${top0} -> ${top1}`);
    console.log(`    frame gaps: longest ${sorted.slice(0, 6).map(Math.round).join(', ')} ms; over 20 ms: ${gaps.filter((g) => g > 20).length}, over 34 ms: ${gaps.filter((g) => g > 34).length}`);
    console.log(`    main thread: task ${d('TaskDuration')} ms, script ${d('ScriptDuration')} ms, style ${d('RecalcStyleDuration')} ms (${d('RecalcStyleCount')}x), layout ${d('LayoutDuration')} ms (${d('LayoutCount')}x)`);
    for (const f of long.slice(0, 8)) console.log(`    long frame ${f.ms} ms: ${JSON.stringify(f.scripts.slice(0, 4))}`);
    if (process.env.PROBE_PROFILE) {
      const { profile } = await page.session.send('Profiler.stop');
      const self = new Map();
      const byId = new Map(profile.nodes.map((n) => [n.id, n]));
      profile.samples.forEach((id, i) => {
        const f = byId.get(id).callFrame;
        const key = `${f.functionName || '(anon)'} ${f.url.split('/').pop()}:${f.lineNumber}:${f.columnNumber}`;
        self.set(key, (self.get(key) ?? 0) + (profile.timeDeltas[i] ?? 0) / 1000);
      });
      // Who spends the time: each sample's stack, mapped to the source, the nearest two app frames.
      const parent = new Map();
      for (const n of profile.nodes) for (const c of n.children ?? []) parent.set(c, n.id);
      const maps = new Map();
      const where = (f) => {
        const file = f.url.split('/').pop();
        if (!file.endsWith('.js')) return null;
        if (!maps.has(file)) {
          try { maps.set(file, new TraceMap(readFileSync(new URL(`./.artifacts/build/assets/${file}.map`, import.meta.url), 'utf8'))); } catch { maps.set(file, null); }
        }
        const map = maps.get(file);
        const o = map ? originalPositionFor(map, { line: f.lineNumber + 1, column: f.columnNumber }) : null;
        return o?.source ? `${o.source.split('/src/').pop()}:${o.line} ${o.name ?? f.functionName}` : `${file}:${f.lineNumber}`;
      };
      const chains = new Map();
      profile.samples.forEach((id, i) => {
        const names = [];
        for (let at = id; at !== undefined && names.length < (Number(process.env.PROBE_DEPTH) || 3); at = parent.get(at)) {
          const w = where(byId.get(at).callFrame);
          if (w) names.push(w);
        }
        if (!names.length) return;
        const key = names.join(' < ');
        chains.set(key, (chains.get(key) ?? 0) + (profile.timeDeltas[i] ?? 0) / 1000);
      });
      for (const [k, v] of [...chains].sort((a, b) => b[1] - a[1]).slice(0, 12)) console.log(`    in ${v.toFixed(1)} ms  ${k}`);
      const top = [...self].filter(([k]) => !k.startsWith('(idle)') && !k.startsWith('(program)')).sort((a, b) => b[1] - a[1]).slice(0, 15);
      for (const [k, v] of top) console.log(`    self ${v.toFixed(1)} ms  ${k}`);
    }
  }
  await page.session.send('Emulation.setCPUThrottlingRate', { rate: 1 });
}

export async function laptopWheelScrolling(ctx) {
  const before = (page) => page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: GAPS });
  const page = await openFullReader(ctx, { ...LAPTOP, formTables: 'real', before });
  await sleep(8000);
  await measure(page, 'full-size book, chapter 9');
  await page.close();

  if (process.env.PROBE_KOREAN !== '0') {
    const ko = await ctx.newPage(LAPTOP);
    await before(ko);
    await ko.goto(ctx.appUrl);
    await ko.evaluate(() => localStorage.setItem('hilight-analysers', JSON.stringify({ ko: 'yes' })));
    await ko.reload();
    await ko.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
    await ko.openBook(longKoreanBook(), { timeout: 60_000 });
    await ko.waitFor(() => document.querySelector('.language-pack-progress, [data-hl-finishing]') === null, { timeout: 120_000, message: 'the Korean language pack ready' });
    await ko.waitFor(() => !window.__e2e.busy() && window.__e2e.words().length > 3000, { timeout: 120_000, message: 'the Korean chapter marked' });
    await sleep(3000);
    // Some words saved at each level, so the page shows highlights as a reader's would.
    await ko.evaluate(() => {
      const seen = [...new Set(window.__e2e.words().map((s) => s.dataset.word).filter(Boolean))];
      return new Promise((resolve) => {
        const open = indexedDB.open('hilight-vocab');
        open.onsuccess = () => {
          const tx = open.result.transaction(['words'], 'readwrite');
          seen.slice(0, 120).forEach((word, i) => tx.objectStore('words').put({ language: 'ko', word, level: 1 + (i % 5), added: Date.now(), changed: Date.now() }));
          tx.oncomplete = () => (open.result.close(), resolve());
        };
      });
    });
    await ko.reload();
    await ko.waitFor(() => !window.__e2e.busy() && window.__e2e.words().length > 3000, { timeout: 120_000, message: 'the Korean chapter marked again' });
    console.log(`  Korean chapter: ${await ko.evaluate(() => window.__e2e.words().length)} words`);
    await sleep(8000);
    await measure(ko, 'Korean starter book');
    await ko.close();
  }
}

/** A long one-chapter Korean book (about 10,000 words): the starter's tale, told again and again. */
function longKoreanBook() {
  const tale = [
    '옛날 옛날에, 사람들은 아무것도 몰랐어요. 어떻게 곡식을 심는지, 어떻게 천을 짜는지, 또는 어떻게 철기 도구를 만드는지 몰랐어요. 하늘에 있던 신 느야메가 모든 지혜를 가지고 있었어요.',
    '어느 날, 느야메는 지혜의 항아리를 아난시에게 주기로 결정했어요. 아난시는 점토 항아리를 볼 때 마다 무언가 새로운 것을 배웠어요. 정말 신이났어요!',
    '욕심쟁이 아난시가 생각했어요, “항아리를 높은 나무 위에 두어야지. 그러면 내가 모두 가지고 있을 수 있어!” 그는 긴 실을 짜서 점토 항아리에 두르고, 배에 묶었어요.',
    '아난시의 어린 아들이 나무 밑에서 항상 지켜보고 있었어요. 그는 “항아리를 등에 묶으면 오르기 더 쉽지 않을까요?” 라고 말했어요.',
  ];
  const text = Array.from({ length: 400 }, (_, i) => tale[i % tale.length]);
  const path = join(tmpdir(), 'scroll-probe-ko.epub');
  writeFileSync(path, epub({ id: 'e2e-ko-long', title: '긴 이야기', author: 'Test E2E', lang: 'ko', sections: [{ file: 'c1.xhtml', title: '긴 이야기', body: `<h2 id="k1">긴 이야기</h2>\n${paragraphs(text)}` }], toc: [{ label: '긴 이야기', href: 'c1.xhtml' }] }));
  return path;
}
