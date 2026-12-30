/**
 * The word on Sort's card is in sight with large text on a small phone, on the first card and after an answer.
 * From the nightly red team, 30 Dec 2026: with text at 175 to 200 % on 320 x 568, and in part at 200 % on 375 x 667,
 * the line for the last word and the buttons left the card no room, and the word asked about could not be seen.
 */
import assert from 'node:assert/strict';

export const knownDefects = {};

const SIZES = [
  { width: 320, height: 568, text: 175 },
  { width: 320, height: 568, text: 200 },
  { width: 375, height: 667, text: 200 },
];

async function openSortWithText(ctx, { text, ...size }) {
  const page = await ctx.newPage(size);
  const source = `document.addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = 'html { font-size: ${text}% !important; }'; document.head.append(s); });`;
  await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await page.openPlace('Sort words');
  await page.waitFor(() => window.__e2e.button('Sort 20 words', '.sort', true), { message: 'the start screen' });
  await page.clickButton('Sort 20 words', { partial: true, reveal: true });
  await page.waitFor(() => document.querySelector('.sort-card'), { message: 'the first card' });
  await page.settled({ atLeast: 500 });
  return page;
}

/** How much of the card's word is above the buttons, from 0 to 1. */
const shareInSight = (page) =>
  page.evaluate(() => {
    const word = document.querySelector('.sort-card:not(.under) .sort-word').getBoundingClientRect();
    const body = document.querySelector('.sort-body').getBoundingClientRect();
    const buttons = document.querySelector('.sort-band').getBoundingClientRect();
    const bottom = Math.min(word.bottom, body.bottom, buttons.top);
    return Math.max(0, bottom - Math.max(word.top, body.top)) / word.height;
  });

export async function theWordIsInSightWithLargeText(ctx) {
  for (const size of SIZES) {
    const page = await openSortWithText(ctx, size);
    const where = `${size.width} x ${size.height}, text ${size.text} %`;
    assert.equal(await shareInSight(page), 1, `${where}: the first word`);
    await page.clickButton('Known', { within: '.sort-band' });
    await page.settled({ atLeast: 700 });
    assert.equal(await shareInSight(page), 1, `${where}: the word after an answer`);
    await page.close();
  }
}
