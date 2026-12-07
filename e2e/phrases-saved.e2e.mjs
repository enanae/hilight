/**
 * Saving phrases (src/phrases/store.ts): a status chosen in the phrase sheet
 * saves the phrase, apart from its words; it is found under Phrases in the
 * vocabulary panel after a reload, opens from there, never counts as a word,
 * and the undo notice takes it back. Phone size with touch.
 */
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';

/** These tests were written for the settings that tests started with before 7 Dec 2026 (a tap changes the level; move-on and the bottom toolbar off), not a new reader's: see newPage in run.mjs. */
export const startsWithOldSettings = true;

export const knownDefects = {};

const SHOTS = process.env.PHRASE_SHOTS ?? '';

async function openBook(ctx, path) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(path);
  return page;
}

/** Drag a finger along the first three words that start a run on screen from "Marta". */
async function selectThree(page) {
  const run = await page.evaluate(() => {
    const h = window.__e2e;
    const words = h.words();
    const first = words.findIndex((s) => h.inView(s) && s.textContent === 'Marta');
    return words.slice(first, first + 3).map((s) => h.rect(s));
  });
  await page.touch('touchStart', [run[0]]);
  for (let i = 1; i <= 12; i++) {
    await sleep(16);
    await page.touch('touchMove', [{ x: run[0].x + ((run[2].x - run[0].x) * i) / 12, y: run[0].y }]);
  }
  await sleep(16);
  await page.touch('touchEnd', []);
  await page.waitFor(() => window.__e2e.popupLabel() === 'Phrase: Marta vivía en', { message: 'the phrase sheet' });
}

// The name without its key chip.
const current = (page) =>
  page.evaluate(() => {
    const c = window.__e2e.popup()?.querySelector('.level-band [aria-pressed="true"]');
    return c ? window.__e2e.text(c).trim() : null;
  });

async function choose(page, name) {
  const rect = await page.waitFor(
    (n) => {
      const b = [...window.__e2e.popup().querySelectorAll('.level-band button')].find((x) => (x.getAttribute('aria-label') ?? window.__e2e.text(x).trim()) === n);
      return b ? window.__e2e.rect(b) : null;
    },
    { message: `the ${name} button of the sheet` },
    name,
  );
  await page.click(rect.x, rect.y);
}

async function openPhrases(page) {
  await page.openPlace('Vocabulary');
  await page.waitFor(() => document.querySelector('#vocab-panel.open'), { message: 'the vocabulary panel' });
  await page.clickButton('Phrases', { within: '#vocab-panel .vt-kind' });
}

const rows = (page) => page.evaluate(() => [...document.querySelectorAll('#vocab-panel .vb-item')].map((r) => r.textContent));
/** A listed phrase's level, as its mark says it (VT9: one line, the phrase in its mark). */
const rowLevels = (page) => page.evaluate(() => [...document.querySelectorAll('#vocab-panel .vb-item .vb-phrase-text')].map((m) => m.dataset.level));

export async function phoneSavedPhraseSurvivesReloadAndOpensFromThePanel(ctx) {
  const page = await openBook(ctx, ctx.books.spanish);
  const before = await page.counts();
  await selectThree(page);
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.level-band'), { message: 'the status control' });
  assert.equal(await current(page), null, 'a new phrase has no level picked (story R12)');
  await choose(page, 'Learning');
  await page.waitFor(() => /Learning/.test(window.__e2e.popup()?.querySelector('.level-band [aria-pressed="true"]')?.getAttribute('aria-label') ?? ''), { message: 'Learning marked as current' });
  if (SHOTS) await page.screenshot(`${SHOTS}/sheet-status.png`);
  assert.deepEqual(await page.counts(), before, 'saving a phrase changed no word count');

  await page.reload();
  await page.waitForBook();
  assert.deepEqual(await page.counts(), before, 'the counts are the same after a reload');
  await openPhrases(page);
  await page.waitFor(() => document.querySelectorAll('#vocab-panel .vb-item').length === 1, { message: 'the saved phrase listed' });
  const [row] = await rows(page);
  assert.ok(row.startsWith('Marta vivía en'), `the row shows the phrase: ${row}`);
  assert.deepEqual(await rowLevels(page), ['1'], 'the row wears the Learning mark');
  if (SHOTS) await page.screenshot(`${SHOTS}/phrases-list.png`);

  // Words stay as they were: the Words list does not hold the phrase.
  assert.deepEqual(await page.counts(), before, 'the phrase is not counted with the words');

  // A tap opens the phrase's own page in Vocabulary (VT9, VT17), with its level picked; no second sheet on top.
  const rect = await page.evaluate(() => window.__e2e.rect(document.querySelector('#vocab-panel .vb-item .vb-row-btn')));
  await page.click(rect.x, rect.y);
  await page.waitFor(() => document.querySelector('#vocab-panel .vt-word[aria-label="Marta vivía en"]'), { message: 'the saved phrase page' });
  assert.equal(await page.evaluate(() => document.querySelector('#vocab-panel .vt-word-levels [aria-pressed="true"]')?.getAttribute('aria-label')), 'Learning');
  assert.equal(await page.evaluate(() => window.__e2e.popup()), null, 'no word panel opened over it');
}

export async function phoneUndoTakesTheSavedPhraseBack(ctx) {
  const page = await openBook(ctx, ctx.books.spanish);
  await selectThree(page);
  await choose(page, 'Learning');
  const undo = await page.waitFor(() => { const b = [...window.__e2e.popup().querySelectorAll('button')].find((x) => x.textContent.trim().startsWith('Undo')); return b ? window.__e2e.rect(b) : null; }, { message: 'the Undo button in the sheet' });
  await page.click(undo.x, undo.y);
  await page.waitFor(() => window.__e2e.popup() && !window.__e2e.popup().querySelector('.level-band [aria-pressed="true"]'), { message: 'the level taken back: none picked' });
  // Closed without a level, the phrase is not saved (Ane, 4 Dec, in place of story M4), and nothing says it was.
  await openPhrases(page);
  assert.equal(await page.evaluate(() => /Phrase kept as/.test(document.querySelector('.toast-area')?.textContent ?? '')), false, 'no "Phrase kept as Unknown"');
  await page.waitFor(() => document.querySelector('#vocab-panel .vb-empty')?.textContent.includes('No phrases yet'), { message: 'no phrases listed' });
  assert.deepEqual(await rows(page), []);
}
