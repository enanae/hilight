#!/usr/bin/env node
// TEMPORARY experiment (not to merge): WebKit's page memory, every 100 ms, while the long book opens, beside what the
// page did then (scripts and files fetched, the page's own console lines, how many elements it holds).
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { longBookReader } from '../e2e/fixtures/long-books.mjs';

const app = process.argv[2] ?? 'http://127.0.0.1:4175/hilight/';
const mb = () => {
  const lines = execFileSync('ps', ['-eo', 'rss=,args='], { encoding: 'utf8' }).split('\n').filter((l) => /WebProcess/.test(l));
  return Math.round(Math.max(0, ...lines.map((l) => Number(l.trim().split(/\s+/)[0]) / 1024)));
};
const { backup } = longBookReader('es', { words: 0 });
const path = join(mkdtempSync(join(tmpdir(), 'hl-')), 'long-es.json');
writeFileSync(path, JSON.stringify(backup));
const playwright = createRequire(import.meta.url)('playwright');
// A variant leaves one thing out, to see what it costs: scale1 (pictures drawn at 1x, not 3x), lazy (the screens
// fetched ahead: Settings, Help...), forms (the tables of word forms), phrases (the expressions lists).
const variant = process.argv[4] ?? 'all';
const LAZY = /SettingsBook|HelpModal|DiaryBook|StudyPage|PlaceTabs|WhereDataGoes|CopiesPlace|SortView|PracticeView|VocabPanel|TocPanel|AnalyserQuestion|EmptyPage|card-sentence|look-ups|comes-in/;
const browser = await playwright.webkit.launch();
const context = await browser.newContext({ viewport: { width: 393, height: 852 }, hasTouch: true, deviceScaleFactor: variant === 'scale1' ? 1 : 3 });
await context.route(/^https?:\/\/(?!127\.0\.0\.1|localhost)/, (route) => route.abort());
await context.route('**/*', (route) => {
  const url = route.request().url();
  if ((variant === 'lazy' && LAZY.test(url)) || (variant === 'forms' && /\/forms\//.test(url)) || (variant === 'phrases' && /expressions-|patterns-/.test(url))) return route.abort();
  return route.fallback();
});
const page = await context.newPage();
const events = [];
page.on('console', (m) => events.push({ t: Date.now(), what: `console ${m.type()}: ${m.text().slice(0, 120)}` }));
page.on('request', (r) => events.push({ t: Date.now(), what: `fetch ${r.url().split('/').slice(-1)[0].slice(0, 60)}` }));
const short = process.argv[3] === 'short';
await page.goto(app);
if (!short) {
  await page.locator('.start-back .backup-open-input').setInputFiles(path);
  await page.getByRole('button', { name: 'Add from this backup' }).first().evaluate((e) => e.click(), null, { timeout: 120_000 });
  await page.waitForFunction(() => document.querySelector('.data-row-message')?.textContent.includes('Added from the backup'), null, { timeout: 600_000 });
  await page.keyboard.press('Escape');
} else {
  // The Spanish starter book: a short book, opened from the start page.
  const pill = page.locator('[aria-label^="Language you are learning"]').first();
  if (!(await pill.textContent()).includes('Spanish')) {
    await pill.click();
    await page.locator('.ink-menu button, .ink-menu [role^=menuitem]').filter({ hasText: /^Spanish/ }).first().click();
  }
}
await sleep(20000);
console.log('settled before open', mb(), 'MB');
events.length = 0;
const samples = [];
const t0 = Date.now();
const timer = setInterval(() => samples.push({ t: Date.now(), mb: mb() }), 100);
const nodes = setInterval(async () => {
  try {
    const n = await page.evaluate(() => {
      let c = document.getElementsByTagName('*').length;
      for (const e of document.querySelectorAll('*')) if (e.shadowRoot) c += e.shadowRoot.querySelectorAll('*').length;
      return c;
    });
    events.push({ t: Date.now(), what: `elements ${n}` });
  } catch {}
}, 1000);
await page.getByRole('button', { name: short ? 'Start with this book' : 'Continue reading' }).first().evaluate((e) => e.click(), null, { timeout: 10_000 });
await sleep(40000);
clearInterval(timer);
clearInterval(nodes);
const settled = samples.filter((x) => x.t > t0 + 30000).map((x) => x.mb);
console.log(`SUMMARY ${short ? 'short' : 'long'} ${variant.padEnd(8)} before ${samples[0]?.mb} MB, peak ${Math.max(...samples.map((x) => x.mb))} MB, after 30 s ${Math.round(settled.reduce((a, b) => a + b, 0) / settled.length)} MB`);
if (process.env.QUIET) {
  await browser.close();
  process.exit(0);
}
// One line per 500 ms: memory, and what happened in it.
for (let at = t0; at < t0 + 40000; at += 500) {
  const s = samples.filter((x) => x.t >= at && x.t < at + 500);
  if (!s.length) continue;
  const e = events.filter((x) => x.t >= at && x.t < at + 500).map((x) => x.what);
  if (at - t0 > 12000 && !e.some((w) => w.startsWith('fetch') || w.startsWith('console'))) continue;
  console.log(`T ${String(((at - t0) / 1000).toFixed(1)).padStart(5)} s  ${String(Math.max(...s.map((x) => x.mb))).padStart(5)} MB  ${e.join(' | ').slice(0, 400)}`);
}
await browser.close();
