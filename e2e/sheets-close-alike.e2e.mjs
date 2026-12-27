/**
 * Every sheet closes in the same ways (src/app/components/use-sheet.ts): the phone's Back, Escape and a swipe down from
 * its handle each close the sheet, and nothing under it. Before 25 Dec 2026 each sheet had its own part of this: Back
 * with a definition open in Practice ended the practice, Back from the list of changed words, What's new or the recent
 * books left HiLight, and Escape in Vocabulary's review of selected words closed Vocabulary.
 */
import assert from 'node:assert/strict';
import { openFullReader, openPlace, PHONE, settle } from './lib/full-reader.mjs';
import { chooseDueOrNew } from './lib/practice-start.mjs';

const NO_BROWSER_TRANSLATOR = `Object.defineProperty(globalThis, 'Translator', { value: undefined, configurable: true });`;

const shows = (page, selector) => page.evaluate((s) => document.querySelector(s) !== null, selector);

const CLOSERS = {
  async 'the phone’s Back'(page) {
    // With no history entry of the sheet's own, Back would leave HiLight, and this page with it.
    assert.ok(await page.evaluate(() => history.state?.['hilight-open'] === true), 'the sheet has a step of its own for Back');
    await page.evaluate(() => history.back());
  },
  Escape: (page) => page.key('Escape'),
  async 'a swipe down'(page, sheet) {
    const handle = await page.evaluate((s) => {
      const box = document.querySelector(`${s} > .frame-handle`).getBoundingClientRect();
      return { x: box.x + box.width / 2, y: box.y + box.height / 2, height: box.height };
    }, sheet);
    assert.ok(handle.height > 10, `${sheet}: the handle shows (${handle.height} px)`);
    await page.dragFinger([0, 20, 40, 60, 80, 100, 120, 140, 160].map((down) => ({ x: handle.x, y: handle.y + down })));
  },
};

/** `open` brings `sheet` up; each way out closes it and leaves `under` as it was. */
async function closesEachWay(page, { open, sheet, under, ways = Object.keys(CLOSERS) }) {
  for (const way of ways) {
    await open(page);
    await page.waitFor((s) => document.querySelector(s), { message: `${sheet} open, before ${way}` }, sheet);
    await settle(page);
    await CLOSERS[way](page, sheet);
    await page.waitFor((s) => document.querySelector(s) === null, { message: `${sheet} closed by ${way}` }, sheet);
    await settle(page);
    assert.ok(await shows(page, under), `${way} closed ${sheet} and left ${under} open`);
  }
}

const BOOK = '.reader-area.open';
const NO_HANDLE = ['the phone’s Back', 'Escape'];

export async function textSheetAndRecentBooks(ctx) {
  const page = await openFullReader(ctx, PHONE);
  await closesEachWay(page, { open: () => openPlace(page, 'Text', '#text-sheet.open'), sheet: '#text-sheet', under: BOOK });
  await closesEachWay(page, { open: () => page.evaluate(() => document.querySelector('#btn-shelf').click()), sheet: '.running-head.shelf-open', under: BOOK, ways: NO_HANDLE });
}

export async function reviewOfSelectedWords(ctx) {
  const page = await openFullReader(ctx, PHONE);
  await openPlace(page, 'Vocabulary', '#vocab-panel.open');
  await closesEachWay(page, { open: () => page.clickButton('More', { within: '#vocab-panel' }), sheet: '#vocab-panel .ink-menu', under: '#vocab-panel.open', ways: NO_HANDLE });
  await page.clickButton('More', { within: '#vocab-panel' });
  await page.clickButton('Select');
  await settle(page);
  await page.evaluate(() => document.querySelector('#vocab-panel .vb-row .vb-row-btn').click());
  await closesEachWay(page, { open: () => page.clickButton('Give them a level', { within: '#vocab-panel', partial: true }), sheet: '.vt-review', under: '#vocab-panel.open .vt-choose-bar' });
}

async function seed(page) {
  await page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const open = indexedDB.open('hilight-phrases', 1);
        open.onupgradeneeded = () => {
          const store = open.result.createObjectStore('phrases', { keyPath: ['language', 'id'] });
          store.createIndex('by_language', 'language');
        };
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const tx = open.result.transaction('phrases', 'readwrite');
          const row = (text, translation, sentence, level, saved) => ({ language: 'es', id: text, text, words: text.split(' '), translation, sentence, book: null, level, saved });
          const s = tx.objectStore('phrases');
          s.put(row('la sal del mar', null, 'Y la sal del mar en la piel.', 0, '2026-11-30T09:00:00.000Z'));
          s.put(row('da en el clavo', 'hits the nail on the head', 'Mi abuela siempre da en el clavo.', 2, '2026-11-30T10:00:00.000Z'));
          s.put(row('a menudo', null, 'Miraba a menudo por la ventana.', 1, '2026-11-30T11:00:00.000Z'));
          s.put(row('a pesar de', 'despite, in spite of', 'Salió a pesar de la lluvia.', 1, '2026-11-30T12:00:00.000Z'));
          tx.oncomplete = () => {
            open.result.close();
            resolve(true);
          };
        };
      }),
  );
}
async function cardWithAPhrase(ctx) {
  const page = await ctx.newPage(PHONE);
  await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: NO_BROWSER_TRANSLATOR });
  await page.goto(ctx.appUrl);
  await seed(page);
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the start page' });
  await page.openBook(ctx.books.spanish);
  await page.openPlace('Practice');
  await chooseDueOrNew(page);
  await page.clickButton('Phrases', { within: '.practice' });
  await page.clickButton('Start', { within: '.practice', partial: true });
  await page.clickButton('often, frequently', { within: '.practice-choices', partial: true });
  await page.waitFor(() => document.querySelector('.practice-choice.right'), { message: 'the pick shown' });
  return page;
}

export async function definitionOverAPracticeCard(ctx) {
  const page = await cardWithAPhrase(ctx);
  const openSheet = () => page.clickButton('Check or fix the definition', { within: '.practice' });
  const sheet = '.practice-definitions-sheet';
  await closesEachWay(page, { open: openSheet, sheet, under: '.practice-card .practice-phrase' });
  // Writing a definition is one step inside the sheet: Back and Escape leave the writing first.
  await openSheet();
  await page.waitFor((s) => document.querySelector(s), { message: 'the sheet' }, sheet);
  await closesEachWay(page, { open: () => page.clickButton('Write your own', { within: sheet }), sheet: `${sheet} .definition-box`, under: sheet, ways: NO_HANDLE });
}

/** Words marked Known by a page turn, their list open from the message's See button. */
async function changedWords(ctx) {
  const page = await ctx.newPage(PHONE);
  await page.goto(ctx.appUrl);
  await page.evaluate(() => localStorage.setItem('hilight-read-past-known', 'on'));
  await page.reload();
  await page.openBook(ctx.books.spanish);
  await settle(page, 900);
  await page.key(' ');
  return page;
}

export async function listOfChangedWords(ctx) {
  // The message with the See button goes once its list was open: a new page for each way out.
  for (const way of Object.keys(CLOSERS)) {
    const page = await changedWords(ctx);
    await closesEachWay(page, { open: () => page.clickButton('See', { within: '.undo-toast', partial: true }), sheet: '.changed-list', under: BOOK, ways: [way] });
    await page.close();
  }
}

export async function whatsNew(ctx) {
  const page = await ctx.newPage(PHONE);
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await page.waitForBookKept();
  // A reader from before the reading screen changed is told once (what-changed.ts).
  const open = async () => {
    await page.evaluate(() => localStorage.removeItem('hilight-told-quieter-screen'));
    await page.reload();
    await page.waitForBook();
  };
  await closesEachWay(page, { open, sheet: '.what-changed', under: BOOK, ways: NO_HANDLE });
}

/** The picker closed only while the focus was in it, by Escape: Back, and Escape after its button was pressed, closed the card. */
export async function listsPickerOnACardAndOnAWordsPage(ctx) {
  const page = await ctx.newPage(PHONE);
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  const rect = await page.wordRect('casa', 0, { scroll: true });
  await page.longPress(rect.x, rect.y);
  await page.waitFor(() => window.__e2e.popupLabel() === 'Definition of casa', { message: 'the card of casa' });
  const sheet = '.lists-picker';
  await closesEachWay(page, { open: () => page.clickButton('Add to your lists', { within: '.hl-popup' }), sheet, under: '.hl-popup:not(.leaving)', ways: NO_HANDLE });
  await page.clickButton('Open in Vocabulary', { within: '.hl-popup' });
  await page.waitFor(() => document.querySelector('#vocab-panel.open .vt-word-back'), { message: 'the page of casa in Vocabulary' });
  await settle(page);
  await closesEachWay(page, { open: () => page.clickButton('Add to your lists', { within: '#vocab-panel' }), sheet, under: '#vocab-panel.open .vt-word-back', ways: NO_HANDLE });
}
