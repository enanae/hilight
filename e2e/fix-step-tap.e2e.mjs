/**
 * A tap on a word in the text shows that word's card, even when its Fix list is open (Ane, 14 Dec 2026: 고래고래 and
 * 시였다 opened on the Fix list, Definition and Word splits, in place of the word's card). Phone size, a new reader's settings.
 */
import assert from 'node:assert/strict';

export const knownDefects = {};

async function tapWord(page, text) {
  const word = await page.wordRect(text);
  await page.click(word.x, word.y);
  await page.waitFor((t) => (window.__e2e.popup()?.textContent ?? '').includes(t) && !/Looking up/.test(window.__e2e.popup().textContent), { message: `the panel of "${text}"` }, text);
  await page.settled({ atLeast: 400 });
}

const onFixList = (page) => page.evaluate(() => window.__e2e.popup()?.querySelector('.fix-tab') !== null);

export async function aTapOnTheWordWhoseFixListIsOpenShowsItsCard(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await tapWord(page, 'casa');
  await page.clickButton('Fix', { within: '.hl-popup' });
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.fix-tab') !== null, { message: 'the Fix list' });
  await tapWord(page, 'casa');
  assert.equal(await onFixList(page), false, 'the word’s card, not its Fix list');
  assert.ok(await page.buttonCenter('Fix', { within: '.hl-popup' }), 'the low panel with its Fix button');
}
