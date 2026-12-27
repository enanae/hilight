/**
 * The words of a starter book have their definitions with the book (src/dictionary/starter-definitions.ts): at once, and
 * without asking Wiktionary (Ane, 27 Dec 2026, of the first line of the Ukrainian book: "very slow load").
 */
import assert from 'node:assert/strict';
import { UNREACHABLE } from './lib/network.mjs';

export const knownDefects = {};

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

  for (const [word, meaning] of [
    ['Жила-була', /once upon a time there lived/],
    ['родина', /family/],
    ['ночі', /night/],
  ]) {
    const rect = await page.wordRect(word, 0, { scroll: true });
    assert.ok(rect, `"${word}" is in the book`);
    await page.longPress(rect.x, rect.y);
    await page.waitFor((pattern) => new RegExp(pattern).test(window.__e2e.popup()?.textContent ?? ''), { message: `the definition of ${word}`, timeout: 4000 }, meaning.source);
    await page.tapOutsidePopup();
  }
  assert.deepEqual(asked, [], 'no word of the book was asked for at Wiktionary');
  await page.close();
}
