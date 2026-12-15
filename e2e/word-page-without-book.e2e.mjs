/**
 * A word's page in Vocabulary opened from the start page, with no book open (R21, hana-11 and priya-17): it said "Open
 * a book to see this word in its sentences" while the book was on the device. It shows the sentences of the book of
 * that language opened last, and Open in book opens that book at the sentence.
 */
import assert from 'node:assert/strict';
import { PHONE, openFullReader, settle } from './lib/full-reader.mjs';

export const knownDefects = {};
export const timeouts = { aWordPageFindsItsSentencesWithNoBookOpen: 180_000 };

export async function aWordPageFindsItsSentencesWithNoBookOpen(ctx) {
  const page = await openFullReader(ctx, { ...PHONE, mobile: true });
  await page.moreBooks();
  await page.waitFor(() => window.__e2e.button('Continue reading') || null, { message: 'the start page' });
  await settle(page, 600);
  await page.clickButton('Vocabulary', { reveal: true });
  await page.waitFor(() => document.querySelector('#vocab-panel.open .vb-row-btn') || null, { timeout: 15_000, message: 'the list' });
  await settle(page, 600);
  const word = await page.evaluate(() => {
    const row = document.querySelector('#vocab-panel .vb-row');
    row.querySelector('.vb-row-btn').click();
    return row.dataset.key;
  });
  // The word page opens on Define since 10 Dec (thread "Show all definitions on the word page"); the sentences are on Context.
  await page.clickButton('Context', { within: '#vocab-panel .vt-tabs' });
  await page.waitFor(() => document.querySelector('#vocab-panel .vt-sentence-toggle, #vocab-panel .vt-word-empty') || null, { message: `the page of ${word}` });
  await page.waitFor(() => !/Finding the sentences/.test(document.querySelector('#vocab-panel .vt-word-empty')?.textContent ?? '') || null, { timeout: 20_000, message: 'the book read' });
  const empty = await page.evaluate(() => document.querySelector('#vocab-panel .vt-word-empty')?.textContent ?? null);
  assert.equal(empty, null, `the page shows the word's sentences (${empty})`);

  // Open in book opens the book at that sentence.
  await page.evaluate(() => {
    if (!document.querySelector('#vocab-panel .vt-sentence-row.open')) document.querySelector('#vocab-panel .vt-sentence-toggle').click();
  });
  await page.waitFor(() => document.querySelector('#vocab-panel .vt-sentence-row.open .vt-read-there') || null, { message: 'Open in book' });
  await page.evaluate(() => document.querySelector('#vocab-panel .vt-sentence-row.open .vt-read-there').click());
  await page.waitFor((w) => (!window.__e2e.busy() && [...(window.__e2e.root()?.querySelectorAll('.hl-found') ?? [])].some((s) => s.dataset.word === w)) || null, { timeout: 20_000, message: 'the book open at the word' }, word);
  await page.close();
}
