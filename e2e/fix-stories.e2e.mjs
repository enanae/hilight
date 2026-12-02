/**
 * Fix stories from the first simulated round of user testing, at phone size with touch:
 *
 * - S4: at the end of a chapter, "Mark unknown words in this chapter as known"
 *   asks once with the number of words, marks them, and offers Undo.
 * - S5: on a phone on its side, a word's card shows its levels and close
 *   button without scrolling, and Contents and Vocabulary show five rows.
 * - S12: after a mark, the word shows its new level for a moment before the
 *   popup moves on, and a second tap in that moment marks nothing.
 * - S13: on a laptop, Enter in the Practice dialog presses Start.
 */
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';

export const knownDefects = {};

async function openBook(ctx, options = {}) {
  const page = await ctx.newPage(options);
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  await page.waitFor(() => !window.__e2e.busy() && window.__e2e.words().length > 0, { message: 'the book' });
  return page;
}

/** Tap a button inside the reader's shadow root, scrolled into view first. */
async function tapInBook(page, selector) {
  const rect = await page.waitFor(
    (sel) => {
      const b = window.__e2e.root().querySelector(sel);
      if (!b || b.closest('[hidden]')) return null;
      b.scrollIntoView({ block: 'center' });
      return window.__e2e.rect(b);
    },
    { message: `the button ${selector}` },
    selector,
  );
  await sleep(300);
  const again = await page.evaluate((sel) => window.__e2e.rect(window.__e2e.root().querySelector(sel)), selector);
  await page.click(again?.x ?? rect.x, again?.y ?? rect.y);
}

export async function markRestAtChapterEnd(ctx) {
  const page = await openBook(ctx);
  const before = await page.evaluate(() => window.__e2e.counts());
  assert.ok(before.unknown > 0, 'the chapter starts with unknown words');
  await tapInBook(page, '.hl-mark-rest-btn');
  const question = await page.waitFor(() => window.__e2e.root().querySelector('.hl-mark-rest-question')?.textContent, { message: 'the question' });
  assert.match(question, /^Mark \d+ unknown words? as known\?$/);
  // Nothing changes before the answer.
  assert.equal((await page.evaluate(() => window.__e2e.counts())).unknown, before.unknown);
  if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/s4-question.png`);
  await tapInBook(page, '.hl-mark-rest-yes');
  await page.waitFor(() => window.__e2e.counts().unknown === 0, { message: 'every unknown word known' });
  const toast = await page.waitFor(() => [...document.querySelectorAll('.undo-toast')].map((t) => t.textContent).find((t) => /as known/.test(t)), { message: 'the undo toast' });
  assert.match(toast, /Undo/);
  if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/s4-done.png`);
  // Undo puts them back.
  await page.clickButton('Undo');
  await page.waitFor((n) => window.__e2e.counts().unknown === n, { message: 'the words back at unknown' }, before.unknown);
}

const LANDSCAPES = [
  { name: 'iPhone SE', width: 667, height: 375 },
  { name: 'iPhone Pro Max', width: 932, height: 430 },
];

/** Whether the element is wholly inside the window and not cut off by a scrolling ancestor. */
function wholeShown(selector) {
  const el = document.querySelector(selector);
  if (!el) return false;
  const r = el.getBoundingClientRect();
  if (r.width === 0 || r.top < 0 || r.bottom > innerHeight || r.left < 0 || r.right > innerWidth) return false;
  for (let p = el.parentElement; p; p = p.parentElement) {
    if (getComputedStyle(p).overflowY === 'visible') continue;
    const b = p.getBoundingClientRect();
    if (r.top < b.top - 1 || r.bottom > b.bottom + 1) return false;
  }
  return true;
}

export async function landscapeShowsLevelsAndRows(ctx) {
  for (const size of LANDSCAPES) {
    const page = await openBook(ctx, { width: size.width, height: size.height, mobile: true });
    // A word in the middle of the screen: the room above and below it is short.
    const rect = await page.evaluate(() => {
      const mid = innerHeight / 2;
      const word = window.__e2e.words().find((w) => {
        const r = w.getBoundingClientRect();
        return r.top > mid - 30 && r.bottom < mid + 30 && r.left > innerWidth * 0.3 && r.right < innerWidth * 0.7;
      });
      return word ? window.__e2e.rect(word) : null;
    });
    assert.ok(rect, `${size.name}: a word in the middle of the screen`);
    await page.longPress(rect.x, rect.y);
    await page.waitFor(() => document.querySelector('.hl-popup .hl-popup-controls .segmented, .hl-popup .hl-popup-controls button'), { message: 'the card with its levels' });
    await sleep(500);
    if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/s5-card-${size.width}.png`);
    const shown = await page.evaluate((fn) => {
      const whole = new Function(`return (${fn})`)();
      return { levels: whole('.hl-popup .hl-popup-controls'), close: whole('.hl-popup .hl-popup-close'), word: whole('.hl-popup .hl-popup-head') };
    }, wholeShown.toString());
    assert.deepEqual(shown, { levels: true, close: true, word: true }, `${size.name}: the word, its levels and the close button show without scrolling`);
    await page.clickButton('Close definition');

    await page.clickButton('Contents', { within: '.reader-toolbar' });
    await page.waitFor(() => document.querySelector('#toc-panel.open'), { message: 'contents' });
    await sleep(500);
    const tocRows = await page.evaluate(() => {
      const list = document.querySelector('#toc-panel .toc-list').getBoundingClientRect();
      const row = document.querySelector('#toc-panel .toc-link').getBoundingClientRect();
      return Math.floor(Math.min(list.bottom, innerHeight) - list.top) / row.height;
    });
    assert.ok(tocRows >= 5, `${size.name}: Contents has room for ${tocRows.toFixed(1)} rows`);
    await page.clickButton('Close contents');

    await page.clickButton('Vocab', { within: '.reader-toolbar' });
    await page.waitFor(() => document.querySelectorAll('.vocab-panel.open .vb-item').length >= 5, { message: 'the word list' });
    await sleep(500);
    const vocabRows = await page.evaluate(() => {
      const items = [...document.querySelectorAll('.vocab-panel.open .vb-item')];
      const list = document.querySelector('.vocab-panel.open .vocab-list').getBoundingClientRect();
      const bottom = Math.min(list.bottom, document.querySelector('.vocab-actions').getBoundingClientRect().top);
      return items.filter((i) => {
        const r = i.getBoundingClientRect();
        return r.top >= list.top - 1 && r.bottom <= bottom + 1;
      }).length;
    });
    assert.ok(vocabRows >= 5, `${size.name}: the word list shows ${vocabRows} whole rows`);
    await page.close?.();
  }
}

export async function enterStartsPractice(ctx) {
  const page = await openBook(ctx, { width: 1280, height: 800, mobile: false });
  // A click on a word changes its level on a laptop: one word to Learning.
  const rect = await page.wordRect('casa', 0, { scroll: true });
  await page.click(rect.x, rect.y);
  await page.waitFor(() => window.__e2e.levelsOf('casa')[0] === '1', { message: 'casa at Learning' });
  await page.clickButton('Vocab', { within: '.reader-toolbar' });
  await page.waitFor(() => document.querySelector('#vocab-panel.open'), { message: 'the vocabulary panel' });
  await page.clickButton('Practice', { within: '#vocab-panel' });
  await page.waitFor(() => document.querySelector('.modal.practice-content[open] .practice-start'), { message: 'the practice dialog' });
  await sleep(200);
  await page.key('Enter');
  await page.waitFor(() => document.querySelector('.practice-reveal'), { message: 'the first card after Enter' });
  assert.ok(await page.evaluate(() => document.querySelector('.modal.practice-content[open]') !== null), 'the dialog is still open');
}

export async function aMarkShowsBeforeThePopupMovesOn(ctx) {
  const page = await ctx.newPage({ newReaderDefaults: true });
  await page.goto(ctx.appUrl);
  await page.evaluate(() => localStorage.setItem('hilight-fetch-ahead', 'off'));
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  await page.waitFor(() => !window.__e2e.busy() && window.__e2e.words().length > 0, { message: 'the book' });
  const rect = await page.wordRect('vivía', 0, { scroll: true });
  await page.click(rect.x, rect.y);
  await page.waitFor(() => window.__e2e.labelOf(window.__e2e.popup()) === 'Definition of vivía', { message: 'the popup on vivía' });
  // Two quick taps on Learning: the first marks vivía, the second lands while vivía shows its new level and does nothing.
  const learning = await page.evaluate(() => window.__e2e.rect(window.__e2e.button('Learning', '.hl-popup')));
  await page.click(learning.x, learning.y);
  await sleep(60);
  const shown = await page.evaluate(() => ({ label: window.__e2e.labelOf(window.__e2e.popup()), level: window.__e2e.levelsOf('vivía')[0] }));
  assert.deepEqual(shown, { label: 'Definition of vivía', level: '1' }, 'the popup stays on the marked word, which shows its new level');
  await page.click(learning.x, learning.y);
  await page.waitFor(() => window.__e2e.labelOf(window.__e2e.popup()) !== 'Definition of vivía', { message: 'moved on' });
  const next = await page.evaluate(() => window.__e2e.labelOf(window.__e2e.popup()).replace('Definition of ', ''));
  await sleep(500);
  assert.equal((await page.evaluate((w) => window.__e2e.levelsOf(w)[0], next)), '0', `the next word, ${next}, was not marked by the second tap`);
}
