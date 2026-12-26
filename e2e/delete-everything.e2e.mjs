/** Delete everything starts HiLight afresh. */
import assert from 'node:assert/strict';
import { openSettingsAt } from './lib/settings.mjs';

export const knownDefects = {};

const PHONE = {};

/** A screenshot for checking by eye, when E2E_SHOTS names a folder. */
const shot = (page, name) => (process.env.E2E_SHOTS ? page.screenshot(`${process.env.E2E_SHOTS}/${name}.png`) : null);

async function openTestBook(ctx, size = PHONE) {
  const page = await ctx.newPage(size);
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  return page;
}

/** R16 D3: Delete everything, after its question, leaves HiLight as new: no words, no books on the shelf. */
export async function phoneDeleteEverythingStartsAfresh(ctx) {
  const page = await openTestBook(ctx);
  await page.markWord('casa');
  await page.waitFor(() => window.__e2e.levelsOf('casa')[0] === '1', { message: 'casa at Learning' });
  await page.settled({ atLeast: 500 });
  await openSettingsAt(page, 'delete-everything');
  await page.waitFor(() => /You cannot undo this/.test(document.querySelector('.question-block')?.textContent ?? ''), { message: 'the question' });
  await shot(page, 'delete-everything-question');
  // A press that comes too soon after the question to be meant does nothing.
  await page.settled({ atLeast: 1000 });
  await page.clickButton('Delete everything', { within: '.modal', reveal: true });
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)') && !window.__e2e.busy?.(), { message: 'HiLight starts again', timeout: 15_000 });
  await page.settled({ atLeast: 800 });
  const left = await page.evaluate(async () => ({
    shelf: document.querySelectorAll('.start-book, .shelf-book').length,
    learning: (await new Promise((done) => {
      const open = indexedDB.open('hilight-vocab');
      open.onsuccess = () => {
        const db = open.result;
        const names = [...db.objectStoreNames];
        if (names.length === 0) return done(0);
        const count = db.transaction(names[0]).objectStore(names[0]).count();
        count.onsuccess = () => done(count.result);
        count.onerror = () => done(-1);
      };
      open.onerror = () => done(-1);
    })),
  }));
  assert.equal(left.learning, 0, 'no saved word');
  assert.equal(await page.evaluate(() => /La casa|El reloj/.test(document.querySelector('#upload-area').textContent)), false, 'the book is gone from the start page');
  // The same book opened again: casa is unknown again.
  await page.openBook(ctx.books.spanish);
  await page.waitFor(() => window.__e2e.levelsOf('casa').length > 0, { message: 'the book again' });
  assert.equal(await page.evaluate(() => window.__e2e.levelsOf('casa')[0]), '0', 'casa is unknown again');
  await page.close();
}
