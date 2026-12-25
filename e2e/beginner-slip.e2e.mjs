/** Someone new is told that many underlined words are normal at the start. */
import assert from 'node:assert/strict';

export const knownDefects = {};

/** A page of the given size with the test book open and no tips. */
async function openBook(ctx, size) {
  const page = await ctx.newPage(size);
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  return page;
}

/**
 * A reader with few words in the language who has looked up a word is told once that so many underlined words is normal
 * (study D2-B), as a notice in the page's message place with × only (no button of its own); × puts it away and it
 * does not come back.
 */
export async function aBeginnerIsToldTheUnderlinesAreNormal(ctx) {
  const page = await openBook(ctx, { beginnerSlip: true });
  const slipText = () => page.evaluate(() => [...document.querySelectorAll('.message-line')].map((s) => s.textContent).join(' '));
  assert.doesNotMatch(await slipText(), /Lots of underlined words/, 'not before a word is looked up');
  const word = await page.evaluate(() => window.__e2e.rect(window.__e2e.words().find((s) => window.__e2e.inView(s))));
  await page.click(word.x, word.y);
  await page.waitFor(() => window.__e2e.popup() !== null, { message: 'the word panel' });
  await page.key('Escape');
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'the word panel closed' });
  await page.waitFor(() => [...document.querySelectorAll('.message-line')].some((s) => s.textContent.includes('Lots of underlined words')), { message: 'the slip after the first word' });
  const buttons = await page.evaluate(() => [...[...document.querySelectorAll('.message-line')].find((s) => s.textContent.includes('Lots of underlined')).querySelectorAll('button')].map((b) => b.getAttribute('aria-label') ?? b.textContent.trim()));
  assert.equal(buttons.length, 1, `× only: ${JSON.stringify(buttons)}`);
  await page.evaluate(() => [...document.querySelectorAll('.message-line')].find((s) => s.textContent.includes('Lots of underlined')).querySelector('button').click());
  await page.waitFor(() => ![...document.querySelectorAll('.message-line')].some((s) => s.textContent.includes('Lots of underlined')), { message: 'put away' });
  assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('hilight-beginner-slip-shown'))), ['es']);
}
