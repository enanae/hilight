/**
 * Open in book from a word's page is a look, not a move (R21, graham-7 and graham-8): the well-used reader is in
 * chapter 9, opens a word's page in Vocabulary and goes to one of its sentences in an earlier chapter. The book shows
 * that sentence with its word marked, and offers Back to my place. The saved place stays in chapter 9: the book opens
 * there again after a reload, as the shelf and the start page name it.
 */
import assert from 'node:assert/strict';
import { LAPTOP, READER_CHAPTER, openFullReader, settle } from './lib/full-reader.mjs';

export const knownDefects = {};
export const timeouts = { openInBookKeepsTheSavedPlace: 180_000 };

/** The chapter the bottom bar names. */
const footChapter = (page) => page.evaluate(() => document.querySelector('#footline')?.textContent ?? '');

export async function openInBookKeepsTheSavedPlace(ctx) {
  const page = await openFullReader(ctx, LAPTOP);
  await page.openPlace('Vocabulary');
  await page.waitFor(() => document.querySelector('#vocab-panel.open .vb-row-btn') || null, { timeout: 15_000, message: 'the list' });
  await page.clickButton('Most frequent', { within: '#vocab-panel' });
  await settle(page, 600);
  // The book's commonest saved word: it has sentences in every chapter.
  const word = await page.evaluate(() => {
    const row = document.querySelector('#vocab-panel .vb-row');
    row.querySelector('.vb-row-btn').click();
    return row.dataset.key;
  });
  // The word page opens on Define since 10 Dec; the sentences are on Context.
  await page.clickButton('Context', { within: '#vocab-panel .vt-tabs' });
  await page.waitFor(() => document.querySelectorAll('#vocab-panel .vt-sentence-toggle').length > 20 || null, { timeout: 20_000, message: `every sentence with ${word}` });
  await settle(page, 600);
  // A sentence well into an earlier chapter: about a third of the way through the book's sentences with de.
  await page.evaluate(() => {
    for (const open of document.querySelectorAll('#vocab-panel .vt-sentence-row.open .vt-sentence-toggle')) open.click();
  });
  await settle(page, 300);
  await page.evaluate(() => {
    const rows = [...document.querySelectorAll('#vocab-panel .vt-sentence-row')];
    const row = rows[Math.floor(rows.length * 0.3)];
    row.scrollIntoView({ block: 'center' });
    row.querySelector('.vt-sentence-toggle').click();
  });
  await page.waitFor(() => document.querySelector('#vocab-panel .vt-sentence-row.open .vt-read-there') || null, { message: 'Open in book' });
  await settle(page, 300);
  await page.evaluate(() => document.querySelector('#vocab-panel .vt-sentence-row.open .vt-read-there').click());
  await page.waitFor(() => !window.__e2e.busy() && window.__e2e.root()?.querySelector('.hl-found') || null, { timeout: 15_000, message: 'the word marked in the book' });
  await settle(page, 1500);
  assert.ok(!(await footChapter(page)).includes(READER_CHAPTER), 'the book shows the sentence, in another chapter');

  // graham-8: the word stays marked, in view, until the reader moves on.
  await new Promise((resolve) => setTimeout(resolve, 3000));
  const found = await page.evaluate(() => {
    const span = window.__e2e.root()?.querySelector('.hl-found');
    return span ? { word: span.dataset.word, inView: window.__e2e.inView(span) } : null;
  });
  assert.ok(found, 'the word looked at is still marked a few seconds later');
  assert.equal(found.word, word);
  assert.ok(found.inView, 'and in view');

  // graham-7: the way back is offered once Vocabulary is closed (a message with a button waits while it is open), and
  // the saved place has not moved.
  await page.clickButton('Close', { within: '#footline' });
  await settle(page, 600);
  assert.ok(await page.evaluate(() => window.__e2e.button('Back to my place', document, true) !== null), 'Back to my place is offered after the look');
  // The place is saved a second after scrolling stops, and when the page is hidden.
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  await settle(page, 1500);
  await page.reload({ timeout: 30_000 });
  await page.waitForBook({ timeout: 30_000 });
  await page.waitFor((title) => document.querySelector('#footline')?.textContent.includes(title) || null, { timeout: 15_000, message: `the book opens again at ${READER_CHAPTER}` }, READER_CHAPTER);
  await page.close();
}
