/**
 * Things opened while reading lie low over the page (guidelines round, GR1 to GR3): Contents and Sort rise only as
 * high as what they hold, with a handle, the page in view above them; pulled up from the handle they take the full
 * height, and a swipe down brings them back to their own height before it closes them.
 */
import assert from 'node:assert/strict';

export const knownDefects = {};

async function openSpanish(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  await page.waitFor(() => !window.__e2e.busy() && window.__e2e.words().length > 0, { message: 'the book' });
  return page;
}

const box = (page, selector) => page.evaluate((s) => window.__e2e.rect(document.querySelector(s)), selector);
const headBottom = (page) => page.evaluate(() => document.querySelector('.running-head')?.getBoundingClientRect().bottom ?? 0);

/** A finger on the element's centre moves `dy` up (negative) or down, in a few steps, then lets go. */
async function drag(page, selector, dy) {
  const r = await box(page, selector);
  const { x, y } = r;
  await page.touch('touchStart', [{ x, y }]);
  for (let i = 1; i <= 6; i++) await page.touch('touchMove', [{ x, y: y + (dy * i) / 6 }]);
  await page.touch('touchEnd', []);
}

export async function contentsIsALowSheetWithNumbersAndPullsUp(ctx) {
  const page = await openSpanish(ctx);
  await page.openPlace('Contents');
  await page.waitFor(() => document.querySelector('#toc-panel.open .toc-link'), { message: 'Contents' });
  await page.settled({ atLeast: 400 });
  const sheet = await box(page, '#toc-panel');
  assert.ok(sheet.top > 300, `Contents sits low, the page in view above it (top at ${Math.round(sheet.top)} px)`);
  assert.ok(await page.evaluate(() => getComputedStyle(document.querySelector('#toc-panel > .frame-handle')).display !== 'none'), 'it has a handle');
  const rows = await page.evaluate(() =>
    [...document.querySelectorAll('#toc-panel .toc-link')].map((b) => ({ number: b.querySelector('.toc-number')?.textContent, current: b.getAttribute('aria-current') === 'true', go: b.querySelector('.row-go') !== null })),
  );
  assert.deepEqual(
    rows.map((r) => r.number),
    ['1', '2', '3'],
    'each chapter has its number',
  );
  assert.ok(rows.every((r) => r.go !== r.current), 'every row ends in › but the one you are in');

  await drag(page, '#toc-panel > .frame-head', -120);
  await page.waitFor(() => document.querySelector('#toc-panel.pulled-up'), { message: 'pulled up' });
  await page.settled({ atLeast: 300 });
  const up = await box(page, '#toc-panel');
  assert.ok(Math.abs(up.top - (await headBottom(page))) <= 2, `pulled up, it starts under the book's name (${Math.round(up.top)} px)`);
  await drag(page, '#toc-panel > .frame-head', 150);
  await page.waitFor(() => !document.querySelector('#toc-panel.pulled-up'), { message: 'back to its own height' });
  assert.ok(await page.evaluate(() => document.querySelector('#toc-panel.open') !== null), 'the first swipe down does not close it');
  await page.close();
}

export async function sortIsALowSheetWithUndoAboveAndIgnoreBesideClose(ctx) {
  const page = await openSpanish(ctx);
  await page.openPlace('Sort words');
  await page.waitFor(() => document.querySelector('.sort')?.innerText.includes('Which words'), { message: 'the start screen' });
  await page.settled({ atLeast: 400 });
  assert.ok((await box(page, 'dialog.practice-content')).top > 250, 'the start lies low over the page');
  // The main button is in the bottom band, right above Close (GR2).
  const [begin, close] = await page.evaluate(() => ['.sort-begin', '.frame-last .frame-close'].map((s) => window.__e2e.rect(document.querySelector(s))));
  assert.ok(close.top - begin.bottom <= 24, `Sort N words sits right above Close (${Math.round(close.top - begin.bottom)} px apart)`);

  await page.clickButton('Sort ', { partial: true });
  await page.waitFor(() => document.querySelector('.sort-card:not(.under)'), { message: 'the first card' });
  // Undo at the end of the title row, gone (its room kept) until there is something to undo; Ignore beside Close.
  assert.ok(await page.evaluate(() => { const u = document.querySelector('.frame-head .sort-undo'); return u?.hidden === true && getComputedStyle(u).visibility === 'hidden' && u.getBoundingClientRect().width > 0; }), 'Undo gone but keeping its room in the title row');
  assert.ok(await page.evaluate(() => document.querySelector('.frame-last')?.innerText.includes('Ignore')), 'Ignore beside Close');
  const text = await page.evaluate(() => document.querySelector('dialog.practice-content').innerText);
  assert.doesNotMatch(text, /Swipe right if you know it/, 'no instruction: the card shows which way it goes');
  // The card is as tall as what it holds: no empty half under the sentence (finding 35).
  const [card, sentence] = await page.evaluate(() => ['.sort-card:not(.under)', '.sort-card:not(.under) .sort-sentence'].map((s) => window.__e2e.rect(document.querySelector(s))));
  assert.ok(card.bottom - sentence.bottom < 40, `the card ends under its sentence (${Math.round(card.bottom - sentence.bottom)} px)`);
  const first = await page.evaluate(() => document.querySelector('.sort-card:not(.under) .sort-word').textContent);
  await page.clickButton('Know it');
  await page.waitFor((w) => document.querySelector('.frame-head .sort-undo')?.firstChild?.textContent.trim() === `Undo ${w}`, { message: 'Undo names the word' }, first);
  // Ignore from the bottom band answers the card, as its key does.
  const second = await page.evaluate(() => document.querySelector('.sort-card:not(.under) .sort-word').textContent);
  await page.clickButton('Ignore', { within: '.frame-last' });
  await page.waitFor((w) => document.querySelector('.sort-undo')?.title === `${w}: Ignore` || document.querySelector('.sort-undo')?.title?.startsWith(`${w}: `), { message: 'Ignore answered' }, second);

  await drag(page, 'dialog.practice-content > .frame-head', -120);
  await page.waitFor(() => document.querySelector('dialog.practice-content.pulled-up'), { message: 'pulled up' });
  await page.settled({ atLeast: 300 });
  assert.ok((await box(page, 'dialog.practice-content')).top < 80, 'pulled up, it takes the full height');
  await page.close();
}
