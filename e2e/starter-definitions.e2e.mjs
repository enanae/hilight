/**
 * The words of a starter book have their definitions with the book (src/dictionary/starter-definitions.ts): at once, and
 * without asking Wiktionary (Ane, 27 Dec 2026, of the first line of the Ukrainian book: "very slow load").
 */
import assert from 'node:assert/strict';
import { UNREACHABLE } from './lib/network.mjs';

export const knownDefects = {};

/** The chapter that begins "Жила-була щаслива родина". */
const CHAPTER = 'Воскові діти';
const STARTER = (code) => new URL(`../public/starters/${code}.epub`, import.meta.url).pathname;

export async function aStarterBooksWordsAreDefinedWithoutWiktionary(ctx) {
  const page = await ctx.newPage();
  const asked = [];
  page.answerOutside((request) => {
    if (new URL(request.url).hostname !== 'en.wiktionary.org') return null;
    asked.push(decodeURIComponent(request.url));
    return UNREACHABLE;
  });
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(STARTER('uk'), { timeout: 30_000 });
  await page.openPlace('Contents');
  await page.waitFor(() => document.querySelector('#toc-panel.open'), { message: 'the contents panel' });
  await page.evaluate((name) => [...document.querySelectorAll('#toc-panel button, #toc-panel a')].find((e) => e.textContent.includes(name))?.scrollIntoView({ block: 'center' }), CHAPTER);
  await page.goToChapter(CHAPTER);

  for (const [word, meaning] of [
    ['Жила-була', /once upon a time there lived/],
    ['родина', /family/],
    ['вогню', /fire/],
  ]) {
    await page.waitFor((text) => window.__e2e.words(text).length > 0, { message: `"${word}" on the page`, timeout: 10_000 }, word);
    const rect = await page.wordRect(word, 0, { scroll: true });
    await page.longPress(rect.x, rect.y);
    await page.waitFor((pattern) => new RegExp(pattern).test(window.__e2e.popup()?.textContent ?? ''), { message: `the definition of ${word}`, timeout: 4000 }, meaning.source);
    await page.tapOutsidePopup();
  }
  assert.deepEqual(asked, [], 'no word of the book was asked for at Wiktionary');
  await page.close();
}
