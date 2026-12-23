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
export const timeouts = { marksStayWhenTheJapanesePackIsChanged: 300_000, marksStayAfterACloseWhileSudachiRan: 300_000 };

const STARTER = new URL('../tests/fixtures/rashomon.epub', import.meta.url).pathname;

const PHONE = { width: 375, height: 812, mobile: true };
const LAPTOP = { width: 1280, height: 800, mobile: false };

async function openWithPack(ctx, pack, size = PHONE) {
  const page = await ctx.newPage(size);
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
  // The book is shown split the simpler way for a moment before the pack's words are drawn.
  await page.waitFor(() => window.__e2e.words().some((s) => s.dataset.word === '忘れる'), { message: '忘れている is saved as 忘れる' });
  ctx.measure('Sudachi: book open to words split', Date.now() - started, 'ms');
  const words = await wordsShown(page);
  // Sudachi keeps そうして whole at the start of a clause (the rules join what it cuts), and splits verbs as IPADIC does.
  assert.ok(words.includes('そうして'), 'そうして is one word');
  // 羅生門 is a word of Sudachi's dictionary; IPADIC cuts the name of the gate into 羅生 + 門.
  assert.ok(words.includes('羅生門'), '羅生門 is one word');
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

/** Give a printed word the level Known: its button in the word panel on a phone, two clicks on a laptop. */
async function markKnown(page, text, size) {
  // The first line of it: a word broken over two lines has the middle of its box in other words.
  const place = await page.waitFor(
    (t) => {
      const box = window.__e2e.words(t).find(window.__e2e.inView)?.getClientRects()[0];
      return box ? { x: box.left + box.width / 2, y: box.top + box.height / 2 } : null;
    },
    { message: `${text} on the page as one word` },
    text,
  );
  if (size.mobile) {
    await page.click(place.x, place.y);
    await page.clickButton('Known', { within: '.hl-popup .level-band', partial: true, timeout: 10_000 });
  } else {
    for (const level of ['1', '2']) {
      await page.click(place.x, place.y, { pointer: 'mouse' });
      await page.waitFor((t, l) => window.__e2e.words(t)[0]?.dataset.level === l, { message: `the click gave ${text} level ${level}` }, text, level);
      // Apart: two clicks at once count as one (a double click).
      await page.settled({ atLeast: 600 }).catch(() => {});
    }
  }
  await page.key('Escape');
  await page.waitFor((t) => window.__e2e.words(t)[0]?.dataset.level === '2', { message: `${text} shows Known` }, text);
  await page.settled({ atLeast: 300 }).catch(() => {});
}

async function reopenWithPack(page, pack) {
  await page.evaluate((kind) => localStorage.setItem('hilight-japanese-word-data', kind), pack);
  await page.reload();
  await page.waitForBook({ timeout: 60_000 });
  await page.waitFor(() => document.querySelector('.language-pack-progress, [data-hl-finishing]') === null, { timeout: 120_000, message: `${pack} ready` });
}

const showsKnown = (page, text) => page.waitFor((t) => window.__e2e.words(t)[0]?.dataset.level === '2', { timeout: 20_000, message: `${text} still shows Known` }, text);

/**
 * A word marked with one Japanese pack shows its level with the other, though that pack cuts the word otherwise, and
 * nothing saved is rewritten (22 Dec 2026: 引取り手 is 引取り + 手 to Sudachi, 路ばた is 路 + ば + た to IPADIC). 揉 is a
 * noun to IPADIC and 揉む to Sudachi, which only the splits kept from before the change can tell to be the same place.
 */
export async function marksStayWhenTheJapanesePackIsChanged(ctx) {
  assertPackBuilt(ctx);
  for (const size of [PHONE, LAPTOP]) {
    const page = await openWithPack(ctx, 'ipadic', size);
    // The one further up first: marking the lower one moves the page up on a phone.
    await markKnown(page, '揉', size);
    await markKnown(page, '引取り手', size);
    await reopenWithPack(page, 'sudachi');
    await showsKnown(page, '引取り手');
    await showsKnown(page, '揉');
    await markKnown(page, '路ばた', size);
    await reopenWithPack(page, 'ipadic');
    await showsKnown(page, '路ばた');
    await showsKnown(page, '引取り手');
    await showsKnown(page, '揉');
    const saved = await page.evaluate(async () => {
      const db = await new Promise((resolve) => Object.assign(indexedDB.open('hilight-vocab'), { onsuccess: (e) => resolve(e.target.result) }));
      const rows = await new Promise((resolve) => Object.assign(db.transaction('words').objectStore('words').getAll(), { onsuccess: (e) => resolve(e.target.result) }));
      db.close();
      return rows.map((row) => `${row.word} ${row.level}`).sort();
    });
    assert.deepEqual(saved, ['引取り手 2', '揉 2', '路ばた 2'], 'the saved words are the three marked, as they were marked');
    await page.close();
  }
}

/**
 * A close while the Sudachi pack ran and got no further: the visit after uses the splits kept on the device without
 * starting the pack, so a word marked with it keeps its highlight (揉 is 揉む to Sudachi, which the simpler way of
 * splitting cannot tell). As crash-guard:marksStayAfterACloseWhileTheKoreanPackRan, for Japanese.
 */
export async function marksStayAfterACloseWhileSudachiRan(ctx) {
  assertPackBuilt(ctx);
  const page = await openWithPack(ctx, 'sudachi');
  await page.waitFor(
    async () => {
      const cache = await caches.open('hilight-book-splits');
      for (const request of await cache.keys()) if (request.url.includes('/ja/sudachi') && (await (await cache.match(request)).json()).forms === 'all') return true;
      return null;
    },
    { timeout: 120_000, message: 'the book split and kept' },
  );
  await markKnown(page, '揉', PHONE);
  await page.reload();
  await page.waitForBook({ timeout: 60_000 });
  await page.settled({ atLeast: 1000 });
  await page.evaluate(() => {
    const inUse = JSON.parse(localStorage.getItem('hilight-in-use'));
    for (const tab of Object.values(inUse.tabs)) if (tab.open) tab.holder = { kind: 'pack', language: 'ja' };
    localStorage.setItem('hilight-in-use', JSON.stringify(inUse));
  });
  // Never answered: the page is gone.
  void page.session.send('Page.crash').catch(() => {});
  await new Promise((resolve) => setTimeout(resolve, 1000));
  await page.goto(ctx.appUrl);
  await page.waitForBook({ timeout: 60_000 });
  await page.waitFor(() => document.querySelector('.action-toast')?.textContent.includes('closed unexpectedly') || null, { timeout: 15_000, message: 'the message' });
  await showsKnown(page, '揉');
  const holders = await page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('hilight-in-use')).tabs).map((tab) => tab.holder?.kind ?? null));
  assert.ok(!holders.includes('pack'), 'the pack does not start');
}
