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
  await page.waitFor(() => document.querySelector('.language-pack-progress, [data-hl-finishing]') === null, { timeout: 120_000, message: 'the Japanese language pack ready' });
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

/**
 * On an iPhone the smaller pack splits the book even when Sudachi was picked (a backup from a laptop, say): in the
 * iPhone simulator Sudachi took Safari's page past 1,500 MB, where iOS closes a page at about 1,060 MB (20 Dec 2026).
 * Settings says so instead of offering the choice.
 */
export async function anIphoneSplitsJapaneseWithTheSmallerPack(ctx) {
  const page = await ctx.newPage({ width: 375, height: 812, mobile: true });
  await page.session.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `Object.defineProperty(navigator, 'userAgent', { get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' });`,
  });
  await page.goto(ctx.appUrl);
  await page.evaluate(() => {
    localStorage.setItem('hilight-analysers', JSON.stringify({ ja: 'yes' }));
    localStorage.setItem('hilight-japanese-word-data', 'sudachi');
  });
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(STARTER, { timeout: 30_000 });
  await page.waitFor(() => document.querySelector('.language-pack-progress, [data-hl-finishing]') === null, { timeout: 120_000, message: 'the Japanese language pack ready' });
  const fetched = await page.evaluate(() => performance.getEntriesByType('resource').map((r) => r.name.split('/').pop()));
  assert.ok(!fetched.some((name) => /sudachi/i.test(name)), `no Sudachi file is fetched (fetched ${fetched.filter((n) => /wasm|worker/.test(n)).join(', ')})`);
  assert.ok(fetched.some((name) => /lindera|ipadic/i.test(name)), 'the smaller pack is fetched');
  // The pick itself is kept, for the reader's other devices.
  assert.equal(await page.evaluate(() => localStorage.getItem('hilight-japanese-word-data')), 'sudachi');
}
