/**
 * The word panel check with 102 readers (8 Dec): the low word panel keeps one height from word to word, a word just
 * marked pulses once as the panel moves on (Ane: "Move on, marked word pulses"), and Settings draws the choice of
 * moving on or staying (Ane: "a setting with a nice illustration").
 */
import assert from 'node:assert/strict';
import { RecordedDictionary } from './lib/recorded-dictionary.mjs';
import { openSettingsAt } from './lib/settings.mjs';

export const knownDefects = {};

const DICT = new URL('../tools/first-page-check/recorded/wiktionary.json.gz', import.meta.url).pathname;
const GERMAN = new URL('../public/starters/de.epub', import.meta.url).pathname;
const settle = (page, ms = 400) => page.settled({ atLeast: ms });

/** A 375 px phone with the German starter book, its definitions from the recorded dictionary. */
async function germanPhone(ctx) {
  const page = await ctx.newPage({ width: 375, height: 812, formTables: 'real' });
  page.answerOutside(new RecordedDictionary(DICT).answerer());
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(GERMAN, { timeout: 60_000 });
  await settle(page, 800);
  return page;
}

/** Tap the word at this place among the book's words, and wait for its low word panel. */
async function openWordAt(page, index) {
  await page.evaluate((i) => window.__e2e.words()[i].scrollIntoView({ block: 'center' }), index);
  await settle(page, 300);
  const at = await page.evaluate((i) => window.__e2e.rect(window.__e2e.words()[i]), index);
  await page.click(at.x, at.y);
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.word-panel-low-gloss'), { message: 'the low word panel with a definition' });
  await settle(page, 600);
  return page.evaluate(() => ({ top: Math.round(window.__e2e.popup().getBoundingClientRect().top), word: window.__e2e.popup().querySelector('.word-panel-low-word')?.textContent }));
}

export async function theLowWordPanelKeepsOneHeightFromWordToWord(ctx) {
  const page = await germanPhone(ctx);
  // Stufe has a one-line definition, gerne a two-line one: before the check the panel stood 9 px higher for gerne.
  const tops = [];
  for (const index of [3, 6, 12]) {
    tops.push(await openWordAt(page, index));
    await page.key('Escape');
    await settle(page);
  }
  assert.equal(new Set(tops.map((t) => t.top)).size, 1, `one top edge for every word: ${JSON.stringify(tops)}`);
}

export async function translateShowsItsProgressInsideItsButton(ctx) {
  const page = await germanPhone(ctx);
  const before = await openWordAt(page, 12);
  await page.clickButton('Translate the sentence', { within: '.hl-popup' });
  await settle(page, 1200);
  const after = await page.evaluate(() => {
    const popup = window.__e2e.popup();
    return { top: Math.round(popup.getBoundingClientRect().top), line: popup.querySelector('.word-panel-low-translation .hint')?.textContent ?? null };
  });
  // While it works (here the download, which never arrives), no line is added above the buttons.
  assert.equal(after.line, null, 'no line about the download');
  assert.equal(after.top, before.top, 'the panel did not grow');
}

/** Motion round 1 (9 Dec): the pulse is the word settling into its new level's colour (study B). */
export async function aWordJustMarkedSettlesIntoItsColourAsThePanelMovesOn(ctx) {
  const page = await germanPhone(ctx);
  const opened = await openWordAt(page, 12);
  await page.evaluate(() => {
    window.__pulsed = [];
    new MutationObserver((records) => {
      for (const r of records) if (r.target.classList?.contains('hl-word-settle')) window.__pulsed.push(r.target.textContent);
    }).observe(window.__e2e.root(), { attributes: true, attributeFilter: ['class'], subtree: true });
  });
  await page.clickButton('Learning', { within: '.hl-popup .level-band', partial: true });
  await page.waitFor((w) => window.__e2e.popup()?.querySelector('.word-panel-low-word')?.textContent !== w, { message: 'moved on to the next word' }, opened.word);
  const pulsed = await page.evaluate(() => window.__pulsed);
  assert.ok(pulsed.includes(opened.word), `the marked word settled into its colour: ${JSON.stringify(pulsed)}`);
}

/** Motion round 1 (9 Dec, study B): stepping to a word on screen, the fill glides there from the word left. */
export async function theFillGlidesToTheNextWord(ctx) {
  const page = await germanPhone(ctx);
  // The tests start with reduced motion, where nothing glides.
  await page.setReducedMotion(false);
  await openWordAt(page, 12);
  await page.evaluate(() => {
    window.__glides = [];
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (frames, options) {
      if (this.closest?.('.hl-word-fill')) window.__glides.push(JSON.stringify(frames[0]));
      return animate.call(this, frames, options);
    };
  });
  await page.clickButton('Next word', { within: '.hl-popup' });
  await page.waitFor(() => window.__glides.length > 0, { message: 'the fill glided', timeout: 2000 });
  const glide = await page.evaluate(() => window.__glides[0]);
  assert.match(glide, /translate/, `it moved from the word left: ${glide}`);
}

export async function settingsDrawsGoingOnAndStaying(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await openSettingsAt(page, 'study');
  const cells = await page.evaluate(() => [...document.querySelectorAll('.after-mark-thumb')].map((cell) => ({ label: cell.textContent.trim(), drawn: !!cell.querySelector('.after-mark-drawing .level-mark') })));
  assert.deepEqual(cells.map((c) => c.label), ['Go to the next word', 'Stay on the word']);
  assert.ok(cells.every((c) => c.drawn), 'each choice is drawn with a marked word');
  await page.evaluate(() => document.querySelectorAll('.after-mark-thumb input')[1].scrollIntoView({ block: 'center' }));
  const stay = await page.evaluate(() => window.__e2e.rect(document.querySelectorAll('.after-mark-thumb')[1]));
  await page.click(stay.x, stay.y);
  await settle(page);
  assert.equal(await page.evaluate(() => localStorage.getItem('hilight-word-mode-move-on')), 'off', 'Stay on the word switches moving on off');
}
