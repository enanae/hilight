/**
 * Vocabulary opens where the reader's attention just was (story VT7, after W3): the list, in Recent, scrolled to the
 * row of the word looked at last, with no word open; at the top when none was. Phone and computer.
 */
import assert from 'node:assert/strict';

const PHONE = {};
const LAPTOP = { width: 1280, height: 800, mobile: false };

export const knownDefects = {};

const settle = (ms = 300) => new Promise((resolve) => setTimeout(resolve, ms));

async function openBook(ctx, size) {
  const page = await ctx.newPage(size);
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  await page.waitFor(() => !window.__e2e.busy(), { message: 'the book' });
  await settle();
  return page;
}

/** Whether a word's row is inside the list's view, whether a word is open, and the order picked. */
const listState = (page, key = '') =>
  page.evaluate((key) => {
    const scroller = document.querySelector('#vocab-panel .vocab-scroll');
    const row = scroller.querySelector(`.vb-row[data-key="${key}"]`);
    const view = scroller.getBoundingClientRect();
    const box = row?.getBoundingClientRect();
    return {
      wordOpen: document.querySelector('#vocab-panel.showing-entry') !== null,
      inView: box ? box.top >= view.top && box.top < view.bottom : false,
      scrollTop: Math.round(scroller.scrollTop),
      order: document.querySelector('#vocab-panel .vt-orders [aria-pressed="true"]')?.textContent.trim(),
    };
  }, key);

async function openVocabulary(page) {
  await page.openPlace('Vocabulary');
  await page.waitFor(() => document.querySelector('#vocab-panel.open'), { message: 'Vocabulary opens' });
  // The book's words counted, their row placed.
  await page.waitFor(() => document.querySelector('#vocab-panel .vb-row'), { message: 'the list' });
  await settle(800);
}

async function opensOnTheWordLookedAt(ctx, size, look) {
  const page = await openBook(ctx, size);
  // A word far enough into the alphabet that the list has to scroll to it.
  const { x, y } = await page.wordRect('ventana');
  await look(page, x, y);
  await openVocabulary(page);
  const state = await listState(page, 'ventana');
  assert.equal(state.order, 'Recent', 'the list is in Recent order');
  assert.equal(state.wordOpen, false, 'no word is open');
  assert.ok(state.inView, 'the row of the word looked at last is on screen');
}

export async function vocabularyOpensOnTheWordLookedAtOnAPhone(ctx) {
  await opensOnTheWordLookedAt(ctx, PHONE, async (page, x, y) => {
    await page.longPress(x, y);
    await page.waitFor(() => window.__e2e.popup(), { message: 'the word panel' });
    await page.tapOutsidePopup();
  });
}

export async function vocabularyOpensOnTheWordLookedAtOnAComputer(ctx) {
  await opensOnTheWordLookedAt(ctx, LAPTOP, async (page, x, y) => {
    await page.rightClick(x, y);
    await page.waitFor(() => window.__e2e.popup(), { message: 'the word card' });
    await page.key('Escape');
  });
}

export async function vocabularyOpensAtTheTopWhenNoWordWasLookedAt(ctx) {
  const page = await openBook(ctx, LAPTOP);
  await openVocabulary(page);
  const state = await listState(page);
  assert.equal(state.wordOpen, false, 'no word open');
  assert.equal(state.scrollTop, 0, 'the list at the top');
}
