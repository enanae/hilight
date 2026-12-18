/**
 * Open in Vocabulary from the phone's low word panel (Ane, 10 Dec: "glitchy"; recorded frame by frame): the word's
 * page comes up as the page, never the list first, and the word panel goes at once under it rather than sinking
 * away while Vocabulary rises. Back on that page goes back to the book.
 */
import assert from 'node:assert/strict';
import { LAPTOP, openFullReader, PHONE, settle } from './lib/full-reader.mjs';

export const knownDefects = {};

export async function phoneOpenInVocabularyShowsTheWordsPageFromTheFirstFrame(ctx) {
  const page = await openFullReader(ctx, PHONE);
  await page.setReducedMotion(false);
  await page.evaluate(() => window.__e2e.words()[60].scrollIntoView({ block: 'center' }));
  await settle(page, 300);
  const at = await page.evaluate(() => window.__e2e.rect(window.__e2e.words()[60]));
  await page.click(at.x, at.y);
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.word-panel-low'), { message: 'the low word panel' });
  await settle(page, 600);
  await page.evaluate(() => {
    window.__frames = [];
    const look = () => {
      const vocab = document.querySelector('#vocab-panel.open');
      window.__frames.push({
        vocab: vocab !== null,
        page: vocab?.querySelector('.vt-word-head') != null,
        sinking: document.querySelector('.hl-popup.leaving') !== null,
      });
      if (window.__frames.length < 60) requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
  await page.clickButton('Open in Vocabulary', { within: '.hl-popup' });
  await settle(page, 1200);
  const frames = await page.evaluate(() => window.__frames);
  const shown = frames.filter((f) => f.vocab);
  assert.ok(shown.length > 0, 'Vocabulary opened');
  assert.equal(shown.filter((f) => !f.page).length, 0, `every frame of Vocabulary shows the word page, not the list first: ${shown.map((f) => (f.page ? 'page' : 'list')).join(' ')}`);
  assert.equal(frames.filter((f) => f.sinking).length, 0, 'the word panel does not sink away under Vocabulary');
  const back = await page.evaluate(() => [...document.querySelectorAll('#vocab-panel button')].map((b) => b.textContent.trim()).find((t) => /^Back to/.test(t)) ?? null);
  assert.equal(back, 'Back to the book');
}

/**
 * On a laptop the word's page stands beside the list (VT10), so the list must still hold the book's words. It said "No
 * words match the current filters" beside the page for a reader with 96 words marked (Ane, 18 Dec, Chinese starter):
 * the list was left unworked while the page was open, as on a phone, where the page covers it.
 */
export async function laptopOpenInVocabularyKeepsTheListBesideThePage(ctx) {
  const page = await openFullReader(ctx, LAPTOP);
  const word = await page.evaluate(() => {
    const marked = window.__e2e.words().find((w) => window.__e2e.inView(w) && Number(w.dataset.level) > 0 && Number(w.dataset.level) < 5);
    return marked?.textContent ?? null;
  });
  assert.ok(word, 'a marked word on screen');
  const at = await page.wordRect(word, 0, { scroll: true });
  // A right-click opens a word's card with a mouse (a click changes its level).
  await page.rightClick(at.x, at.y);
  await page.waitFor(() => window.__e2e.popup() !== null, { message: `the word card of ${word}` });
  await settle(page, 400);
  await page.clickButton('Open in Vocabulary', { within: '.hl-popup' });
  await page.waitFor(() => document.querySelector('#vocab-panel.open .vt-word-head'), { message: 'the word page' });
  await settle(page, 600);
  const list = await page.evaluate(() => ({
    rows: document.querySelectorAll('#vocab-panel .vb-row').length,
    text: document.querySelector('#vocab-panel')?.textContent ?? '',
  }));
  assert.ok(!list.text.includes('No words match'), 'the list beside the page does not say no words match');
  assert.ok(list.rows > 0, `the list beside the page has the book's marked words (${list.rows} rows)`);
}
