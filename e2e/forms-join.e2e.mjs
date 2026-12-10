/**
 * Forms of one word saved at different levels (rows from before a rule of forms knew them to be one word). R21 design A
 * kept them apart until the chapter's end asked; since 10 Dec (Ane) HiLight joins them at once, to the level set last.
 * Uses the small test table (fixtures/form-tables.mjs): preguntaba and preguntó are forms of preguntar.
 */
import assert from 'node:assert/strict';

/** These tests were written for the settings that tests started with before 7 Dec 2026 (a tap changes the level; move-on and the bottom toolbar off), not a new reader's: see newPage in run.mjs. */
export const startsWithOldSettings = true;

export const knownDefects = {};

const PHONE = {};

async function tableInUse(page) {
  await page.waitFor(() => performance.getEntriesByName('hilight forms es', 'measure').length > 0, { timeout: 15_000, message: 'the Spanish table in use' });
}

const storedRows = (page) =>
  page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const open = indexedDB.open('hilight-vocab');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const request = open.result.transaction('words').objectStore('words').getAll();
          request.onsuccess = () => {
            resolve(Object.fromEntries(request.result.filter((row) => row.language === 'es').map((row) => [row.word, row.level])));
            open.result.close();
          };
        };
      }),
  );

/** The Spanish book, its words saved as an older version left them: two forms of preguntar at different levels. */
async function openWithFormsApart(ctx) {
  const page = await ctx.newPage({ ...PHONE, formTables: 'small' });
  await page.goto(ctx.appUrl);
  await page.evaluate(() => localStorage.setItem('hilight-fetch-ahead', 'off'));
  if (process.env.E2E_THEME) await page.evaluate((theme) => localStorage.setItem('hilight-theme', theme), process.env.E2E_THEME);
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  await page.waitForBook();
  await tableInUse(page);
  await page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const open = indexedDB.open('hilight-vocab');
        open.onsuccess = () => {
          const tx = open.result.transaction('words', 'readwrite');
          tx.objectStore('words').put({ language: 'es', word: 'preguntaba', level: 1 });
          tx.objectStore('words').put({ language: 'es', word: 'preguntó', level: 2 });
          tx.oncomplete = () => {
            open.result.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
  );
  await page.reload();
  await page.waitForBook();
  await tableInUse(page);
  await page.settled({ atLeast: 300 });
  return page;
}

/**
 * Ane, 10 Dec (decir and its own row of dicho): forms that HiLight finds to be one word join at once, to the level set
 * last (here neither has a date: the one further along), with a message and its Undo; the chapter's end asks nothing.
 */
export async function formsAtDifferentLevelsJoinOnOpening(ctx) {
  const page = await openWithFormsApart(ctx);
  await page.waitFor(() => window.__e2e.levelsOf('preguntaba').join() === '2' && window.__e2e.levelsOf('preguntó').join() === '2', { message: 'both forms Known' });
  assert.deepEqual(await storedRows(page), { preguntar: 2 });
  await page.evaluate(() => {
    const s = window.__e2e.scroller();
    s.scrollTop = s.scrollHeight;
  });
  await page.settled({ atLeast: 600 });
  assert.equal(await page.evaluate(() => window.__e2e.root().querySelector('.hl-forms-apart')), null, 'nothing asked at the chapter end');
  await page.close();
}
