/**
 * Things opened while reading lie low over the page (guidelines round, GR1 to GR3): Contents and Sort rise only as
 * high as what they hold (Sort's cards have one height, sort-still.e2e.mjs), with a handle, the page in view above them; pulled up from the handle they become a page
 * that covers the screen, with no handle, and a swipe down brings them back to their own height before it closes them.
 * A sheet is never in between (Ane, 15 Dec: "how come it's not either a low card or a full page?"): low, it is at most
 * three quarters of the screen, also with a long Contents in the Home Screen app.
 */
import assert from 'node:assert/strict';
import { openFullReader, openPlace } from './lib/full-reader.mjs';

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
  assert.ok(up.top <= 1, `pulled up, it is a page that covers the screen (top at ${Math.round(up.top)} px)`);
  assert.ok(await page.evaluate(() => getComputedStyle(document.querySelector('#toc-panel > .frame-handle')).display === 'none'), 'a page has no handle');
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
  const first = await page.evaluate(() => document.querySelector('.sort-card:not(.under) .sort-word').textContent);
  await page.clickButton('Known', { within: '.sort-band, .sort-beside' });
  await page.waitFor((w) => document.querySelector('.frame-head .sort-undo')?.firstChild?.textContent.trim() === `Undo ${w}`, { message: 'Undo names the word' }, first);
  // The card has room for a short definition, a long sentence and its translation, and no more than that. (The first
  // card is taller by the line for the last word, which is not there yet, so that the levels stay where they are.)
  await page.settled({ atLeast: 400 });
  const card = await box(page, '.sort-card:not(.under)');
  assert.ok(card.height <= 300, `the card is ${Math.round(card.height)} px tall`);
  // Ignore from the bottom band answers the card, as its key does.
  const second = await page.evaluate(() => document.querySelector('.sort-card:not(.under) .sort-word').textContent);
  await page.clickButton('Ignore', { within: '.frame-last' });
  await page.waitFor((w) => document.querySelector('.sort-undo')?.title === `${w}: Ignore` || document.querySelector('.sort-undo')?.title?.startsWith(`${w}: `), { message: 'Ignore answered' }, second);

  await drag(page, 'dialog.practice-content > .frame-head', -120);
  await page.waitFor(() => document.querySelector('dialog.practice-content.pulled-up'), { message: 'pulled up' });
  await page.settled({ atLeast: 300 });
  assert.ok((await box(page, 'dialog.practice-content')).top <= 1, 'pulled up, it is a page that covers the screen');
  await page.close();
}

/** A long Contents in the app opened from the iPhone's Home Screen, where iOS blurs the top 24 px (--top-blur). */
export async function aLongContentsIsALowSheetOrAPageNeverInBetween(ctx) {
  const page = await openFullReader(ctx, { width: 393, height: 852 });
  await page.evaluate(() => {
    const style = document.createElement('style');
    style.textContent = ':root { --top-blur: 24px !important; }';
    document.head.append(style);
  });
  await openPlace(page, 'Contents', '#toc-panel.open');
  await page.settled({ atLeast: 600 });
  const low = await box(page, '#toc-panel');
  const screen = await page.evaluate(() => innerHeight);
  assert.ok(low.height <= screen * 0.75 + 1, `low, the sheet is at most three quarters of the screen (${Math.round(low.height)} of ${screen} px)`);
  assert.ok(low.top - (await headBottom(page)) >= 150, `the page stays clearly in view above it, not a sliver (${Math.round(low.top - (await headBottom(page)))} px)`);
  // The chapter you are in is in the middle of the list, the chapters read above it, the next ones below.
  const [list, here] = await page.evaluate(() => ['#toc-panel .toc-list', '#toc-panel .toc-entry.here > .toc-row'].map((s) => window.__e2e.rect(document.querySelector(s))));
  assert.ok(here.top >= list.top && here.bottom <= list.bottom, 'the chapter you are in is wholly in view');
  assert.ok(Math.abs(here.y - list.y) < list.height / 4, `in the middle of the list (${Math.round(here.y - list.y)} px off)`);

  await drag(page, '#toc-panel > .frame-head', -120);
  await page.waitFor(() => document.querySelector('#toc-panel.pulled-up'), { message: 'pulled up' });
  await page.settled({ atLeast: 300 });
  const up = await box(page, '#toc-panel');
  assert.ok(up.top <= 1 && up.bottom >= screen - 1, `pulled up, it covers the screen (${Math.round(up.top)} to ${Math.round(up.bottom)} px)`);
  await drag(page, '#toc-panel > .frame-head', 150);
  await page.waitFor(() => !document.querySelector('#toc-panel.pulled-up'), { message: 'a swipe down from the title brings it back to its own height' });
  await page.close();
}

/** Chapters read keep their pages beside their tick, and the book says how many of its pages are read (Ane, 15 Dec). */
export async function contentsCountsThePagesRead(ctx) {
  const page = await openFullReader(ctx, { width: 393, height: 852 });
  await openPlace(page, 'Contents', '#toc-panel.open');
  await page.settled({ atLeast: 600 });
  const rows = await page.evaluate(() =>
    [...document.querySelectorAll('#toc-panel .toc-entry')].map((e) => ({
      read: e.classList.contains('read'),
      here: e.classList.contains('here'),
      parent: e.querySelector(':scope > ul') !== null,
      pages: e.querySelector(':scope > .toc-row .toc-pages')?.textContent.trim() ?? '',
      note: e.querySelector(':scope > .toc-row .toc-note')?.textContent.trim() ?? '',
    })),
  );
  const count = (text) => Number(text.match(/^([\d,]+) pages?/)?.[1].replace(/,/g, '') ?? NaN);
  const read = rows.filter((r) => r.read && !r.parent);
  assert.ok(read.length > 0, 'the reader has chapters read');
  assert.ok(read.every((r) => count(r.pages) > 0), `every chapter read shows its pages: ${read.map((r) => r.pages).join(', ')}`);
  const here = rows.find((r) => r.here);
  const book = rows.find((r) => r.parent);
  const [, done, all] = book.note.match(/^([\d,]+) of ([\d,]+) pages read$/) ?? [];
  assert.ok(done, `the book says how many of its pages are read: "${book.note}"`);
  const sumRead = read.reduce((sum, r) => sum + count(r.pages), 0);
  const pagesRead = Number(done.replace(/,/g, ''));
  // The chapters read and the pages before the place in the chapter you are in (whose length the row does not show).
  assert.ok(pagesRead > sumRead, `the pages read are more than the chapters read alone hold, the place being past the chapter's start (${pagesRead} against ${sumRead})`);
  assert.ok(Number(all.replace(/,/g, '')) >= pagesRead, 'no more pages read than the book has');
  await page.close();
}
