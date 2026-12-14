/** The Kiwi Korean language pack (the default for Korean): downloaded from the site, built in its worker, the book split by it. */
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import model from '../src/text/analysers/kiwi-files.json' with { type: 'json' };

/** The model files are not in git: without them the app falls back to simpler splitting, so say what is missing instead. */
function assertPackBuilt(ctx) {
  const missing = model.files.map((f) => join(ctx.buildDir, 'kiwi', model.version, f.name)).filter((path) => !existsSync(path));
  assert.deepEqual(missing, [], 'the Kiwi model is in the build: run `npm run kiwi-model`, then build again (not --reuse)');
}

/** These tests were written for the settings that tests started with before 7 Dec 2026 (a tap changes the level; move-on and the bottom toolbar off), not a new reader's: see newPage in run.mjs. */
export const startsWithOldSettings = true;

export const knownDefects = {};

const BOOK = new URL('../tests/fixtures/bang-jeonghwan.epub', import.meta.url).pathname;

export async function kiwiSplitsAKoreanBook(ctx) {
  assertPackBuilt(ctx);
  const page = await ctx.newPage({ width: 375, height: 812, mobile: true });
  await page.goto(ctx.appUrl);
  await page.evaluate(() => localStorage.setItem('hilight-analysers', JSON.stringify({ ko: 'yes' })));
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  const started = Date.now();
  await page.openBook(BOOK, { timeout: 30_000 });
  await page.waitFor(() => document.querySelector('.language-pack-progress') === null, { timeout: 120_000, message: 'the Korean language pack ready' });
  ctx.measure('Kiwi: book open to words split', Date.now() - started, 'ms');
  const words = await page.evaluate(() => window.__e2e.words().map((s) => s.dataset.word));
  assert.ok(words.length > 50, 'the page has words');
  // Kiwi takes endings off verbs, so no saved word keeps the polite ending the book is written in.
  assert.ok(!words.some((w) => w.endsWith('습니다')), 'no word keeps a polite ending');
  assert.ok(words.some((w) => w.endsWith('다')), 'verbs are saved in their dictionary form');
}

/**
 * The Korean starter's African names, spelled in Hangul, are read whole and shown as names: Kiwi alone cut 아난시 into
 * the cry 아 "ah" and 난시 "astigmatism" (the whole book is read for names before its words are shown).
 */
export async function hangulNamesInTheStarterAreWholeNames(ctx) {
  assertPackBuilt(ctx);
  const page = await ctx.newPage({ width: 375, height: 812, mobile: true });
  await page.goto(ctx.appUrl);
  await page.evaluate(() => localStorage.setItem('hilight-analysers', JSON.stringify({ ko: 'yes' })));
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(new URL('../public/starters/ko.epub', import.meta.url).pathname, { timeout: 30_000 });
  await page.waitFor(() => document.querySelector('.language-pack-progress') === null, { timeout: 120_000, message: 'the Korean language pack ready' });
  await page.openPlace('Contents');
  await page.waitFor(() => document.querySelector('#toc-panel.open'), { message: 'the contents panel' });
  await page.evaluate(() => [...document.querySelectorAll('#toc-panel button, #toc-panel a')].find((e) => e.textContent.includes('아난시와 지혜'))?.scrollIntoView({ block: 'center' }));
  await page.goToChapter('아난시와 지혜');
  const spans = () => page.evaluate(() => window.__e2e.words().map((s) => ({ text: s.textContent, word: s.dataset.word, name: s.dataset.name !== undefined })));
  await page.waitFor(() => window.__e2e.words().some((s) => s.textContent.startsWith('아난시') && s.dataset.name !== undefined), { timeout: 30_000, message: '아난시 shown as a name' });
  const anansi = (await spans()).filter((s) => s.text.startsWith('아난시') || s.text === '아' || s.text.startsWith('난시'));
  assert.ok(anansi.length > 0, 'the chapter shows 아난시');
  assert.deepEqual(
    anansi.filter((s) => !s.name || s.word !== '아난시'),
    [],
    'every 아난시 is one word, saved as 아난시 and shown as a name',
  );
}
