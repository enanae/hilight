/**
 * Four fixes from the launch plan (docs/launch-plan.md), at phone size with touch:
 *
 * - E11: keys typed while a note is being written never reach the reader,
 *   even when the note field has lost focus (as on iOS with a hardware keyboard);
 * - F9: the sheet's buttons and the toolbar take a quick second tap as a press,
 *   never as the browser's double-tap zoom;
 * - E10: Previous goes back to the word just left, though Next passed over known words;
 * - D3: "Toolbar at the bottom" and "Go to the next word after marking" are on
 *   for a new reader, and a reader's stored choice is kept.
 */
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';

export const knownDefects = {};

async function openBook(ctx, { newReaderDefaults = false, stored = {} } = {}) {
  const page = await ctx.newPage({ newReaderDefaults });
  await page.goto(ctx.appUrl);
  if (Object.keys(stored).length > 0) {
    await page.evaluate((s) => {
      for (const [key, value] of Object.entries(s)) localStorage.setItem(key, value);
    }, stored);
    await page.reload();
  }
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  return page;
}

/** Long press a word and wait until its entry shows. */
async function define(page, text, nth = 0) {
  const rect = await page.wordRect(text, nth, { scroll: true });
  assert.ok(rect, `"${text}" is in the book`);
  await page.longPress(rect.x, rect.y);
  await waitForWord(page, text);
}

async function waitForWord(page, text) {
  await page.waitFor(
    (t) => {
      const popup = window.__e2e.popup();
      return window.__e2e.labelOf(popup) === `Definition of ${t}` && popup.querySelector('.hl-popup-loading') === null;
    },
    { message: `the definition of ${text}`, timeout: 8000 },
    text,
  );
  await sleep(200);
}

const shownWord = (page) => page.evaluate(() => window.__e2e.labelOf(window.__e2e.popup())?.replace('Definition of ', '') ?? null);

/** The words of the page in order, from the first on screen: [text, level]. */
const visibleWords = (page) =>
  page.evaluate(() => {
    const h = window.__e2e;
    const words = h.words();
    const first = words.findIndex((s) => h.inView(s));
    return words.slice(first, first + 40).map((s) => s.textContent);
  });

export async function keysTypedWhileTheNoteFieldLostFocusNeverMarkWords(ctx) {
  const page = await openBook(ctx, { stored: { 'hilight-fetch-ahead': 'off' } });
  const [word] = await visibleWords(page);
  await define(page, word);
  const before = await page.evaluate(() => window.__e2e.counts());
  const add = await page.evaluate(() => {
    const el = window.__e2e.popup()?.querySelector('.hl-note-add');
    el?.scrollIntoView({ block: 'nearest' });
    return el ? window.__e2e.rect(el) : null;
  });
  assert.ok(add, '"Add a note" is in the popup');
  await sleep(100);
  await page.click(add.x, add.y);
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.hl-note-input'), { message: 'the note view' });
  // As on iOS, where the field may not get focus: the keys arrive at the page.
  await page.evaluate(() => document.activeElement?.blur());
  for (const key of ['2', 'n', 's', 'k', ' ', 'ArrowRight']) await page.key(key);
  await sleep(200);
  assert.deepEqual(await page.evaluate(() => window.__e2e.counts()), before, 'no word changed level');
  assert.equal(await shownWord(page), word, 'the popup stayed on its word');
  assert.ok(await page.evaluate(() => document.activeElement?.classList.contains('hl-note-input')), 'a typed key moved focus into the note field');
  await page.key('h');
  assert.ok((await page.evaluate(() => window.__e2e.popup().querySelector('.hl-note-input').value)).endsWith('h'), 'what follows is written in the field');
}

export async function aQuickSecondTapOnTheSheetIsNotADoubleTapZoom(ctx) {
  const page = await openBook(ctx);
  const [word] = await visibleWords(page);
  await define(page, word);
  const actions = await page.evaluate(() => {
    const popup = window.__e2e.popup();
    const of = (el) => (el ? getComputedStyle(el).touchAction : null);
    const [previous, next] = popup.querySelectorAll('.hl-popup-moves button');
    return {
      previous: of(previous),
      next: of(next),
      level: of(popup.querySelector('.hl-popup-status button')),
      popup: of(popup),
      toolbar: of(document.querySelector('.reader-toolbar')),
      toolbarButton: of(document.querySelector('.reader-toolbar button')),
    };
  });
  for (const [part, action] of Object.entries(actions)) assert.equal(action, 'manipulation', `${part}: no double-tap zoom`);
}

export async function previousGoesBackToAWordJustMarkedKnown(ctx) {
  const page = await openBook(ctx, { newReaderDefaults: true, stored: { 'hilight-fetch-ahead': 'off' } });
  const [word] = await visibleWords(page);
  await define(page, word);
  // Known by mistake: with the new reader's default the mode moves on.
  await page.key('3');
  await page.waitFor((w) => {
    const label = window.__e2e.labelOf(window.__e2e.popup());
    return label && label !== `Definition of ${w}`;
  }, { message: 'moved on after marking' }, word);
  const after = await shownWord(page);
  assert.notEqual(after, word, 'marking moved on');
  await page.key('p');
  await waitForWord(page, word);
  assert.equal(await shownWord(page), word, 'Previous went back to the word just marked Known');
}

export async function aNewReaderHasTheToolbarAtTheBottomAndMovesOnAfterMarking(ctx) {
  const fresh = await openBook(ctx, { newReaderDefaults: true });
  assert.ok(await fresh.evaluate(() => document.querySelector('.app.toolbar-bottom') !== null), 'the toolbar is at the bottom for a new reader');
  assert.deepEqual(
    await fresh.evaluate(() => [localStorage.getItem('hilight-toolbar-bottom'), localStorage.getItem('hilight-word-mode-move-on')]),
    ['on', 'on'],
    'both settings are on for a new reader',
  );
  const chosen = await openBook(ctx, { newReaderDefaults: true, stored: { 'hilight-toolbar-bottom': 'off', 'hilight-word-mode-move-on': 'off' } });
  assert.ok(await chosen.evaluate(() => document.querySelector('.app.toolbar-bottom') === null), 'a reader who chose the top keeps it');
  assert.equal(await chosen.evaluate(() => localStorage.getItem('hilight-word-mode-move-on')), 'off', 'and keeps staying on the word after marking');
}
