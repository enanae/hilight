/**
 * Saving phrases (src/phrases/store.ts): a status chosen in the phrase sheet
 * saves the phrase, apart from its words; it is found under Phrases in the
 * vocabulary panel after a reload, opens from there, never counts as a word,
 * and the undo notice takes it back. Phone size with touch.
 */
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';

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
    const c = window.__e2e.popup()?.querySelector('.status-choice .current');
    return c ? window.__e2e.text(c).trim() : null;
  });

async function choose(page, name) {
  const rect = await page.waitFor(
    (n) => {
      const b = [...window.__e2e.popup().querySelectorAll('.status-choice button')].find((x) => window.__e2e.text(x).trim() === n);
      return b ? window.__e2e.rect(b) : null;
    },
    { message: `the ${name} button of the sheet` },
    name,
  );
  await page.click(rect.x, rect.y);
}

async function openPhrases(page) {
  await page.clickButton('Vocab');
  await page.waitFor(() => document.querySelector('#vocab-panel.open'), { message: 'the vocabulary panel' });
  await page.clickButton('Phrases');
}

const rows = (page) => page.evaluate(() => [...document.querySelectorAll('#vocab-panel .vb-phrase-row')].map((r) => r.textContent));

export async function phoneSavedPhraseSurvivesReloadAndOpensFromThePanel(ctx) {
  const page = await openBook(ctx, ctx.books.spanish);
  const before = await page.counts();
  await selectThree(page);
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.status-choice'), { message: 'the status control' });
  // Not saved yet: no level shows as chosen ("Save as" above the levels says what a choice does).
  assert.equal(await current(page), null, 'a new phrase shows no level as chosen');
  await choose(page, 'Learning');
  await page.waitFor(() => /Learning/.test(window.__e2e.popup()?.querySelector('.status-choice .current')?.textContent ?? ''), { message: 'Learning marked as current' });
  if (SHOTS) await page.screenshot(`${SHOTS}/sheet-status.png`);
  assert.deepEqual(await page.counts(), before, 'saving a phrase changed no word count');

  await page.reload();
  await page.waitForBook();
  assert.deepEqual(await page.counts(), before, 'the counts are the same after a reload');
  await openPhrases(page);
  await page.waitFor(() => document.querySelectorAll('#vocab-panel .vb-phrase-row').length === 1, { message: 'the saved phrase listed' });
  const [row] = await rows(page);
  assert.ok(row.startsWith('Marta vivía en'), `the row shows the phrase: ${row}`);
  assert.ok(row.includes('Marta vivía en') && /learning/i.test(row), `the row shows its status: ${row}`);
  if (SHOTS) await page.screenshot(`${SHOTS}/phrases-list.png`);

  // Words stay as they were: the Words list does not hold the phrase.
  assert.deepEqual(await page.counts(), before, 'the phrase is not counted with the words');

  // A tap opens the sheet, with its status.
  const rect = await page.evaluate(() => window.__e2e.rect(document.querySelector('#vocab-panel .vb-phrase-row')));
  await page.click(rect.x, rect.y);
  await page.waitFor(() => window.__e2e.popupLabel() === 'Phrase: Marta vivía en', { message: 'the saved phrase sheet' });
  assert.match(await current(page), /Learning/);
}

export async function phoneUndoTakesTheSavedPhraseBack(ctx) {
  const page = await openBook(ctx, ctx.books.spanish);
  await selectThree(page);
  await choose(page, 'Learning');
  const undo = await page.waitFor(() => { const b = [...window.__e2e.popup().querySelectorAll('button')].find((x) => x.textContent.trim() === 'Undo'); return b ? window.__e2e.rect(b) : null; }, { message: 'the Undo button in the sheet' });
  await page.click(undo.x, undo.y);
  // Taken back, the phrase is not saved: no level shows as chosen, and "Save as" is back.
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.status-choice') && !window.__e2e.popup().querySelector('.status-choice .current') && window.__e2e.popup().querySelector('.phrase-save-caption'), { message: 'the status taken back' });
  await openPhrases(page);
  await page.waitFor(() => document.querySelector('#vocab-panel .vb-empty')?.textContent.includes('No phrases saved'), { message: 'no phrases listed' });
  assert.deepEqual(await rows(page), []);
}
