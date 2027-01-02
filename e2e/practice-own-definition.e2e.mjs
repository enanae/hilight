/**
 * Practice asks the word the reader marked by its own definition, also where it shares a level with another word
 * (src/forms/word-pairs.ts): "niña" is "girl", at every step. It was asked as niño, "boy", over a sentence with "niña"
 * (simulated readers, 28 Dec 2026).
 */
import assert from 'node:assert/strict';
import { chooseDueOrNew } from './lib/practice-start.mjs';

export const knownDefects = {};

/** niña marked as Learning, and its only card, at `step` as records keep it (0: pick or remember the definition, 2: remember the word). */
async function cardOfNina(ctx, step) {
  const page = await ctx.newPage({ formTables: 'real', newReaderDefaults: true });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanishGoes);
  await page.waitFor(() => performance.getEntriesByName('hilight forms es', 'measure').length > 0, { timeout: 15_000, message: 'the Spanish table in use' });
  await page.markWord('niña');
  await page.waitFor(() => window.__e2e.levelsOf('niños')[0] === '1', { message: 'niños is Learning with niña' });
  await page.evaluate((record) => window.__e2e.givePractice({ es: { niño: record } }), { box: 1, due: 0, step, level: 1 });
  await page.openPlace('Practice');
  await page.waitFor(() => document.querySelector('.practice-content:is([open], .practice-column) .practice-sources'), { message: 'the start screen' });
  await chooseDueOrNew(page);
  await page.clickButton('Start with 1 word', { within: '.practice' });
  return page;
}

const textOf = (selector) => document.querySelector(`.practice-card ${selector}`)?.textContent ?? null;

export async function phoneAsksNinaAsGirl(ctx) {
  const page = await cardOfNina(ctx, 1);
  await page.waitFor(() => document.querySelector('.practice-card .practice-word'), { timeout: 15_000, message: 'the card' });
  await page.clickButton('Show the definition', { within: '.practice' });
  await page.waitFor(() => document.querySelector('.practice-card .practice-def-main'), { message: 'the definition' });
  assert.equal(await page.evaluate(() => document.querySelector('.practice-word').firstElementChild.textContent), 'niña');
  assert.equal(await page.evaluate(textOf, '.practice-defs'), 'girl');
}

export async function phoneAsksForNinaByGirl(ctx) {
  const page = await cardOfNina(ctx, 2);
  await page.waitFor(() => document.querySelector('.practice-card .practice-meaning:not(.hl-placeholder)'), { timeout: 15_000, message: 'the card' });
  assert.equal(await page.evaluate(textOf, '.practice-meaning'), 'girl');
  await page.clickButton('Show the word', { within: '.practice' });
  await page.waitFor(() => document.querySelector('.practice-card .practice-sentence .practice-mark'), { message: 'the word in its sentence' });
  assert.equal(await page.evaluate(textOf, '.practice-sentence .practice-mark'), 'niña');
}
