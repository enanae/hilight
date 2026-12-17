/**
 * Vocabulary opens where the reader's attention just was (story VT7, after W3), when that is one of the reader's own
 * words: the list, in Recent, with that row in view and no word open. A word looked at but never marked is listed
 * behind the Unknown filter (R19 Q2), so the list then opens at its top, title in view, saying how many of the book's
 * words are not marked yet. Phone and computer.
 */
import assert from 'node:assert/strict';

const PHONE = {};
const LAPTOP = { width: 1280, height: 800, mobile: false };

export const knownDefects = {};

/** After a step: at least `ms` (the old fixed sleep), and on until nothing moves (Page.settled). */
const settle = (page, ms = 300) => page.settled({ atLeast: ms });

async function openBook(ctx, size) {
  const page = await ctx.newPage(size);
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  await page.waitFor(() => !window.__e2e.busy(), { message: 'the book' });
  await settle(page);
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
      listed: row !== null,
      unmarked: document.querySelector('#vocab-panel .vt-level-row [title="Unknown"]')?.getAttribute('aria-label') ?? null,
      titleInView: (() => {
        const title = document.querySelector('#vocab-panel-title')?.getBoundingClientRect();
        return title ? title.top >= 0 && title.bottom <= innerHeight : false;
      })(),
    };
  }, key);

async function openVocabulary(page) {
  await page.openPlace('Vocabulary');
  await page.waitFor(() => document.querySelector('#vocab-panel.open'), { message: 'Vocabulary opens' });
  // The book's words counted, their row placed (or, with none of them marked, the list's empty line).
  await page.waitFor(() => document.querySelector('#vocab-panel .vb-row, #vocab-panel .vt-none-marked'), { message: 'the list' });
  await settle(page, 800);
}

/** Give the word open in the word panel a level, as the reader would. */
async function markLearning(page) {
  await page.evaluate(() => window.__e2e.popup().querySelector('.level-band [aria-label="Learning"]').click());
  await settle(page);
}

async function opensOnTheWordLookedAt(ctx, size, open, leave) {
  const page = await openBook(ctx, size);
  const { x, y } = await page.wordRect('ventana');
  // Looked at only: never marked, so the list opens at its top.
  await open(page, x, y);
  await leave(page);
  await openVocabulary(page);
  let state = await listState(page, 'ventana');
  assert.equal(state.order, 'Recent', 'the list is in Recent order');
  assert.equal(state.wordOpen, false, 'no word is open');
  assert.equal(state.listed, false, 'a word never marked is not in the list with no level picked');
  // How many are not marked yet is in the underlined "Aa" cell of the level row, which lists them (GV1).
  assert.match(state.unmarked ?? '', /^Unknown, [1-9][\d,]* in this book$/, 'the Unknown cell counts the words not marked yet');
  assert.equal(state.scrollTop, 0, 'the list at its top');
  assert.ok(state.titleInView, 'the title in view');
  await page.close();
  // Marked: one of the reader's words, its row in view.
  const again = await openBook(ctx, size);
  await open(again, x, y);
  await markLearning(again);
  await leave(again);
  await openVocabulary(again);
  state = await listState(again, 'ventana');
  assert.equal(state.wordOpen, false, 'no word is open');
  assert.ok(state.inView, 'the row of the word looked at last is on screen');
  assert.ok(state.titleInView, 'the title in view');
}

export async function vocabularyOpensOnTheWordLookedAtOnAPhone(ctx) {
  await opensOnTheWordLookedAt(
    ctx,
    PHONE,
    async (page, x, y) => {
      await page.longPress(x, y);
      await page.waitFor(() => window.__e2e.popup(), { message: 'the word panel' });
    },
    async (page) => {
      // A tap in the gap beside a word takes that word, so the panel is left by its Close.
      await page.clickButton('Close', { within: '.hl-popup' });
      await page.waitFor(() => window.__e2e.popup() === null, { message: 'the word panel closed' });
    },
  );
}

export async function vocabularyOpensOnTheWordLookedAtOnAComputer(ctx) {
  await opensOnTheWordLookedAt(
    ctx,
    LAPTOP,
    async (page, x, y) => {
      await page.rightClick(x, y);
      await page.waitFor(() => window.__e2e.popup(), { message: 'the word card' });
    },
    (page) => page.key('Escape'),
  );
}

export async function vocabularyOpensAtTheTopWhenNoWordWasLookedAt(ctx) {
  const page = await openBook(ctx, LAPTOP);
  await openVocabulary(page);
  const state = await listState(page);
  assert.equal(state.wordOpen, false, 'no word open');
  assert.equal(state.scrollTop, 0, 'the list at the top');
}

/**
 * An empty list in Vocabulary is the shared empty page, as Practice, Sort words and the Reading log have it: a drawing,
 * one line and one button, nothing in grey (design check, 17 Dec, F-2). Phrases, before any phrase is saved.
 */
export async function anEmptyPhraseListIsTheSharedEmptyPage(ctx) {
  const page = await openBook(ctx, PHONE);
  await page.openPlace('Vocabulary');
  await page.waitFor(() => document.querySelector('#vocab-panel.open'), { message: 'Vocabulary' });
  await page.clickButton('Phrases', { within: '#vocab-panel' });
  await page.waitFor(() => document.querySelector('#vocab-panel .vb-empty .empty-page'), { message: 'the empty page in Phrases' });
  await settle(page);
  const empty = await page.evaluate(() => {
    const p = document.querySelector('#vocab-panel .empty-page');
    return {
      drawing: p.querySelector('svg.empty-page-drawing') !== null,
      line: p.querySelector('.empty-page-line')?.textContent ?? '',
      button: p.querySelector('.empty-page-button')?.textContent.trim() ?? null,
    };
  });
  if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/phrases-empty.png`);
  assert.ok(empty.drawing, 'a drawing says what will fill the page');
  assert.match(empty.line, /^No phrases yet\./);
  assert.equal(empty.button, 'Back to the book');
  await page.close();
}
