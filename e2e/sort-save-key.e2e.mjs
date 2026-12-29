/** The key's chip on Sort's black button on a computer is drawn in the button's own text colour, so that it can be read. */
import assert from 'node:assert/strict';

export const knownDefects = {};

const DESKTOP = { width: 1280, height: 800, mobile: false };

async function openSpanish(ctx, size) {
  const page = await ctx.newPage(size);
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  await page.waitFor(() => !window.__e2e.busy() && window.__e2e.words().length > 0, { message: 'the book' });
  return page;
}

export async function desktopKeyChipOnTheBlackButtonIsReadable(ctx) {
  const page = await openSpanish(ctx, DESKTOP);
  await page.openPlace('Sort words');
  await page.waitFor(() => document.querySelector('.sort')?.innerText.includes('Which words'), { message: 'the start screen' });
  // A round of the most common words ends with "Start reading" in black.
  await page.clickButton('Most common in this book', { partial: true });
  await page.key('Enter');
  await page.waitFor(() => document.querySelector('.sort')?.innerText.includes('Show the definition'), { message: 'the first card' });
  for (let i = 0; i < 20; i++) await page.key('ArrowRight');
  await page.waitFor(() => document.querySelector('.sort-start-reading'), { message: 'the end of the round' });
  const chips = await page.evaluate(() =>
    // Its colours, whether or not this Chrome counts as having a mouse (the chip shows only with one).
    [...document.querySelectorAll('.sort .btn-primary .key-chip')].map((chip) => ({ chip: getComputedStyle(chip).color, button: getComputedStyle(chip.closest('.btn-primary')).color, text: chip.textContent })),
  );
  assert.ok(chips.length > 0, 'a key chip on the main button');
  for (const c of chips) assert.equal(c.chip, c.button, `the "${c.text}" chip is in the button's own text colour`);
  await page.close();
}
