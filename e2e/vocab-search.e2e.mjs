/**
 * A search in Vocabulary lists the word typed first (R21, graham-3, daniel-4, rosa-10): the words whose own spelling
 * matches, the same word first, then those starting with it, accents or not; then the reader's words met in sentences
 * that hold it. The well-used reader, whose list is long enough for the difference to show.
 */
import assert from 'node:assert/strict';
import { LAPTOP, PHONE, openFullReader, openPlace, settle } from './lib/full-reader.mjs';

export const knownDefects = {};

export async function aSearchListsTheWordTypedFirst(ctx) {
  const page = await openFullReader(ctx, LAPTOP);
  await openPlace(page, 'Vocabulary', '#vocab-panel.open');
  // Typed without its accent, as graham did: "mupuesbróido" is in the book, and 70 of the reader's words share its sentences.
  await page.evaluate(() => {
    const input = document.querySelector('#vocab-panel .vocab-search');
    input.focus();
    input.value = 'mupuesbroido';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.waitFor(() => document.querySelector('#vocab-panel .vt-found') || null, { message: 'the words that match', timeout: 10_000 });
  await settle(page);
  const shown = await page.evaluate(() => ({
    first: document.querySelector('#vocab-panel .vb-row')?.dataset.key,
    heading: document.querySelector('#vocab-panel .vt-found .vt-day-name')?.textContent,
    bySentence: document.querySelector('#vocab-panel .vt-info')?.textContent,
  }));
  assert.equal(shown.first, 'mupuesbróido', 'the word typed is the first row');
  assert.equal(shown.heading, 'Words that match “mupuesbroido”');
  assert.match(shown.bySentence ?? '', /of your words are in sentences with/, 'the words met in its sentences are still listed');
  await page.close();
}

/** "No words match" is said once the definitions are searched too, not before (simulated reader, 25 Dec 2026: "ankle"). */
export async function noWordsMatchIsSaidOnceTheSearchIsDone(ctx) {
  const page = await openFullReader(ctx, LAPTOP);
  await openPlace(page, 'Vocabulary', '#vocab-panel.open');
  await settle(page);
  // The device is busy at first, so that the definitions are read a second and a half late. Every piece of work that
  // waits for a pause is held back, not only the first: that one can be another part's, and the search then went at once.
  const saidAfterMs = await page.evaluate(async () => {
    const idle = window.requestIdleCallback.bind(window);
    const busyUntil = performance.now() + 1600;
    window.requestIdleCallback = (run, options) => setTimeout(() => idle(run, options), Math.max(0, busyUntil - performance.now()));
    const input = document.querySelector('#vocab-panel .vocab-search');
    input.focus();
    input.value = 'xylophone';
    const from = performance.now();
    input.dispatchEvent(new Event('input', { bubbles: true }));
    const said = () => document.querySelector('#vocab-panel .vb-empty')?.textContent.includes('match “xylophone”');
    while (!said() && performance.now() - from < 20_000) await new Promise((done) => setTimeout(done, 20));
    return performance.now() - from;
  });
  assert.ok(saidAfterMs >= 1500, `"No words match" said after ${Math.round(saidAfterMs)} ms, before the definitions were read`);
  assert.ok(saidAfterMs < 20_000, '"No words match" said in the end');
  await page.close();
}

/**
 * With a phone's keyboard open the words found are on screen above it, and Safari's push of the page is undone
 * (iPhone simulator, 26 Dec 2026). Chrome has no such keyboard, so the test says how much of the screen is left.
 */
export async function wordsFoundShowAboveThePhonesKeyboard(ctx) {
  const page = await openFullReader(ctx, PHONE);
  await openPlace(page, 'Vocabulary', '#vocab-panel.open');
  await settle(page);
  const LEFT_ABOVE_KEYBOARD = 377;
  const keyboard = (height) =>
    page.evaluate((left) => {
      Object.defineProperty(window.visualViewport, 'height', { configurable: true, get: () => left ?? innerHeight });
      window.visualViewport.dispatchEvent(new Event('resize'));
    }, height);
  await page.evaluate(() => document.querySelector('#vocab-panel .vocab-search').focus());
  await keyboard(LEFT_ABOVE_KEYBOARD);
  await page.evaluate(() => {
    const input = document.querySelector('#vocab-panel .vocab-search');
    input.value = 'mupuesbroido';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.waitFor(() => document.querySelector('#vocab-panel .vt-found') || null, { message: 'the words that match', timeout: 10_000 });
  await settle(page);
  const boxes = () =>
    page.evaluate(() => {
      const box = (selector) => document.querySelector(`#vocab-panel ${selector}`).getBoundingClientRect().toJSON();
      return { word: box('.vb-row'), field: box('.vocab-search'), panel: document.querySelector('#vocab-panel').getBoundingClientRect().toJSON(), app: document.querySelector('#app').getBoundingClientRect().toJSON() };
    });
  const typing = await boxes();
  assert.ok(typing.field.bottom <= LEFT_ABOVE_KEYBOARD, `the search ends at ${typing.field.bottom}, under the keyboard`);
  assert.ok(typing.word.top >= 0 && typing.word.bottom <= typing.field.top, `the first word found lies from ${typing.word.top} to ${typing.word.bottom}, the search from ${typing.field.top}`);
  await keyboard(null);
  await settle(page);
  const after = await boxes();
  assert.equal(Math.round(after.panel.bottom), Math.round(after.app.bottom), 'the panel is whole again once the keyboard has gone');
  await page.close();
}
