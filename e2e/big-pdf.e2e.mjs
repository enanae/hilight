/**
 * A long PDF on a phone (red-team lag list, 21 Dec 2026): a novel of 600 pages set without gaps or indents between
 * paragraphs, so that each chapter reads as one paragraph of 94,000 characters. On a 4x slowed phone that froze the
 * page for 7 to 12 s while the first chapter was shown. Long paragraphs are now cut in every section (epub.ts), and the
 * page may not be frozen for more than 3 s at a time.
 */
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pdf } from './fixtures/books.mjs';

export const timeouts = { aLongPdfWithoutParagraphGapsOpensWithoutLongFreezes: 180_000 };

/** It times the app: beside two other runs on the machine, the same PDF took 15 seconds to open instead of 5. */
export const runsAlone = true;

const PAGES = 600;
const LINES = 48;
/** Each chapter's pages; a chapter's heading opens its first page. */
const CHAPTER_PAGES = 40;
const LONGEST_FREEZE_MS = 3_000;

const WORDS = 'marta vivía en una casa junto al río cada mañana abría la ventana y miraba el agua que corría tranquila entre las piedras su hermano pablo se levantaba tarde'.split(' ');

function longPdf() {
  let k = 0;
  const line = () => Array.from({ length: 9 }, () => WORDS[(k = (k * 31 + 7) % 9973) % WORDS.length]).join(' ');
  return pdf('Grande', Array.from({ length: PAGES }, (_, p) => Array.from({ length: LINES }, (_, l) => (p % CHAPTER_PAGES === 0 && l === 0 ? `# Capitulo ${p / CHAPTER_PAGES + 1}` : line()))));
}

export async function aLongPdfWithoutParagraphGapsOpensWithoutLongFreezes(ctx) {
  const path = join(ctx.tempDir(), 'grande.pdf');
  writeFileSync(path, longPdf());
  const page = await ctx.newPage({ width: 375, height: 812 });
  await page.session.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `window.__freezes = []; new PerformanceObserver((list) => { for (const e of list.getEntries()) window.__freezes.push(Math.round(e.duration)); }).observe({ type: 'longtask' });`,
  });
  await page.goto(ctx.appUrl);
  await page.session.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const started = Date.now();
  await page.setInputFiles('input[type="file"][accept*=".epub"]', [path]);
  await page.waitForBook({ timeout: 120_000 });
  const openMs = Date.now() - started;
  await page.settled({ atLeast: 1000, timeout: 20_000 });
  await page.session.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  const longest = await page.evaluate(() => Math.max(0, ...window.__freezes));
  const paragraph = await page.evaluate(() => Math.max(...[...window.__e2e.root().querySelectorAll('p')].map((p) => p.textContent.length)));
  ctx.measure('long PDF | 600 pages without paragraph gaps, opened on a 4x slowed phone', openMs, 'ms');
  ctx.measure('long PDF | longest freeze while it opened', longest, 'ms');
  assert.ok(paragraph < 10_000, `a paragraph of ${paragraph} characters is shown`);
  assert.ok(longest <= LONGEST_FREEZE_MS, `the page froze for ${longest} ms while the PDF opened`);
}
