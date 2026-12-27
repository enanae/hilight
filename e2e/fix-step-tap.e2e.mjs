/**
 * A tap on a word in the text shows that word's card, even when its definitions are open (Ane, 14 Dec 2026: 고래고래 and
 * 시였다 opened on the list of corrections of that time, in place of the word's card). Phone size, a new reader's settings.
 */
import assert from 'node:assert/strict';

export const knownDefects = {};

async function tapWord(page, text) {
  const word = await page.wordRect(text);
  await page.click(word.x, word.y);
  await page.waitFor((t) => (window.__e2e.popup()?.textContent ?? '').includes(t) && !/Looking up/.test(window.__e2e.popup().textContent), { message: `the panel of "${text}"` }, text);
  await page.settled({ atLeast: 400 });
}

const onDefinitions = (page) => page.evaluate(() => window.__e2e.popup()?.querySelector('.meanings-view') !== null);

export async function aTapOnTheWordWhoseDefinitionsAreOpenShowsItsCard(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await tapWord(page, 'casa');
  await page.openDefinitions();
  await tapWord(page, 'casa');
  assert.equal(await onDefinitions(page), false, 'the word’s card, not its definitions');
  assert.ok(await page.evaluate(() => window.__e2e.popup().querySelector('.word-panel-low-definitions') !== null), 'the low panel, with its definition');
}
