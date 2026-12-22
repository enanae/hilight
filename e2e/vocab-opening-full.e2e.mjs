/**
 * Vocabulary opens at its top on the well-used reader's long list (R21: graham-19, stefan-12, rosa-15), with the
 * settings a reader has today (the card moves on after a mark). See vocab-opening.e2e.mjs for the word looked at last.
 */
import assert from 'node:assert/strict';
import { closeAll, LAPTOP as FULL_LAPTOP, openFullReader, openPlace, settle } from './lib/full-reader.mjs';

export const knownDefects = {};

/** Give the word open in the word panel a level, as the reader would. */
async function markLearning(page) {
  await page.evaluate(() => window.__e2e.popup().querySelector('.level-band [aria-label="Learning"]').click());
  await settle(page);
}

/** The list's scroll and whether its title is in view, on the well-used reader's long list. */
const atTop = (page) =>
  page.evaluate(() => {
    const scroller = document.querySelector('#vocab-panel .vocab-scroll');
    const title = document.querySelector('#vocab-panel-title')?.getBoundingClientRect();
    const view = scroller.getBoundingClientRect();
    return { scrollTop: Math.round(scroller.scrollTop), titleInView: title ? title.top >= view.top - 80 && title.bottom <= innerHeight && title.height > 0 : false };
  });

/**
 * R21 (graham-19, stefan-12, rosa-15): Words and Phrases share the panel's scroller, so Phrases opened as far down as
 * Words had been. Each switch starts at the top. Reopening Vocabulary on the same book goes back where the reader left
 * the list (motion round 11, 1C, 9 Dec: 37 of 66 simulated readers ranked it first, the top 2 of 66).
 */
export async function phrasesStartAtTheTopAndVocabularyReopensWhereItWasLeft(ctx) {
  const page = await openFullReader(ctx, FULL_LAPTOP);
  await openPlace(page, 'Vocabulary', '#vocab-panel.open');
  await page.evaluate(() => (document.querySelector('#vocab-panel .vocab-scroll').scrollTop = 5000));
  await settle(page);
  await page.clickButton('Phrases', { within: '#vocab-panel' });
  await settle(page, 600);
  assert.equal((await atTop(page)).scrollTop, 0, 'Phrases starts at the top of its list');
  await page.evaluate(() => (document.querySelector('#vocab-panel .vocab-scroll').scrollTop = 3000));
  await page.clickButton('Words', { within: '#vocab-panel' });
  await settle(page, 600);
  // Scrolled down the way a reader does, so the list draws more rows on the way (it draws 60 at first).
  for (let top = 500; top <= 5000; top += 500) {
    await page.evaluate((y) => (document.querySelector('#vocab-panel .vocab-scroll').scrollTop = y), top);
    await settle(page, 150);
  }
  await settle(page);
  assert.ok(Math.abs((await atTop(page)).scrollTop - 5000) <= 2, 'scrolled down to 5000 before closing');
  await closeAll(page);
  await openPlace(page, 'Vocabulary', '#vocab-panel.open');
  await settle(page, 800);
  const state = await atTop(page);
  assert.ok(Math.abs(state.scrollTop - 5000) <= 2, `reopened where it was left (${state.scrollTop})`);
  await page.close();
}

/**
 * R21: with "move on after marking" (on for a new reader), the word the card moved on to became the word looked at
 * last, often an old saved word far down the list, and Vocabulary opened there. The word marked stays the one looked
 * at: marked today, it is at the top, so the list opens at its top.
 */
export async function vocabularyOpensAtTheTopAfterMarkingAWordThatMovesOn(ctx) {
  const page = await openFullReader(ctx, FULL_LAPTOP);
  assert.notEqual(await page.evaluate(() => localStorage.getItem('hilight-word-mode-move-on')), 'off', 'the card moves on after a mark');
  const word = await page.evaluate(() => {
    const span = window.__e2e.words().find((s) => {
      const r = s.getBoundingClientRect();
      return s.dataset.level === '0' && r.top > 100 && r.bottom < innerHeight - 200;
    });
    const r = span.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, word: span.dataset.word };
  });
  await page.rightClick(word.x, word.y);
  await page.waitFor(() => window.__e2e.popup(), { message: 'the word card' });
  await markLearning(page);
  await page.key('Escape');
  await settle(page);
  await openPlace(page, 'Vocabulary', '#vocab-panel.open');
  await settle(page, 1000);
  const state = await atTop(page);
  assert.equal(state.scrollTop, 0, 'the list at its top');
  assert.ok(state.titleInView, 'the title in view');
  assert.ok(await page.evaluate((w) => document.querySelector(`#vocab-panel .vb-row[data-key="${w}"]`) !== null, word.word), 'the word marked is listed');
  await page.close();
}

