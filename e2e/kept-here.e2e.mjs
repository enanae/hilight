/**
 * Where the words are kept (motion round 12, 9 Dec; style guide 2.13): a row at the top of Vocabulary says the device
 * and the last backup, and a tap on it opens Backups and copies.
 */
import assert from 'node:assert/strict';
import { closeAll, openFullReader, openPlace, PHONE, settle } from './lib/full-reader.mjs';

export const knownDefects = {};

export async function phoneVocabularySaysWhereTheWordsAreKept(ctx) {
  const page = await openFullReader(ctx, PHONE);
  await openPlace(page, 'Vocabulary', '#vocab-panel.open');
  const row = await page.evaluate(() => document.querySelector('#vocab-panel .vt-kept-here')?.textContent ?? null);
  assert.match(row ?? '', /^Kept (only )?on this (phone|computer|iPhone|iPad|tablet)\. (No backup yet\.|Last backup .+ changed since\.)$/, `the row says where (${row})`);
  if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/kept-vocabulary.png`);
  await page.clickButton(row, { within: '#vocab-panel' });
  await page.waitFor(() => document.querySelector('.copies-place'), { message: 'Backups and copies open', timeout: 5000 });
  await settle(page, 400);
  await closeAll(page);
}
