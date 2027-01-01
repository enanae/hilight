/**
 * HiLight closed in the middle of adding a backup (red-team, 26 Dec 2026): the words were there afterwards and the
 * Practice records were not, and nothing said so. At the next start HiLight goes on, and everything is there.
 */
import assert from 'node:assert/strict';
import { writeFullBook } from './fixtures/full-book.mjs';

export const knownDefects = {};

/** Where HiLight is closed: at its first write to this database, or among the settings. */
const STOPS = ['hilight-vocab', 'hilight-phrases', 'hilight-notes', 'hilight-practice', 'hilight-library', 'a setting'];

/** How many rows each store has, and the stored settings that a backup brings. */
const kept = (page) =>
  page.evaluate(async () => {
    const counts = {};
    for (const [name, store] of [['hilight-vocab', 'words'], ['hilight-phrases', 'phrases'], ['hilight-notes', 'notes'], ['hilight-practice', 'words'], ['hilight-library', 'books']]) {
      counts[name] = await new Promise((resolve) => {
        const request = indexedDB.open(name);
        request.onupgradeneeded = () => request.transaction.abort();
        request.onerror = () => resolve(0);
        request.onsuccess = () => {
          const db = request.result;
          const keys = db.transaction(store).objectStore(store).getAllKeys();
          keys.onsuccess = () => {
            db.close();
            // "words:…" is the count of a book's words, worked out again from the book.
            resolve(keys.result.filter((key) => !String(key).startsWith('words:')).length);
          };
        };
      });
    }
    return { ...counts, theme: localStorage.getItem('hilight-theme'), positions: localStorage.getItem('hilight-book-positions') };
  });

async function addBackup(page, file) {
  await page.setInputFiles('.start-back .backup-open-input', [file]);
  await page.waitFor(() => window.__e2e.button('Add from this backup') !== null, { message: 'what the backup would do' });
  await page.clickButton('Add from this backup', { reveal: true });
}

/** From its first write to `place` on, the page does nothing more: it stands still until its process is ended. */
const standStillAt = (page, place) =>
  page.evaluate((where) => {
    const standStill = () => {
      for (;;);
    };
    const transaction = IDBDatabase.prototype.transaction;
    IDBDatabase.prototype.transaction = function (stores, mode, ...rest) {
      if (this.name === where && mode === 'readwrite') standStill();
      return transaction.call(this, stores, mode, ...rest);
    };
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (where === 'a setting' && key === 'hilight-levels') standStill();
      return setItem.call(this, key, value);
    };
  }, place);

const REST_ADDED = 'HiLight was closed while your backup was being added. The rest has now been added.';
/** Longer than the backup takes to reach its last part. */
const REACHED_MS = 2500;

export async function aBackupIsAddedWholeThoughHiLightIsClosedInTheMiddle(ctx) {
  const { fullProfile } = writeFullBook(ctx.tempDir('backup'));
  const whole = await ctx.newPage();
  await whole.goto(ctx.appUrl);
  await addBackup(whole, fullProfile);
  await whole.waitFor(() => document.querySelector('.data-row-message')?.textContent.includes('Added from the backup'), { timeout: 15_000, message: 'the backup added' });
  await whole.settled({ atLeast: 1000 });
  const expected = await kept(whole);
  assert.ok(Object.values(expected).every(Boolean), `the backup brings something of each kind: ${JSON.stringify(expected)}`);
  await whole.close();

  for (const place of STOPS) {
    const page = await ctx.newPage();
    await page.goto(ctx.appUrl);
    await standStillAt(page, place);
    await addBackup(page, fullProfile);
    await new Promise((resolve) => setTimeout(resolve, REACHED_MS));
    await page.crash();
    await page.goto(ctx.appUrl);
    await page.waitFor((said) => document.body.innerText.includes(said), { timeout: 15_000, message: `the rest added after HiLight was closed at ${place}` }, REST_ADDED);
    assert.deepEqual(await kept(page), expected, `closed at ${place}`);
    assert.equal(await page.evaluate(() => localStorage.getItem('hilight-backup-under-way')), null, 'nothing is left to add at the next start');
    await page.close();
  }
}

/** A second tab leaves alone what the first is still adding, and goes on with it once the first is closed. */
export async function aSecondTabWaitsWhileTheFirstAddsTheBackup(ctx) {
  const { fullProfile } = writeFullBook(ctx.tempDir('backup'));
  const first = await ctx.newPage();
  await first.goto(ctx.appUrl);
  const second = await ctx.newPage();
  await second.goto(ctx.appUrl);
  // A new tab of the tests empties the device's storage, after which Chrome no longer shares locks with the tabs before it.
  await first.reload();
  await standStillAt(first, 'hilight-practice');
  await addBackup(first, fullProfile);
  await new Promise((resolve) => setTimeout(resolve, REACHED_MS));

  await second.reload();
  await second.settled({ atLeast: 1500 });
  assert.ok(!(await second.evaluate((said) => document.body.innerText.includes(said), REST_ADDED)), 'nothing is added while the first tab adds it');
  await first.crash();
  await second.reload();
  await second.waitFor((said) => document.body.innerText.includes(said), { timeout: 15_000, message: 'the rest added once the first tab is closed' }, REST_ADDED);
  assert.equal((await kept(second))['hilight-practice'], 1204);
}
