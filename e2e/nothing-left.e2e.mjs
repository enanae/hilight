/**
 * Places with nothing left to do (edge paths, rare paths 6): a book of one word, the word marked Known. Sort says the
 * book has nothing left to sort, not that words read past come there; Practice says there is nothing to practise and
 * offers no greyed Start; History offers no Sort beside a sitting whose words all have a level.
 */
import assert from 'node:assert/strict';
import { writeEdgeBooks } from './edge-books.mjs';
import { openApp, PHONE } from './edge-lib.mjs';
import { closeAll, settle } from './lib/full-reader.mjs';

const placeText = (page, selector) => page.evaluate((s) => document.querySelector(s)?.innerText.replace(/\s+/g, ' ').trim() ?? '', selector);

export async function aBookWithEveryWordKnown(ctx) {
  const files = writeEdgeBooks(ctx.tempDir());
  const page = await openApp(ctx, PHONE, { book: files['one-word.epub'] });
  // Hola marked Known from its panel.
  const word = await page.wordRect('Hola');
  await page.click(word.x, word.y);
  await page.waitFor(() => window.__e2e.popup() !== null, { message: 'the word panel' });
  await page.clickButton('Known', { within: '.hl-popup' });
  await page.waitFor(() => window.__e2e.levelsOf('hola')[0] === '2', { message: 'Hola marked Known' });
  await page.key('Escape');
  await settle(page, 2500);

  await page.openPlace('Sort words');
  await page.waitFor(() => document.querySelector('.sort-column[open] .empty-page'), { message: 'Sort with nothing in it' });
  assert.match(await placeText(page, '.sort-column[open]'), /Every word in this book has a level, so there is nothing to sort\./);
  await closeAll(page);

  await page.openPlace('Practice');
  await page.waitFor(() => document.querySelector('.practice-content[open]'), { message: 'Practice' });
  await settle(page, 400);
  assert.equal(await page.evaluate(() => document.querySelector('.practice-content[open] .practice-start')), null, 'no greyed Start');
  await closeAll(page);

  await page.openPlace('Reading log');
  await page.waitFor(() => document.querySelector('.diary-content[open] .diary-entry'), { message: 'History with the sitting' });
  assert.equal(await page.evaluate(() => document.querySelector('.diary-content[open] .diary-sort')), null, 'no Sort for a sitting with nothing to sort');
}
