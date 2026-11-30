/**
 * Tables of word forms (sprint F2, src/forms/, src/app/form-tables.ts): a
 * printed form takes its word's level with no lookup. These tests use the
 * small test table (fixtures/form-tables.mjs: preguntaba and preguntó of
 * preguntar, bajaba and bajó of bajar, casa of casa and casar), except the
 * last, which loads the real Spanish table once.
 */
import assert from 'node:assert/strict';

export const knownDefects = {};

const DESKTOP = { width: 1280, height: 800, mobile: false };

/** The app with fetch-ahead off (so that no lookup runs by itself), the Spanish book open. */
async function openSpanish(ctx, { formTables = 'small', size = {}, tablesOff = false } = {}) {
  const page = await ctx.newPage({ ...size, formTables });
  await page.goto(ctx.appUrl);
  await page.evaluate((off) => {
    localStorage.setItem('hilight-fetch-ahead', 'off');
    if (off) localStorage.setItem('hilight-form-tables', JSON.stringify({ es: 'off' }));
  }, tablesOff);
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  return page;
}

/** Wait until the Spanish table is in use (the app measures its load as "hilight forms es"); its duration in ms. */
async function tableInUse(page, timeout = 15_000) {
  return page.waitFor(
    () => {
      const entries = performance.getEntriesByName('hilight forms es', 'measure');
      return entries.length > 0 ? entries.at(-1).duration : null;
    },
    { timeout, message: 'the Spanish table in use' },
  );
}

async function tap(page, text) {
  const rect = await page.wordRect(text, 0, { scroll: true });
  assert.ok(rect, `"${text}" is on the page`);
  await page.click(rect.x, rect.y);
}

const levels = (page, text) => page.evaluate((t) => window.__e2e.levelsOf(t).join(','), text);

/** Click a Settings switch by its label. */
async function flip(page, label) {
  await page.clickButton('More', { within: '.reader-toolbar' });
  await page.waitFor(() => document.querySelector('#overflow-menu.open'), { message: 'the More menu open' });
  await page.clickButton('Settings', { within: '#overflow-menu', partial: true });
  await page.waitFor((l) => [...document.querySelectorAll('.modal label.setting-label')].some((x) => x.textContent === l), { message: `the switch "${label}"` }, label);
  await page.evaluate((l) => {
    const found = [...document.querySelectorAll('.modal label.setting-label')].find((x) => x.textContent === l);
    document.getElementById(found.htmlFor).click();
  }, label);
}

export async function phoneAFormTakesItsWordsLevelWithNoLookup(ctx) {
  const page = await openSpanish(ctx);
  await tableInUse(page);
  assert.equal(await levels(page, 'preguntó'), '0');
  await tap(page, 'preguntaba');
  // preguntó is a form of the same word in the table: it changes with it, and nothing was looked up.
  await page.waitFor(() => window.__e2e.levelsOf('preguntó').join() === '1' && window.__e2e.levelsOf('preguntaba').join() === '1', {
    message: 'preguntó learning with preguntaba',
  });
  const lookups = page.requests.filter((url) => url.includes('wiktionary'));
  assert.deepEqual(lookups, [], 'no dictionary request');
  // Stored once, on the dictionary form.
  const rows = await page.evaluate(
    () =>
      new Promise((resolve) => {
        const open = indexedDB.open('hilight-vocab');
        open.onsuccess = () => {
          const all = open.result.transaction('words').objectStore('words').getAll();
          all.onsuccess = () => resolve(all.result.map((r) => `${r.language}:${r.word}:${r.level}`));
        };
      }),
  );
  assert.deepEqual(rows, ['es:preguntar:1']);
}

export async function phoneTheTableWorksOfflineAfterTheFirstLoad(ctx) {
  const page = await openSpanish(ctx);
  await tableInUse(page);
  await ctx.server.stop();
  await page.setOffline(true);
  await page.reload();
  await page.waitForBook();
  // Read again from the device: no network.
  await tableInUse(page);
  await tap(page, 'bajaba');
  await page.waitFor(() => window.__e2e.levelsOf('bajó').join() === '1', { message: 'bajó learning with bajaba, offline' });
  await page.setOffline(false);
}

export async function desktopTurningTheTableOffInSettings(ctx) {
  const page = await openSpanish(ctx, { size: DESKTOP });
  await tableInUse(page);
  await tap(page, 'preguntaba');
  await page.waitFor(() => window.__e2e.levelsOf('preguntó').join() === '1', { message: 'preguntó learning' });
  await flip(page, 'Spanish word forms');
  // Off: the forms no longer follow the table; the level stays on preguntar, which is not printed here.
  await page.waitFor(() => window.__e2e.levelsOf('preguntó').join() === '0' && window.__e2e.levelsOf('preguntaba').join() === '0', {
    message: 'the forms back to their own levels',
  });
  const hint = await page.evaluate(() => [...document.querySelectorAll('.modal .setting-row')].find((r) => r.textContent.includes('Spanish word forms'))?.textContent);
  assert.match(hint, /On this device/);
  assert.equal(await page.evaluate(() => localStorage.getItem('hilight-form-tables')), '{"es":"off"}');
}

export async function desktopStatusFollowsListsTheTablesTwoCandidates(ctx) {
  const page = await openSpanish(ctx, { size: DESKTOP });
  await tableInUse(page);
  const rect = await page.wordRect('casa', 0, { scroll: true });
  await page.longPress(rect.x, rect.y);
  await page.waitFor(() => window.__e2e.popup()?.getAttribute('aria-label') === 'Definition of casa', { message: 'the definition of casa' });
  await page.waitFor(() => window.__e2e.popup()?.querySelectorAll('.hl-popup-owner button').length === 2, { message: 'two dictionary forms offered' });
  const offered = await page.evaluate(() =>
    [...window.__e2e.popup().querySelectorAll('.hl-popup-owner button')].map((b) => `${b.textContent}:${b.getAttribute('aria-pressed')}`),
  );
  // The lookup gave casa as its own dictionary form (rule c); the table adds casar.
  assert.deepEqual(offered, ['casa:true', 'casar:false']);
  await page.clickButton('casar', { within: '.hl-popup-owner' });
  await page.waitFor(() => window.__e2e.words('casa').every((s) => s.dataset.word === 'casar'), { message: 'casa saved as casar' });
}

export async function phoneTheRealSpanishTableLoadsAndKnowsFiveForms(ctx) {
  // Opened with the table off, to measure the heap with the book alone; then turned on in Settings.
  const page = await openSpanish(ctx, { formTables: 'real', tablesOff: true });
  // The JS heap, and the memory outside it: typed arrays' buffers (backingStorageSize) and the embedder's heap, where long strings can live.
  const heap = async () => {
    await page.memory();
    const usage = await page.session.send('Runtime.getHeapUsage');
    return { js: usage.usedSize, buffers: usage.backingStorageSize ?? 0, embedder: usage.embedderHeapUsedSize ?? 0 };
  };
  const before = await heap();
  await flip(page, 'Spanish word forms');
  const ms = await tableInUse(page, 60_000);
  const after = await heap();
  ctx.measure('real Spanish table: fetch, decompress, index until in use', ms);
  ctx.measure('JS heap before the Spanish table', before.js / 1e6, 'MB');
  ctx.measure('JS heap with the Spanish table in use', after.js / 1e6, 'MB');
  ctx.measure('array buffers before the table', before.buffers / 1e6, 'MB');
  ctx.measure('array buffers with the table in use', after.buffers / 1e6, 'MB');
  ctx.measure('embedder heap before the table', before.embedder / 1e6, 'MB');
  ctx.measure('embedder heap with the table in use', after.embedder / 1e6, 'MB');
  await page.key('Escape');
  await page.waitFor(() => !document.querySelector('.modal'), { message: 'Settings closed' });
  for (const word of ['vivía', 'tenía', 'abría', 'corría', 'daba']) {
    await tap(page, word);
    await page.waitFor((w) => window.__e2e.levelsOf(w)[0] === '1', { message: `${word} learning` }, word);
  }
  const rows = await page.evaluate(
    () =>
      new Promise((resolve) => {
        const open = indexedDB.open('hilight-vocab');
        open.onsuccess = () => {
          const all = open.result.transaction('words').objectStore('words').getAll();
          all.onsuccess = () => resolve(all.result.map((r) => r.word).sort());
        };
      }),
  );
  assert.deepEqual(rows, ['abrir', 'correr', 'dar', 'tener', 'vivir']);
}
