/**
 * A word the book prints only with a capital in mid-sentence, as part of a name, still has its sentence on a practice
 * card (Ane, 10 Dec: apagador's card said "This book has no sentence with this word.", while the book has "el
 * Apagador" in many places). Sentences where a word stands only in a name are taken when there is no other.
 *
 * E2E_SHOTS=<dir> also writes a screenshot there; E2E_THEME=sepia|dark takes it in that colour scheme.
 */
import assert from 'node:assert/strict';
import { join } from 'node:path';

export const startsWithOldSettings = true;

export const knownDefects = {};

const shotsDir = process.env.E2E_SHOTS ?? null;

export async function capitalWordHasItsSentence(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  if (process.env.E2E_THEME) {
    await page.evaluate((theme) => localStorage.setItem('hilight-theme', theme), process.env.E2E_THEME);
    await page.reload();
  }
  await page.openBook(ctx.books.spanishApagador);
  const rect = await page.wordRect('Apagador', 0, { scroll: true });
  assert.ok(rect, '"Apagador" is in the chapter');
  await page.click(rect.x, rect.y);
  await page.waitFor(() => window.__e2e.levelsOf('apagador')[0] === '1', { message: '"Apagador" set to Learning' });
  // At Remember (stored code 1): the card shows the word in its sentence.
  await page.evaluate(() => localStorage.setItem('hilight-practice', JSON.stringify({ es: { apagador: { box: 1, due: 0, step: 1, level: 1 } } })));
  await page.evaluate(() => document.querySelector('#btn-practice')?.click());
  if (!(await page.evaluate(() => document.querySelector('.practice-content')))) await page.key('l');
  await page.waitFor(() => document.querySelector('.practice-content:is([open], .practice-column) .practice-sources'), { message: 'the start screen' });
  await page.clickButton('Words due today', { within: '.practice', partial: true });
  await page.clickButton('Start with 1 word', { within: '.practice' });
  const shown = await page.waitFor(
    () => document.querySelector('.practice-card .practice-sentence')?.textContent ?? document.querySelector('.practice-card .practice-no-sentence')?.textContent ?? null,
    { timeout: 15_000, message: 'the sentence, or why there is none' },
  );
  if (shotsDir) await page.screenshot(join(shotsDir, `${process.env.E2E_THEME ? `${process.env.E2E_THEME}-` : ''}capital-word.png`));
  assert.equal(shown, 'Dumbledore le dejó el Apagador a Ron en su testamento.');
}
