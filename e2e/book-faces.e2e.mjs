/**
 * The book's face for the book's language, outside the book too (font check, 10 Dec): a title, chapter name or word
 * in a non-Latin script is drawn in the face that comes with the app for that script, never in a face of the device's
 * (on an iPhone a Japanese title in Literata's place fell to a sans-serif). Asks Chrome which face drew each piece of
 * text (e2e/lib/fonts-used.mjs).
 */
import assert from 'node:assert/strict';
import { fontProblem, fontsUsed, scriptOf } from './lib/fonts-used.mjs';

/** How long the book's face may take to come, in ms. */
const FACE_COMES_WITHIN_MS = 5_000;

/**
 * Book-language text drawn in a face of the device's, in these elements. Text in a script other than Latin is the
 * book's whether or not it says its language (a chapter name inside a line of the app's).
 */
async function deviceFacesNow(page, within) {
  const entries = await fontsUsed(page, { within });
  return entries
    .map((entry) => ({ ...entry, bookLang: entry.bookLang || !['latin', null].includes(scriptOf(entry.text)) }))
    .map((entry) => ({ entry, problem: fontProblem(entry) }))
    .filter(({ problem }) => problem?.kind === 'device-face-on-book-text' || problem?.kind === 'wrong-book-face')
    .map(({ entry, problem }) => `${entry.where} "${entry.text}" (${entry.lang}): ${problem.got.join(', ')}`);
}

/**
 * The same once the book's face has come: text shows in a face of the device's until then, and `document.fonts.ready`
 * is already answered when the text came a moment before its face was asked for (26 Dec 2026).
 */
async function deviceFaces(page, within) {
  const giveUpAt = Date.now() + FACE_COMES_WITHIN_MS;
  let faces = await deviceFacesNow(page, within);
  while (faces.length > 0 && Date.now() < giveUpAt) {
    await new Promise((resolve) => setTimeout(resolve, 100));
    faces = await deviceFacesNow(page, within);
  }
  return faces;
}

export async function aJapaneseCoverIsInTheBooksFace(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.setInputFiles('input[type="file"][accept*=".epub"]', [ctx.books.japanese]);
  await page.waitFor(() => document.querySelector('.word-list-question .book-cover-title'), { timeout: 20_000, message: 'the language pack question' });
  assert.deepEqual(await deviceFaces(page, '.book-cover-title'), [], 'the cover title in Zen Old Mincho');
  await page.close();
}

export async function arabicChapterNamesInVocabularyAreInTheBooksFace(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.arabic);
  const word = await page.wordRect('كتاب', 0, { scroll: true });
  await page.longPress(word.x, word.y);
  await page.waitFor(() => window.__e2e.popup() !== null, { message: 'the word panel' });
  await page.clickButton('Learning', { within: '.hl-popup .level-band', partial: true });
  await page.key('Escape');
  await page.openPlace('Vocabulary');
  await page.waitFor(() => document.querySelector('#vocab-panel.open .vb-list'), { timeout: 30_000, message: 'the word list' });
  const line = await page.evaluate(() => document.querySelector('#vocab-panel .vt-day-line')?.textContent ?? '');
  assert.match(line, /\p{Script=Arabic}/u, `the day line names the Arabic chapter (${line})`);
  assert.deepEqual(await deviceFaces(page, '#vocab-panel .vb-list, #vocab-panel .vt-day-line'), [], 'words and chapter names in Scheherazade New');
  await page.close();
}
