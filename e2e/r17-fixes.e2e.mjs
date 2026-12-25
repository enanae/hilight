/**
 * Fixes after the fresh whole-app walkthrough R17 (5 Dec 2026): on a phone held sideways a word's card keeps room for
 * the definition.
 */
import assert from 'node:assert/strict';

export const knownDefects = {};

const LANDSCAPE = { width: 667, height: 375, mobile: true };

/** A page of the given size with the test book open and no tips. */
async function openBook(ctx, size) {
  const page = await ctx.newPage(size);
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  return page;
}

export async function landscapeCardKeepsRoomForTheDefinition(ctx) {
  const page = await openBook(ctx, LANDSCAPE);
  // A word low on the screen, where the card had the least room.
  const word = await page.evaluate(() => {
    const spans = window.__e2e.words().filter((s) => window.__e2e.inView(s));
    const low = spans.filter((s) => s.getBoundingClientRect().top > window.innerHeight * 0.55);
    const span = low[0] ?? spans.at(-1);
    return span ? window.__e2e.rect(span) : null;
  });
  assert.ok(word, 'a word low on the screen');
  // The test pages start with taps that change the level: a hold opens the card.
  await page.longPress(word.x, word.y);
  await page.waitFor(() => window.__e2e.popup(), { message: 'the card' });
  await page.settled({ atLeast: 400 });
  const body = await page.evaluate(() => {
    const el = document.querySelector('.hl-popup-body');
    return el ? el.getBoundingClientRect().height : 0;
  });
  // Three lines of the definition at least (about 24 px a line), not the sliver it had between the bars.
  assert.ok(body >= 72, `the definition has room: ${Math.round(body)} px`);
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
