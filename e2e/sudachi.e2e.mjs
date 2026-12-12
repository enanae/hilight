/** The Sudachi Japanese language pack, picked in Settings: downloaded from the site, built in its worker, the book split by it. */
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import files from '../src/text/analysers/sudachi-files.json' with { type: 'json' };

/** The pack's files are not in git: without them the app falls back to simpler splitting, so say what is missing instead. */
function assertPackBuilt(ctx) {
  const missing = files.files.map((f) => join(ctx.buildDir, 'sudachi', files.version, f.name)).filter((path) => !existsSync(path));
  assert.deepEqual(missing, [], 'the Sudachi files are in the build: run `npm run sudachi-files`, then build again (not --reuse)');
}

/** These tests were written for the settings that tests started with before 7 Dec 2026 (a tap changes the level; move-on and the bottom toolbar off), not a new reader's: see newPage in run.mjs. */
export const startsWithOldSettings = true;

export const knownDefects = {};

const STARTER = new URL('../tests/fixtures/rashomon.epub', import.meta.url).pathname;

async function openWithPack(ctx, pack) {
  const page = await ctx.newPage({ width: 375, height: 812, mobile: true });
  await page.goto(ctx.appUrl);
  await page.evaluate((kind) => {
    localStorage.setItem('hilight-analysers', JSON.stringify({ ja: 'yes' }));
    localStorage.setItem('hilight-japanese-word-data', kind);
  }, pack);
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(STARTER, { timeout: 30_000 });
  await page.waitFor(() => document.querySelector('.language-pack-progress') === null, { timeout: 120_000, message: 'the Japanese language pack ready' });
  return page;
}

const wordsShown = (page) => page.evaluate(() => window.__e2e.words().map((s) => s.dataset.word));

export async function sudachiSplitsTheJapaneseStarterBook(ctx) {
  assertPackBuilt(ctx);
  const started = Date.now();
  const page = await openWithPack(ctx, 'sudachi');
  ctx.measure('Sudachi: book open to words split', Date.now() - started, 'ms');
  const words = await wordsShown(page);
  // Sudachi keeps そうして whole at the start of a clause (the rules join what it cuts), and splits verbs as IPADIC does.
  assert.ok(words.includes('そうして'), 'そうして is one word');
  // 羅生門 is a word of Sudachi's dictionary; IPADIC cuts the name of the gate into 羅生 + 門.
  assert.ok(words.includes('羅生門'), '羅生門 is one word');
  assert.ok(words.includes('忘れる'), '忘れている is saved as 忘れる');
  const memory = await page.memory();
  ctx.measure('Sudachi: page JS heap', Math.round(memory.jsHeapUsed / 1e6), 'MB');
}

export async function ipadicStaysTheDefaultJapanesePack(ctx) {
  const page = await ctx.newPage({ width: 375, height: 812, mobile: true });
  await page.goto(ctx.appUrl);
  assert.equal(await page.evaluate(() => localStorage.getItem('hilight-japanese-word-data')), 'ipadic');
}
