#!/usr/bin/env node
/**
 * The speed budget in WebKit, Safari's engine (13 Dec 2026, Ane: the page got laggy again after a day's updates, and
 * nothing caught it before it went out). The same reader's minute as e2e/speed-budget.e2e.mjs, at phone size with the
 * full-size book and the well-used reader: reopen, tap a word, Next word four times, a level, close the panel, scroll,
 * open Vocabulary from a word. WebKit has no record of long frames and cannot slow its processor, so the gaps between
 * frames are measured instead, and a build is judged against another build measured on the same machine, in turns.
 *
 *   node tools/speed-budget-webkit.mjs --app http://127.0.0.1:4173/hilight/ --label head --rounds 3 --out head.json
 *   node tools/speed-budget-webkit.mjs --compare base.json head.json
 * --engine chromium measures the same in Chrome. The workflow .github/workflows/speed-budget.yml runs both builds of a
 * pull request this way; see docs/speed-budget.md.
 */
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const args = process.argv.slice(2);
const value = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);

export const STEPS = ['reopen', 'tap a word', 'Next word', 'press a level', 'close the panel', 'scroll the page', 'open Vocabulary'];

/**
 * How much slower than the base build a step may be on the same machine before the check fails: the longest frame
 * gap may grow by FRAME_RATIO and FRAME_SLACK_MS, the time blocked in all by BLOCKED_RATIO and BLOCKED_SLACK_MS. The
 * slack keeps the noise of a shared machine from failing a change that did nothing.
 */
const FRAME_RATIO = 1.5;
const FRAME_SLACK_MS = 60;
const BLOCKED_RATIO = 1.5;
const BLOCKED_SLACK_MS = 120;


const median = (values) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0;
const summed = (results) => Object.fromEntries(Object.entries(results).map(([step, rs]) => [step, { frame: median(rs.map((r) => r.frame)), blocked: median(rs.map((r) => r.blocked)), all: rs }]));

/** Join the rounds of several runs of one build (measured in turns with another build) into one file. */
function join_(outPath, paths) {
  const runs = paths.map((path) => JSON.parse(readFileSync(path, 'utf8')));
  const results = Object.fromEntries(STEPS.map((step) => [step, runs.flatMap((run) => run.steps[step]?.all ?? [])]));
  const rounds = runs.reduce((sum, run) => sum + run.rounds, 0);
  writeFileSync(outPath, JSON.stringify({ label: runs[0].label, engine: runs[0].engine, rounds, steps: summed(results) }, null, 2));
}

function compare(basePath, headPath) {
  const base = JSON.parse(readFileSync(basePath, 'utf8'));
  const head = JSON.parse(readFileSync(headPath, 'utf8'));
  const over = [];
  console.log(`Speed in ${head.engine}, ${head.label} against ${base.label} (longest frame gap / blocked in all, median of ${head.rounds} rounds):`);
  for (const step of STEPS) {
    const b = base.steps[step];
    const h = head.steps[step];
    if (!b || !h) continue;
    const frameLimit = Math.round(b.frame * FRAME_RATIO + FRAME_SLACK_MS);
    const blockedLimit = Math.round(b.blocked * BLOCKED_RATIO + BLOCKED_SLACK_MS);
    const bad = h.frame > frameLimit || h.blocked > blockedLimit;
    console.log(`  ${bad ? 'SLOWER' : 'ok    '} ${step.padEnd(18)} ${String(b.frame).padStart(5)} -> ${String(h.frame).padStart(5)} ms (limit ${frameLimit})   blocked ${String(b.blocked).padStart(5)} -> ${String(h.blocked).padStart(5)} ms (limit ${blockedLimit})`);
    if (bad) over.push(step);
  }
  if (over.length > 0) {
    console.log(`\nSlower than ${base.label} in ${head.engine}: ${over.join(', ')}. See docs/speed-budget.md.`);
    process.exitCode = 1;
  }
}

async function measure() {
  const require = createRequire(import.meta.url);
  const playwright = require('playwright');
  const { writeFullBook } = await import('../e2e/fixtures/full-book.mjs');
  const app = value('--app', 'http://127.0.0.1:4173/hilight/');
  const engine = value('--engine', 'webkit');
  const rounds = Number(value('--rounds', '3'));
  const label = value('--label', engine);
  const out = value('--out', null);
  const files = writeFullBook(mkdtempSync(join(tmpdir(), 'hilight-full-')));

  const browser = await playwright[engine].launch();
  const context = await browser.newContext({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: engine === 'chromium', deviceScaleFactor: 3 });
  await context.route(/^https?:\/\/(?!127\.0\.0\.1|localhost)/, (route) => route.abort());
  // Every frame's time; a gap between two frames longer than a frame is the page held.
  await context.addInitScript(() => {
    const w = { gaps: [], last: 0 };
    window.__frames = w;
    const tick = (t) => {
      if (w.last) w.gaps.push({ t, gap: t - w.last });
      w.last = t;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  const page = await context.newPage();
  page.on('pageerror', (e) => console.log('page error:', e.message));

  await page.goto(app);
  await page.locator('.start-back .backup-open-input').setInputFiles(files.fullProfile);
  await page.getByRole('button', { name: 'Add from this backup' }).first().evaluate((e) => e.click(), null, { timeout: 15_000 });
  await page.waitForFunction(() => document.querySelector('.data-row-message')?.textContent.includes('Added from the backup'), null, { timeout: 30_000 });
  await page.keyboard.press('Escape');
  await sleep(500);
  await page.getByRole('button', { name: 'Continue reading' }).first().evaluate((e) => e.click(), null, { timeout: 10_000 });
  await page.waitForFunction(() => document.querySelector('.epub-scroller > div')?.shadowRoot?.querySelector('.hl-word'), null, { timeout: 30_000 });
  // The first opening stores the tables of forms and the book, as a reader's earlier visits did.
  await sleep(8000);

  const now = () => page.evaluate(() => performance.now());
  const framesBetween = (from, to) =>
    page.evaluate(({ from, to }) => window.__frames.gaps.filter((g) => g.t > from && g.t - g.gap < to).map((g) => g.gap), { from, to });
  const centre = (box) => ({ x: box.left + box.width / 2, y: box.top + box.height / 2 });
  const wordAt = (k) =>
    page.evaluate((k) => {
      const r = document.querySelector('.epub-scroller > div').shadowRoot;
      const spans = [...r.querySelectorAll('.hl-word:not([data-cont])')].filter((s) => {
        const b = s.getBoundingClientRect();
        return b.top > 140 && b.top < 320 && (s.dataset.word ?? '').length > 3;
      });
      const b = spans[(k * 7) % spans.length].getBoundingClientRect();
      return { left: b.left, top: b.top, width: b.width, height: b.height };
    }, k);
  const panelWord = () => page.evaluate(() => document.querySelector('.hl-popup[role="dialog"] .word-panel-low-word')?.textContent ?? null);
  const button = (test) =>
    page.evaluate((source) => {
      const match = new Function(`return (${source})`)();
      const b = [...document.querySelectorAll('.hl-popup button')].find((b) => match(b) && b.getBoundingClientRect().width > 0);
      if (!b) return null;
      const r = b.getBoundingClientRect();
      return { left: r.left, top: r.top, width: r.width, height: r.height };
    }, test.toString());

  async function tapAWord(k) {
    await page.touchscreen.tap(...Object.values(centre(await wordAt(k))));
    await page.waitForFunction(() => document.querySelector('.hl-popup[role="dialog"] .word-panel-low-word'), null, { timeout: 60_000, polling: 'raf' });
  }

  const results = Object.fromEntries(STEPS.map((step) => [step, []]));
  for (let k = 0; k < rounds; k++) {
    const timed = async (step, act) => {
      const from = await now();
      await act();
      const gaps = await framesBetween(from, await now());
      results[step].push({ frame: Math.round(Math.max(0, ...gaps)), blocked: Math.round(gaps.reduce((sum, g) => sum + Math.max(0, g - 50), 0)) });
    };

    await page.reload();
    const reopened = await page.evaluate(() => performance.now());
    await page.waitForFunction(() => {
      const r = document.querySelector('.epub-scroller > div')?.shadowRoot;
      return [...(r?.querySelectorAll('.hl-word') ?? [])].some((s) => { const b = s.getBoundingClientRect(); return b.top > 0 && b.top < innerHeight; });
    }, null, { timeout: 60_000, polling: 'raf' });
    const wordsAt = await now();
    await sleep(4000);
    const gaps = await framesBetween(wordsAt, await now());
    results.reopen.push({ frame: Math.round(Math.max(0, ...gaps)), blocked: Math.round(gaps.reduce((sum, g) => sum + Math.max(0, g - 50), 0)), wordsAt: Math.round(wordsAt - reopened) });

    await timed('tap a word', async () => {
      await tapAWord(k);
      await sleep(1200);
    });
    await timed('Next word', async () => {
      for (let i = 0; i < 4; i++) {
        const before = await panelWord();
        const next = await button((b) => /Next word/.test(b.textContent));
        await page.touchscreen.tap(centre(next).x, centre(next).y);
        await page.waitForFunction((b) => (document.querySelector('.hl-popup[role="dialog"] .word-panel-low-word')?.textContent ?? null) !== b, before, { timeout: 60_000, polling: 'raf' });
        await sleep(600);
      }
    });
    await timed('press a level', async () => {
      const level = await page.evaluate(() => {
        const b = [...document.querySelectorAll('.hl-popup .level-band button')].find((b) => b.getAttribute('aria-pressed') !== 'true');
        const r = b.getBoundingClientRect();
        return { left: r.left, top: r.top, width: r.width, height: r.height };
      });
      await page.touchscreen.tap(centre(level).x, centre(level).y);
      await sleep(1500);
    });
    await timed('close the panel', async () => {
      for (let i = 0; i < 3; i++) {
        await page.keyboard.press('Escape');
        await sleep(150);
      }
      await sleep(1000);
    });
    await timed('scroll the page', async () => {
      await page.mouse.move(187, 560);
      for (let i = 0; i < 3; i++) {
        for (let j = 0; j < 10; j++) {
          await page.mouse.wheel(0, 40);
          await sleep(16);
        }
        await sleep(900);
      }
      await sleep(1200);
    });
    await timed('open Vocabulary', async () => {
      await tapAWord(k + 1);
      await sleep(800);
      const open = await button((b) => b.getAttribute('aria-label') === 'Open in Vocabulary');
      await page.touchscreen.tap(centre(open).x, centre(open).y);
      await page.waitForFunction(() => document.querySelector('#vocab-panel.open .vt-word'), null, { timeout: 60_000, polling: 'raf' });
      await sleep(1500);
    });
    await page.keyboard.press('Escape');
    await sleep(500);
  }
  await browser.close();

  const steps = summed(results);
  console.log(`${label} in ${engine}, ${rounds} rounds (longest frame gap / blocked in all, median):`);
  for (const [step, s] of Object.entries(steps)) console.log(`  ${step.padEnd(18)} ${String(s.frame).padStart(5)} / ${String(s.blocked).padStart(5)} ms   rounds: ${s.all.map((r) => `${r.frame}/${r.blocked}`).join('  ')}`);
  if (out) writeFileSync(out, JSON.stringify({ label, engine, rounds, steps }, null, 2));
}

if (args.includes('--compare')) compare(value('--compare'), args[args.indexOf('--compare') + 2]);
else if (args.includes('--join')) join_(value('--join'), args.slice(args.indexOf('--join') + 2));
else await measure();
