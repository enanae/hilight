/**
 * Each kind of file a reader can open, at the size of a long novel, on a 4x slowed phone (red-team list, 21 Dec 2026:
 * every kind of file is its own case; big-pdf.e2e.mjs covers PDF). A .txt of a whole novel with a line break at each
 * paragraph, the same with no line breaks at all (copied from the web as one line), and subtitles of a whole TV series.
 * Each must open without freezing the page for more than 3 s at a time.
 */
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const timeouts = { aLongTextFileOpensWithoutLongFreezes: 180_000, aTextFileOnOneLineOpensWithoutLongFreezes: 180_000, aWholeSeriesOfSubtitlesOpensWithoutLongFreezes: 180_000 };

/** It measures how long the page stands still: beside two other files a freeze of 970 ms became 3,072 (28 Dec 2026). */
export const runsAlone = true;

const LONGEST_FREEZE_MS = 3_000;
const WORDS = 'marta vivía en una casa junto al río cada mañana abría la ventana y miraba el agua que corría tranquila entre las piedras su hermano pablo se levantaba tarde'.split(' ');

/** About `count` words of Spanish, as sentences of 12 words. */
function sentences(count) {
  let k = 0;
  const out = [];
  for (let i = 0; i < count; i += 12) {
    const words = Array.from({ length: 12 }, () => WORDS[(k = (k * 31 + 7) % 9973) % WORDS.length]);
    out.push(`${words.join(' ')}.`.replace(/^./, (c) => c.toUpperCase()));
  }
  return out;
}

/** Open the file on a new reader's page at 4x slowed: how long it took and the longest freeze. */
async function openSlowed(ctx, name, text) {
  const path = join(ctx.tempDir(), name);
  writeFileSync(path, text);
  const page = await ctx.newPage({ width: 375, height: 812 });
  await page.session.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `window.__freezes = []; new PerformanceObserver((list) => { for (const e of list.getEntries()) window.__freezes.push(Math.round(e.duration)); }).observe({ type: 'longtask' });`,
  });
  await page.goto(ctx.appUrl);
  await page.session.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const started = Date.now();
  await page.setInputFiles('input[type="file"][accept*=".epub"]', [path]);
  await page.waitForBook({ timeout: 150_000 });
  const openMs = Date.now() - started;
  await page.settled({ atLeast: 1000, timeout: 20_000 });
  await page.session.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  const longest = await page.evaluate(() => Math.max(0, ...window.__freezes));
  const paragraph = await page.evaluate(() => Math.max(0, ...[...window.__e2e.root().querySelectorAll('p, div')].filter((e) => !e.querySelector('p, div')).map((p) => p.textContent.length)));
  ctx.measure(`big files | ${name} opened on a 4x slowed phone`, openMs, 'ms');
  ctx.measure(`big files | ${name}, longest freeze`, longest, 'ms');
  await page.close();
  return { longest, paragraph };
}

export async function aLongTextFileOpensWithoutLongFreezes(ctx) {
  const lines = sentences(300_000);
  const paragraphs = [];
  for (let i = 0; i < lines.length; i += 6) paragraphs.push(lines.slice(i, i + 6).join(' '));
  const { longest } = await openSlowed(ctx, 'novela.txt', paragraphs.join('\n'));
  assert.ok(longest <= LONGEST_FREEZE_MS, `the page froze for ${longest} ms while the .txt opened`);
}

export async function aTextFileOnOneLineOpensWithoutLongFreezes(ctx) {
  const { longest, paragraph } = await openSlowed(ctx, 'una-linea.txt', sentences(300_000).join(' '));
  assert.ok(paragraph < 10_000, `a paragraph of ${paragraph} characters is shown`);
  assert.ok(longest <= LONGEST_FREEZE_MS, `the page froze for ${longest} ms while the one-line .txt opened`);
}

export async function aWholeSeriesOfSubtitlesOpensWithoutLongFreezes(ctx) {
  const time = (s) => `${String(Math.floor(s / 3600)).padStart(2, '0')}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')},000`;
  const cues = sentences(400_000).map((line, i) => `${i + 1}\n${time(i * 3)} --> ${time(i * 3 + 2)}\n${line}\n`);
  const { longest } = await openSlowed(ctx, 'serie.srt', cues.join('\n'));
  assert.ok(longest <= LONGEST_FREEZE_MS, `the page froze for ${longest} ms while the subtitles opened`);
}
