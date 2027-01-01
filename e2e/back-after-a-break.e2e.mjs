/**
 * Two small rounds after the life-over-time walkthrough (9 Dec, 102 simulated readers each):
 * - back after a break (1A): after two weeks or more away, the words to practise today starts on a round of 5, not the stored size
 *   ("Start with 350 words. Right. Not today.", R22 graham-4); a size picked after that is the reader's again.
 * - letter jump (2D): in A to Z, the search goes to the first word that starts with what is typed and keeps the whole
 *   list, with the order in sight (R22 mats-6: a flick through 20,000 words went from "a" to "aco").
 */
import assert from 'node:assert/strict';
import { PHONE, openFullReader, openPlace, settle } from './lib/full-reader.mjs';
import { chooseDueOrNew } from './lib/practice-start.mjs';

/** Every new document of the tab runs `days` later than the real clock. */
async function daysLater(page, days) {
  const offset = days * 24 * 60 * 60 * 1000;
  await page.session.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `(() => { const Real = Date; const offset = ${offset};
      class Later extends Real { constructor(...a) { super(...(a.length ? a : [Real.now() + offset])); } static now() { return Real.now() + offset; } }
      window.Date = Later; })();`,
  });
}

/** The size row's chosen cell and the start button's words. */
const practiceStart = (page) =>
  page.evaluate(() => ({
    chosen: document.querySelector('dialog.modal[open] .practice-size [aria-pressed="true"], dialog.modal[open] .practice-size [aria-checked="true"]')?.textContent.trim() ?? null,
    button: document.querySelector('dialog.modal[open] .practice-start')?.textContent.trim() ?? null,
  }));

export async function phoneTheFirstPracticeAfterTimeAwayIsFive(ctx) {
  const page = await openFullReader(ctx, PHONE);
  await page.evaluate(() => localStorage.setItem('hilight-practice-size', 'all'));
  await daysLater(page, 60);
  await page.reload();
  await page.waitForBook({ timeout: 30_000 });
  await settle(page, 800);
  await openPlace(page, 'Practice', '.practice-content:is([open], .practice-column) .practice-sources');
  await chooseDueOrNew(page, { within: 'dialog.modal[open]' });
  await settle(page);
  const away = await practiceStart(page);
  assert.equal(away.chosen?.replace(/\W/g, ''), '5', `5 is chosen after two months away (${JSON.stringify(away)})`);
  // The well-used reader has saved phrases, which the words to practise today takes in too (PR 960: the count says so).
  assert.equal(away.button, 'Start with 5 words and phrases');
  // The reader picks All: theirs from now on, also after the page opens again.
  await page.clickButton('All', { within: 'dialog.modal[open] .practice-size' });
  await settle(page);
  const picked = await practiceStart(page);
  assert.match(picked.button, /^Start with [\d,]+ words and phrases$/);
  assert.notEqual(picked.button, 'Start with 5 words and phrases');
  assert.equal(await page.evaluate(() => localStorage.getItem('hilight-practice-size')), 'all');
}

export async function phoneAToZSearchGoesToTheWord(ctx) {
  const page = await openFullReader(ctx, PHONE);
  await openPlace(page, 'Vocabulary', '#vocab-panel.open');
  // No words are listed until the whole book has been read through.
  await page.waitFor(() => document.querySelector('#vocab-panel .vocab-list .vb-row'), { timeout: 60_000, message: 'the words of the book' });
  await page.clickButton('A to Z', { within: '#vocab-panel .vt-orders' });
  await settle(page);
  const first = await page.evaluate(() => document.querySelector('#vocab-panel .vocab-list .vb-row')?.dataset.key ?? null);
  await page.evaluate(() => document.querySelector('#vocab-panel .vocab-search').focus());
  for (const key of 'ma') await page.key(key);
  await settle(page, 500);
  const after = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('#vocab-panel .vocab-list .vb-row')].map((r) => r.dataset.key);
    const marked = document.querySelector('#vocab-panel .vb-row.came-back')?.dataset.key ?? null;
    const typing = document.activeElement?.classList.contains('vocab-search') ?? false;
    return {
      orders: !!document.querySelector('#vocab-panel .vt-orders'),
      found: document.querySelector('#vocab-panel .vt-found') !== null,
      notices: document.querySelector('#vocab-panel .vocab-list')?.previousElementSibling?.textContent ?? '',
      earlier: !!document.querySelector('#vocab-panel .vb-show-earlier'),
      rows: rows.length,
      fourth: rows[3] ?? null,
      marked,
      typing,
    };
  });
  assert.ok(after.orders, 'the order stays in sight');
  assert.equal(after.found, false, 'no "Words that match" section: the list is whole');
  assert.ok(!/match/.test(after.notices), `nothing said about matches (${after.notices})`);
  assert.ok(after.fourth?.startsWith('ma'), `the first word that starts with "ma" is a few rows down (${JSON.stringify(after)}, first was ${first})`);
  assert.equal(after.marked, after.fourth, 'the word found is marked');
  assert.ok(after.typing, 'the search field keeps the typing');
  assert.ok(after.earlier, 'the words before it wait behind Show earlier words');
  assert.ok(after.rows > 20, 'the words after it are listed');
  // Clearing the search: the list from its top again.
  await page.clickButton('Clear the search', { within: '#vocab-panel' });
  await settle(page);
  assert.equal(await page.evaluate(() => document.querySelector('#vocab-panel .vocab-list .vb-row')?.dataset.key ?? null), first);
}
