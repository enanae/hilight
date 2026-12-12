/**
 * A Norwegian novel in today's spelling (12 Dec, story N7): sto, var, gjorde and fant are listed as stå, være, gjøre
 * and finne, not as rare Nynorsk words of their own; hans as itself, not han; and the name Rakel is not read as an
 * older spelling of "rakkel" (the reforms' letter changes are tried only in a book in older spelling).
 * MODERN_SHOTS=dir saves a picture, in dark mode.
 */
import assert from 'node:assert/strict';

export const knownDefects = {};

export async function aModernNovelIsListedUnderItsOwnWords(ctx) {
  const page = await ctx.newPage({ formTables: 'real' });
  await page.goto(ctx.appUrl);
  await page.evaluate(() => localStorage.setItem('hilight-theme', 'dark'));
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.norwegianModern);
  await page.settled({ atLeast: 300 });
  await page.openPlace('Vocabulary');
  await page.waitFor(() => document.querySelector('#vocab-panel.open .vt-none-marked'), { message: 'the list with no word marked yet' });
  await page.clickButton('Unknown', { within: '#vocab-panel .vt-level-row', partial: true });
  await page.waitFor(() => document.querySelector('#vocab-panel.open .vb-row-btn'), { message: 'the list' });
  await page.settled({ atLeast: 800 });
  if (process.env.MODERN_SHOTS) await page.screenshot(`${process.env.MODERN_SHOTS}/modern-list.png`);
  const keys = await page.evaluate(() => [...document.querySelectorAll('#vocab-panel .vb-row')].map((row) => row.getAttribute('data-key')));
  for (const word of ['stå', 'være', 'gjøre', 'finne', 'hans']) assert.ok(keys.includes(word), `${word} in the list (${keys})`);
  for (const word of ['sto', 'var', 'gjorde', 'fant', 'rakkel']) assert.ok(!keys.includes(word), `${word} not in the list as a word of its own (${keys})`);
  await page.close();
}
