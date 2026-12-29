/**
 * A Practice card keeps its kind while the reader looks at it. With many saved words, the first card said "Pick the
 * definition" over three grey bars before any definition had come, and two seconds later, with nothing pressed, it said
 * "Remember the definition", since three answers could not be found on the device (simulated readers, 29 Dec 2026).
 */
import assert from 'node:assert/strict';
import { LAPTOP } from './lib/full-reader.mjs';
import { chooseDueOrNew } from './lib/practice-start.mjs';

export const knownDefects = {};

/** More saved words than Practice once took to be enough for three answers; none has a definition on the device. */
const SAVED = ['casa', ...Array.from({ length: 24 }, (_, i) => `palabra${i}`)];

const saveWords = (page, words) =>
  page.evaluate(async (list) => {
    const open = indexedDB.open('hilight-vocab');
    const db = await new Promise((resolve, reject) => ((open.onsuccess = () => resolve(open.result)), (open.onerror = () => reject(open.error))));
    const saving = db.transaction('words', 'readwrite');
    list.forEach((word) => saving.objectStore('words').put({ language: 'es', word, level: 1, added: Date.now(), changed: Date.now() }));
    await new Promise((resolve, reject) => ((saving.oncomplete = resolve), (saving.onerror = () => reject(saving.error))));
    db.close();
  }, words);

/** In the page: note each task the card names, and each time its answers are drawn as grey bars, from now on. */
function noteWhatTheCardSays() {
  const said = (window.__cardSaid = []);
  const note = (what) => what && said.at(-1) !== what && said.push(what);
  new MutationObserver(() => {
    if (!document.querySelector('.practice-dots-area')) return;
    note(document.querySelector('.practice-task')?.textContent.trim());
    const bars = document.querySelector('.practice-choice-waiting');
    if (bars && getComputedStyle(bars).visibility === 'visible') note('three grey bars');
  }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true });
}

/** In the page: where the word and Previous are. */
function placesOnTheCard() {
  return ['.practice-card .practice-word', '.practice-prev'].map((part) => {
    const { left, top, width, height } = document.querySelector(part).getBoundingClientRect();
    return [part, ...[left, top, width, height].map(Math.round)];
  });
}

async function firstCardKeepsItsKind(ctx, options) {
  const page = await ctx.newPage({ newReaderDefaults: true, ...options });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await saveWords(page, SAVED);
  await page.reload();
  await page.waitForBook();
  const answer = page.holdRequests('en.wiktionary.org');
  await page.openPlace('Practice');
  await page.waitFor(() => document.querySelector('.practice-content:is([open], .practice-column) .practice-sources'), { message: 'the start screen' });
  await chooseDueOrNew(page);
  await page.evaluate(noteWhatTheCardSays);
  await page.clickButton('Start with', { within: '.practice', partial: true });
  await page.waitFor(() => document.querySelector('.practice-dots-area .practice-dot.now'), { message: 'the first card' });
  await new Promise((resolve) => setTimeout(resolve, 600));
  if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/practice-waiting-${options ? 'laptop' : 'phone'}.png`);
  const before = await page.evaluate(placesOnTheCard);
  answer();
  await page.waitFor(() => document.querySelector('.practice-show:not(:disabled)'), { timeout: 15_000, message: 'the card ready' });
  assert.deepEqual(await page.evaluate(() => window.__cardSaid), ['Remember the definition'], 'the card says what to do once, when it is known');
  assert.deepEqual(await page.evaluate(placesOnTheCard), before, 'the word and Previous stay where they are');
}

export async function phoneFirstCardKeepsItsKindWhenThreeAnswersAreNotFound(ctx) {
  await firstCardKeepsItsKind(ctx);
}

export async function laptopFirstCardKeepsItsKindWhenThreeAnswersAreNotFound(ctx) {
  await firstCardKeepsItsKind(ctx, LAPTOP);
}
