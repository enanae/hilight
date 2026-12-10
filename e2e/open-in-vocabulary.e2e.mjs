/**
 * Open in Vocabulary from the phone's low word panel (Ane, 10 Dec: "glitchy"; recorded frame by frame): the word's
 * page comes up as the page, never the list first, and the word panel goes at once under it rather than sinking
 * away while Vocabulary rises. Back on that page goes back to the book.
 */
import assert from 'node:assert/strict';
import { openFullReader, PHONE, settle } from './lib/full-reader.mjs';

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
