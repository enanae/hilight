/**
 * "is" and "are" are one word, "be", and HiLight knows it before either is marked (28 Dec 2026). It learned it only when
 * it looked them up, so "are", marked Learning, changed "is" from Known to Learning when the app was opened again.
 *
 * The first two tests use the real table of English word forms, with looking words up ahead turned off until the reload:
 * on a long page it stops after twelve words, and a word further on is as unknown as every word is here.
 */
import assert from 'node:assert/strict';

export const knownDefects = {};

const LAPTOP = { width: 1280, height: 800, mobile: false };
const LEARNING = '1';
const KNOWN = '2';

const levelsOf = (page, word) => page.evaluate((w) => [...new Set(window.__e2e.levelsOf(w))].join(' and '), word);

async function openApp(ctx) {
  const page = await ctx.newPage({ ...LAPTOP, formTables: 'real', newReaderDefaults: true });
  await page.goto(ctx.appUrl);
  await setLookingAhead(page, 'off');
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  return page;
}

async function setLookingAhead(page, setting) {
  await page.evaluate((value) => localStorage.setItem('hilight-fetch-ahead', value), setting);
  await page.reload();
}

const tableInUse = (page) =>
  page.waitFor(() => performance.getEntriesByName('hilight forms en', 'measure').length > 0, { timeout: 60_000, message: 'the table of English word forms in use' });

/** A click gives Learning, a second one Known. */
async function clickUntil(page, word, level) {
  const rect = await page.wordRect(word, 0, { scroll: true });
  for (let press = 1; press <= Number(level); press++) {
    await page.click(rect.x, rect.y, { pointer: 'mouse' });
    await page.waitFor((w, l) => window.__e2e.levelsOf(w)[0] === l, { message: `${word} at level ${press}` }, word, String(press));
    // Apart: two clicks at once count as one (a double click).
    await page.settled({ atLeast: 600 });
  }
  await page.key('Escape');
}

/** Open the app again, with words looked up ahead, and wait until they have been. */
async function openAgain(page) {
  await setLookingAhead(page, 'on');
  await page.waitForBook();
  await tableInUse(page);
  await page.settled({ atLeast: 2500 });
}

export async function aFormMarkedLaterChangesTheOtherFormsAtOnceAndNotAfterAReload(ctx) {
  const page = await openApp(ctx);
  await page.openBook(ctx.books.englishIsAndAre);
  await tableInUse(page);
  await clickUntil(page, 'is', KNOWN);
  assert.equal(await levelsOf(page, 'are'), KNOWN, '"are" shows the level given to "is"');
  // From Known, a click goes on to the first level.
  const rect = await page.wordRect('are', 0, { scroll: true });
  await page.click(rect.x, rect.y, { pointer: 'mouse' });
  await page.waitFor((known) => window.__e2e.levelsOf('are')[0] !== known, { message: 'the click changed "are"' }, KNOWN);
  await page.settled({ atLeast: 600 });
  const given = await levelsOf(page, 'are');
  assert.equal(await levelsOf(page, 'is'), given, '"is" shows it at once');
  await openAgain(page);
  assert.deepEqual([await levelsOf(page, 'is'), await levelsOf(page, 'are')], [given, given], 'both are the same after a reload');
}

export async function levelsGivenBeforeTheTableCameStayAsTheyAre(ctx) {
  const page = await openApp(ctx);
  await page.evaluate(
    (rows) =>
      new Promise((resolve, reject) => {
        const open = indexedDB.open('hilight-vocab');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const tx = open.result.transaction('words', 'readwrite');
          for (const row of rows) tx.objectStore('words').put(row);
          tx.oncomplete = () => resolve(open.result.close());
          tx.onerror = () => reject(tx.error);
        };
      }),
    [
      { language: 'en', word: 'is', level: Number(KNOWN), updatedAt: 1000 },
      { language: 'en', word: 'are', level: Number(LEARNING), updatedAt: 2000 },
    ],
  );
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.englishIsAndAre);
  await tableInUse(page);
  await page.settled({ atLeast: 500 });
  assert.deepEqual([await levelsOf(page, 'is'), await levelsOf(page, 'are')], [KNOWN, LEARNING], 'with the table in use');
  await openAgain(page);
  assert.deepEqual([await levelsOf(page, 'is'), await levelsOf(page, 'are')], [KNOWN, LEARNING], 'after a reload');
}

/** Without a table, as for a word the table lacks: the word is looked up as it is marked, not at a later visit. */
export async function aMarkedWordNoTableHasIsLookedUpAtOnce(ctx) {
  const page = await ctx.newPage({ ...LAPTOP, newReaderDefaults: true });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.englishIsAndAreLate);
  await clickUntil(page, 'is', KNOWN);
  await clickUntil(page, 'are', LEARNING);
  await page.waitFor((level) => window.__e2e.levelsOf('is')[0] === level, { message: '"is" shows the level just given to "are"' }, LEARNING);
  await page.reload();
  await page.waitForBook();
  await page.settled({ atLeast: 2500 });
  assert.deepEqual([await levelsOf(page, 'is'), await levelsOf(page, 'are')], [LEARNING, LEARNING], 'after a reload');
}
