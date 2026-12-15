/**
 * Where the words are kept (motion round 12, 9 Dec; style guide 2.13) is said once on the message line and at a chapter
 * end. Vocabulary no longer opens with a box about it on every visit (Ane, 10 Dec: "remove the no backup yet from vocab").
 */
import assert from 'node:assert/strict';
import { closeAll, openFullReader, openPlace, PHONE } from './lib/full-reader.mjs';

export const knownDefects = {};

export async function phoneVocabularyOpensWithNoBoxAboutBackups(ctx) {
  const page = await openFullReader(ctx, PHONE);
  await openPlace(page, 'Vocabulary', '#vocab-panel.open');
  const said = await page.evaluate(() => document.querySelector('#vocab-panel')?.textContent ?? '');
  assert.doesNotMatch(said, /[Nn]o backup yet|Kept (only )?on this/, 'Vocabulary says nothing about where the words are kept');
  await closeAll(page);
}
