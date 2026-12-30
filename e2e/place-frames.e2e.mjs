/**
 * Launch checklist F6: every place (Contents, Vocabulary, Settings, Help, Practice, Sort) shows its frame at once,
 * also while its code downloads, and its content arrives without moving it. On a first visit the code of each place is
 * fetched when it is first opened; here that file is held back until the frame has been looked at, as on a slow
 * connection, and then let through. The frame must show while the file is held, and the place must keep its top
 * edge and height when its content takes the frame's place.
 *
 * 20 Dec 2026: Contents and Vocabulary showed nothing for 1.4 to 2 s after the tap on a slowed phone (waits.e2e.mjs,
 * phone 6c and 6f), since their parts had no frame (lazy.tsx).
 */
import assert from 'node:assert/strict';
import { frames } from './lib/drawn-frames.mjs';

export const knownDefects = {};

const PHONE = { width: 375, height: 812, mobile: true };
const LAPTOP = { width: 1280, height: 800 };

/** Each place: the code file held back, the button that opens it, the element that is its frame, and when it is whole. */
const PLACES = {
  contents: { file: '/assets/TocPanel-', button: 'Contents', frame: '#toc-panel.open', done: '#toc-panel.open .toc-entry' },
  vocabulary: { file: '/assets/VocabPanel-', button: 'Vocabulary', frame: '#vocab-panel.open', done: '#vocab-panel.open .vocab-list > *' },
  settings: { file: '/assets/SettingsBook-', button: 'Settings', frame: 'dialog[open]', done: 'dialog[open] [role="tab"]' },
  help: { file: '/assets/HelpModal-', button: 'Help', frame: 'dialog[open]', done: 'dialog[open]:not(.modal-frame)' },
  practice: { file: '/assets/PracticeView-', button: 'Practice', frame: 'dialog[open], #practice-column[open], .practice-content', done: '.practice-content :is(button, a, input):not(.modal-frame-body *)' },
  sort: { file: '/assets/SortView-', button: 'Sort words', frame: 'dialog[open], .sort-column[open]', done: '.practice-content .sort' },
};

/** The place's top edge and height, in px, or null when it is not on the screen. */
function placeBox(page, selector) {
  return page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const box = el.getBoundingClientRect();
    return { top: Math.round(box.top), height: Math.round(box.height) };
  }, selector);
}

async function framedWhileItsCodeIsHeld(ctx, size, key) {
  const place = PLACES[key];
  const page = await ctx.newPage(size);
  const release = page.holdRequests(place.file);
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await page.settled({ atLeast: 500 });
  await page.openDesk();
  await page.clickButton(place.button, { within: '#desk' });
  await page.waitFor((sel) => document.querySelector(sel) !== null, { timeout: 2000, message: `${key}: its frame, while its code is still on the way` }, place.frame);
  await page.settled({ atLeast: 600 });
  const framed = await placeBox(page, place.frame);
  // PLACE_FRAMES_SHOTS=<folder>: a picture of each frame and of the place once whole, for a before-and-after check.
  const shots = process.env.PLACE_FRAMES_SHOTS;
  if (shots) await page.screenshot(`${shots}/${size.width}-${key}-1-frame.png`);
  const whole = await page.evaluate((sel) => document.querySelector(sel) !== null, place.done);
  assert.equal(whole, false, `${key}: the code was held back, so the frame shows without the content`);
  release();
  await page.waitFor((sel) => document.querySelector(sel) !== null, { timeout: 15_000, message: `${key}: its content` }, place.done);
  await page.settled({ atLeast: 600 });
  const arrived = await placeBox(page, place.frame);
  if (shots) await page.screenshot(`${shots}/${size.width}-${key}-2-whole.png`);
  ctx.measure(`${size.width}px ${key} | frame top, height -> with content`, `${framed.top}, ${framed.height} -> ${arrived.top}, ${arrived.height}`, 'px');
  return { framed, arrived };
}

/** The frame keeps its place: same top edge and height, give or take 2 px. */
function keptItsPlace(key, { framed, arrived }) {
  assert.ok(Math.abs(framed.top - arrived.top) <= 2 && Math.abs(framed.height - arrived.height) <= 2, `${key}: the content took the frame's place without moving it (${JSON.stringify({ framed, arrived })})`);
}

export async function phoneContentsShowsItsFrameAsItsLowSheet(ctx) {
  const { framed, arrived } = await framedWhileItsCodeIsHeld(ctx, PHONE, 'contents');
  assert.ok(Math.abs(framed.top + framed.height - (arrived.top + arrived.height)) <= 2, 'contents: the sheet keeps its bottom edge');
  // Sized to the chapters: the test book's few chapters make a sheet about as tall as the frame.
  assert.ok(Math.abs(framed.top - arrived.top) <= 24, `contents: the sheet's top edge hardly moves as the chapters arrive (${framed.top} -> ${arrived.top})`);
}
export async function phoneVocabularyShowsItsFrameAndKeepsItsPlace(ctx) {
  keptItsPlace('vocabulary', await framedWhileItsCodeIsHeld(ctx, PHONE, 'vocabulary'));
}
export async function phoneSettingsShowsItsFrameAndKeepsItsPlace(ctx) {
  keptItsPlace('settings', await framedWhileItsCodeIsHeld(ctx, PHONE, 'settings'));
}
export async function phoneHelpShowsItsFrameAndKeepsItsPlace(ctx) {
  keptItsPlace('help', await framedWhileItsCodeIsHeld(ctx, PHONE, 'help'));
}
export async function phoneSortShowsItsFrameAsItsLowSheet(ctx) {
  const { framed, arrived } = await framedWhileItsCodeIsHeld(ctx, PHONE, 'sort');
  // A low sheet sized to what it holds: the frame is low too, and only its top edge may move as the card arrives.
  assert.ok(framed.top > PHONE.height / 3, `sort: the frame is a low sheet, not a whole page (${JSON.stringify(framed)})`);
  assert.ok(Math.abs(framed.top + framed.height - (arrived.top + arrived.height)) <= 2, 'sort: the sheet keeps its bottom edge');
  assert.ok(Math.abs(framed.top - arrived.top) <= 24, `sort: the sheet's top edge hardly moves as the card arrives (${framed.top} -> ${arrived.top})`);
}
export async function phonePracticeIsNeverGoneWhileItsCodeComes(ctx) {
  const { file, button, frame, done } = PLACES.practice;
  const page = await ctx.newPage(PHONE);
  await page.setReducedMotion(false);
  const release = page.holdRequests(file);
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await page.markWord('casa');
  await page.key('Escape');
  await page.settled({ atLeast: 500 });
  await page.openDesk();
  await page.clickButton(button, { within: '#desk' });
  await page.waitFor((sel) => document.querySelector(sel) !== null, { timeout: 2000, message: 'its frame' }, frame);
  await page.settled({ atLeast: 600 });
  const look = `() => { const place = document.querySelector('.practice-content:not(.leaving)'); return place !== null && getComputedStyle(place).opacity === '1' && Math.round(place.querySelector('.frame-body').getBoundingClientRect().top); }`;
  const { seen } = await frames(page, look, async () => {
    release();
    await page.waitFor((sel) => document.querySelector(sel) !== null, { timeout: 15_000, message: 'its content' }, done);
  });
  assert.equal(new Set(seen).size, 1, `Practice stays where its frame was (${[...new Set(seen)]})`);
}
export async function laptopSortShowsItsFrameAndKeepsItsPlace(ctx) {
  keptItsPlace('sort', await framedWhileItsCodeIsHeld(ctx, LAPTOP, 'sort'));
}
export async function laptopPracticeShowsItsFrameAndKeepsItsPlace(ctx) {
  keptItsPlace('practice', await framedWhileItsCodeIsHeld(ctx, LAPTOP, 'practice'));
}
export async function laptopVocabularyShowsItsFrameAndKeepsItsPlace(ctx) {
  keptItsPlace('vocabulary', await framedWhileItsCodeIsHeld(ctx, LAPTOP, 'vocabulary'));
}
export async function laptopContentsShowsItsFrameAndKeepsItsPlace(ctx) {
  keptItsPlace('contents', await framedWhileItsCodeIsHeld(ctx, LAPTOP, 'contents'));
}

/** On a computer with no book open a place's own buttons stay on its page, as beside a book: only a phone puts one beside Close. */
export async function laptopWithoutABookKeepsAPlacesButtonOnItsPage(ctx) {
  const page = await ctx.newPage(LAPTOP);
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await page.markWord('casa');
  await page.key('Escape');
  await page.openDesk();
  await page.clickButton('Home', { within: '#desk' });
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'Home' });
  await page.clickButton('Choose words to practise', { within: '#upload-area', reveal: true });
  await page.waitFor(() => window.__e2e.button('Choose words to practise', '.modal'), { message: 'Practice open' });
  await page.settled();
  const where = await page.evaluate(() => {
    const button = window.__e2e.button('Choose words to practise', '.modal');
    return { onThePage: button.closest('.frame-body') !== null, last: [...document.querySelectorAll('.modal .frame-last button')].map((b) => b.textContent.trim()) };
  });
  assert.deepEqual(where, { onThePage: true, last: ['Close'] });
  await page.close();
}
