/**
 * Ane's Spanish reading on Saturday 12 Dec 2026 (Harry Potter y la Piedra Filosofal), with the real Spanish table:
 * - "examinando" and "alfileres" lost the level of examinar and alfiler as soon as the panel moved on: the table lists
 *   them first as rare words of their own (a noun "exam candidate", a plant), which real text hardly uses;
 * - "devolviéndosela" was a word of its own, with no table of forms: the table lists no verb with two pronouns joined;
 * - "Al principio" showed "el principio", principle: an expression starting with a joined word was never found.
 * 13 Dec (Ane's screen recording): "redonda" in "chico de cara redonda" wore redondo's level while the panel was on it,
 * and lost it the moment Previous moved on: the table lists it first as a noun of its own (a whole note).
 * With E2E_SHOTS=<dir>, it leaves pictures for a before-and-after.
 */
import assert from 'node:assert/strict';

/** These tests use the settings from before 7 Dec 2026 (a tap changes the level), see newPage in run.mjs. */
export const startsWithOldSettings = true;

export const knownDefects = {};

async function openSaturday(ctx, options = {}) {
  const page = await ctx.newPage({ formTables: 'real', ...options });
  await page.goto(ctx.appUrl);
  await page.evaluate(() => {
    localStorage.setItem('hilight-fetch-ahead', 'off');
    localStorage.setItem('hilight-theme', 'dark');
  });
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanishSaturday);
  await page.waitFor(() => performance.getEntriesByName('hilight forms es', 'measure').length > 0, { timeout: 60_000, message: 'the Spanish table in use' });
  return page;
}

async function tap(page, word) {
  const rect = await page.wordRect(word, 0, { scroll: true });
  assert.ok(rect, `"${word}" is on the page`);
  await page.click(rect.x, rect.y);
}

export async function phoneAGerundAndAPluralFollowTheirVerbAndNoun(ctx) {
  const page = await openSaturday(ctx);
  await tap(page, 'examinar');
  await page.waitFor(() => window.__e2e.levelsOf('examinar')[0] === '1', { message: 'examinar learning' });
  await page.waitFor(() => window.__e2e.levelsOf('examinando')[0] === '1', { message: 'examinando follows examinar' });
  await tap(page, 'alfiler');
  await page.waitFor(() => window.__e2e.levelsOf('alfileres')[0] === '1', { message: 'alfileres follows alfiler' });
  if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/examinando-alfileres.png`);
}

export async function phoneAnAdjectivesFeminineKeepsTheAdjectivesLevelOffThePanel(ctx) {
  const page = await openSaturday(ctx);
  await tap(page, 'redondo');
  await page.waitFor(() => window.__e2e.levelsOf('redondo')[0] === '1', { message: 'redondo learning' });
  // Every "redonda" on the page, none of them in the panel's focus.
  await page.waitFor(() => window.__e2e.levelsOf('redonda').length === 3 && window.__e2e.levelsOf('redonda').every((level) => level === '1'), {
    message: 'each redonda follows redondo with no panel on it',
  });
}

export async function phoneAVerbWithTwoPronounsJoinedFollowsTheVerb(ctx) {
  const page = await openSaturday(ctx);
  await tap(page, 'devolver');
  await page.waitFor(() => window.__e2e.levelsOf('devolver')[0] === '1', { message: 'devolver learning' });
  await page.waitFor(() => window.__e2e.levelsOf('devolviéndosela')[0] === '1', { message: 'devolviéndosela follows devolver' });
}

export async function phoneAWordInAnExpressionStartingWithAJoinedWordShowsTheExpression(ctx) {
  const page = await openSaturday(ctx, { newReaderDefaults: true });
  await tap(page, 'principio');
  await page.waitFor(() => /al principio/i.test(window.__e2e.popup()?.textContent ?? ''), { message: 'the panel names "al principio"', timeout: 10_000 });
  if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/al-principio.png`);
  await page.clickButton('Show the whole phrase', { within: '.hl-popup' });
  // Counted in the book: once (it was ×0).
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.word-panel-low-times')?.textContent === '×1', { message: 'the phrase counted once', timeout: 10_000 });
}
