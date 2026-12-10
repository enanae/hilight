/**
 * Tables of word forms (sprint F2, src/forms/, src/app/form-tables.ts): a
 * printed form takes its word's level with no lookup. These tests use the
 * small test table (fixtures/form-tables.mjs: preguntaba and preguntó of
 * preguntar, bajaba and bajó of bajar, casa of casa and casar), except the
 * last, which loads the real Spanish table once.
 */
import assert from 'node:assert/strict';
import { openSettingsAt } from './lib/settings.mjs';

/** These tests were written for the settings that tests started with before 7 Dec 2026 (a tap changes the level; move-on and the bottom toolbar off), not a new reader's: see newPage in run.mjs. */
export const startsWithOldSettings = true;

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

/** The rows of a store of hilight-vocab for Spanish, read without the app. */
function storeRows(page, store) {
  return page.evaluate(
    (name) =>
      new Promise((resolve, reject) => {
        const open = indexedDB.open('hilight-vocab');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const request = open.result.transaction(name).objectStore(name).getAll();
          request.onsuccess = () => {
            resolve(request.result.filter((row) => row.language === 'es'));
            open.result.close();
          };
          request.onerror = () => reject(request.error);
        };
      }),
    store,
  );
}

/**
 * Ane, 4 Dec 2026: "lo", "una" and "los" came back unknown after every update. An earlier lookup had left "los" as
 * a form of "el" in the lemma cache; at the next start, before the table was read, the level of "los" was moved to
 * "el", and the table, once read, says "los" is a dictionary form of its own.
 */
export async function aReloadKeepsTheLevelsOfWordsThatAreTheirOwnForm(ctx) {
  const page = await openSpanish(ctx);
  await tableInUse(page);
  await page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const open = indexedDB.open('hilight-vocab');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const tx = open.result.transaction(['words', 'lemma-cache'], 'readwrite');
          tx.objectStore('lemma-cache').put({ language: 'es', word: 'los', lemma: 'el', rules: 2 });
          tx.objectStore('lemma-cache').put({ language: 'es', word: 'una', lemma: 'un', rules: 2 });
          tx.objectStore('words').put({ language: 'es', word: 'los', level: 2 });
          tx.objectStore('words').put({ language: 'es', word: 'una', level: 2 });
          tx.oncomplete = () => {
            open.result.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
  );
  for (let start = 0; start < 2; start++) {
    await page.reload();
    await page.waitForBook();
    await tableInUse(page);
    await page.waitFor(() => !window.__e2e.busy(), { message: 'the page settled' });
    const words = Object.fromEntries((await storeRows(page, 'words')).map((row) => [row.word, row.level]));
    assert.equal(words.los, 2, `"los" keeps its level at start ${start + 1} (${JSON.stringify(words)})`);
    assert.equal(words.una, 2, `"una" keeps its level at start ${start + 1}`);
    assert.equal(words.el, undefined, '"el" was given no level');
    for (const word of ['los', 'una']) {
      const shown = (await levels(page, word)).split(',');
      assert.ok(shown.length > 0 && shown.every((level) => level === '2'), `every "${word}" shows its level (${shown})`);
    }
  }
}

/** On Settings › Data › What leaves this device, download a file that is not on the device, or remove one that is (answering its question). */
async function flip(page, name) {
  await openSettingsAt(page, 'privacy');
  const action = await page.waitFor(
    (n) => {
      const b = window.__e2e.button(`Download ${n}`, '.modal') ?? window.__e2e.button(`Remove ${n}`, '.modal');
      b?.scrollIntoView({ block: 'center' });
      return b?.getAttribute('aria-label') ?? null;
    },
    { message: `Download or Remove for "${name}"` },
    name,
  );
  await page.clickButton(action, { within: '.modal' });
  if (action.startsWith('Remove')) await page.clickButton(`Remove ${name} for now`, { within: '.modal' });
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
  await page.waitForOfflineReady();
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
  const row = await page.waitFor(() => [...document.querySelectorAll('.modal .storage-row')].find((r) => r.textContent.includes('Spanish word forms') && r.querySelector('button')?.textContent === 'Download')?.textContent, {
    message: 'the row offers to download the forms again',
  });
  assert.match(row, /Not on this (device|computer|phone|tablet)/);
  assert.equal(await page.evaluate(() => localStorage.getItem('hilight-form-tables')), '{"es":"off"}');
}

export async function desktopStatusFollowsListsTheTablesTwoCandidates(ctx) {
  const page = await openSpanish(ctx, { size: DESKTOP });
  await tableInUse(page);
  const rect = await page.wordRect('casa', 0, { scroll: true });
  await page.longPress(rect.x, rect.y);
  await page.waitFor(() => window.__e2e.popupLabel() === 'Definition of casa', { message: 'the definition of casa' });
  // The word it is looked up as is chosen on the panel's Fix tab (story FX4), here for every "casa".
  await page.clickButton('Fix', { within: '.hl-popup .word-panel-tabs' });
  await page.clickButton('Definition', { within: '.hl-popup', partial: true, reveal: true });
  await page.clickButton('None fit? Look it up as another word', { within: '.hl-popup', partial: true, reveal: true });
  await page.clickButton('Every', { within: '.fix-where', partial: true, reveal: true });
  await page.waitFor(() => window.__e2e.popup()?.querySelectorAll('.fix-choices button').length === 2, { message: 'two dictionary forms offered' });
  const offered = await page.evaluate(() =>
    [...window.__e2e.popup().querySelectorAll('.fix-choices button')].map((b) => `${b.textContent}:${b.getAttribute('aria-pressed')}`),
  );
  // The lookup gave casa as its own dictionary form (rule c); the table adds casar.
  assert.deepEqual(offered, ['casa:true', 'casar:false']);
  await page.clickButton('casar', { within: '.fix-choices', reveal: true });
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
  await page.escapeOut({ message: 'Settings closed' });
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
