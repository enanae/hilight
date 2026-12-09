/**
 * Two editions of one book (R22, graham-1 and graham-2): the same title and author, but the newer file has a foreword
 * and its chapters renamed and split, so a section number means another chapter in each. Each copy keeps its own
 * place; the newer one, opened for the first time, opens at the same sentence as the older one and says why; the start
 * page tells the two copies apart; and History opens the book at a session's line (graham-6).
 */
import assert from 'node:assert/strict';
import { answerSetup } from './lib/before-reading.mjs';

export const knownDefects = {};
export const timeouts = { eachEditionKeepsItsPlace: 120_000 };

/** The first few words on screen, as the reader sees them. */
const wordsAtTop = (page) =>
  page.evaluate(() => {
    const h = window.__e2e;
    const words = h.words();
    const first = words.indexOf(h.firstVisible());
    return words.slice(first, first + 5).map((s) => s.textContent).join(' ');
  });

/**
 * How far down the screen the paragraph starting with `start` begins, as a share of the page's height (0 at its top);
 * null when it is not on screen. A place restored near the book's end can sit a few lines down: the page ends there.
 */
const paragraphDown = (page, start) =>
  page.evaluate((text) => {
    const h = window.__e2e;
    const word = h.words().find((s) => s.closest('p')?.textContent.startsWith(text));
    if (!word || !h.inView(word)) return null;
    const box = h.scroller().getBoundingClientRect();
    return (word.getBoundingClientRect().top - box.top) / box.height;
  }, start);

/** Whether the paragraph starting with `start` is in the top third of the screen. */
async function atTop(page, start) {
  const down = await paragraphDown(page, start);
  return down !== null && down < 0.34;
}

/** The places kept for each edition of the book. */
const keptPlaces = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('hilight-book-positions') ?? '[]').filter((e) => e.book.startsWith('El reloj de la montaña')));

/** Open a book file; the setup page of a first book is answered. */
async function open(page, path) {
  await page.setInputFiles('input[type="file"][accept*=".epub"]', [path]);
  await page.waitFor(() => (window.__e2e.words().length > 0 && !window.__e2e.busy()) || document.querySelector('dialog.before-page[open]'), { timeout: 15_000, message: 'the book or its setup page' });
  if (await page.evaluate(() => document.querySelector('dialog.before-page[open]') !== null)) await answerSetup(page, 'I know some');
  await page.waitForBook();
  await page.settled({ atLeast: 400 });
}

/** Scroll the page so that the paragraph starting with `start` is at the top, and wait for the place to be kept. */
async function scrollToParagraph(page, start) {
  await page.evaluate((text) => {
    const h = window.__e2e;
    const word = h.words().find((s) => s.closest('p')?.textContent.startsWith(text));
    if (!word) throw new Error(`no paragraph starting ${text}`);
    const s = h.scroller();
    s.scrollTop += word.getBoundingClientRect().top - s.getBoundingClientRect().top;
  }, start);
  await page.settled({ atLeast: 400 });
  // The place is kept a second after scrolling ends.
  await new Promise((resolve) => setTimeout(resolve, 1500));
}

export async function eachEditionKeepsItsPlace(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('input[type="file"][accept*=".epub"]'), { message: 'the start page' });

  // The first edition: chapter three is in its second file (section 1). Graham stops at "Las paredes de piedra".
  await open(page, ctx.books.spanish);
  await page.goToChapter('La montaña');
  await page.waitFor(() => !window.__e2e.busy() && window.__e2e.words().some((s) => s.textContent === 'paredes'), { message: 'chapter three' });
  await page.settled({ atLeast: 400 });
  await scrollToParagraph(page, 'Las paredes de piedra');
  const oldTop = await wordsAtTop(page);
  assert.match(oldTop, /^Las paredes de piedra/, `the first edition is at Graham's line (${oldTop})`);
  const [oldPlace] = await keptPlaces(page);
  assert.equal(oldPlace.sectionIndex, 1);
  assert.ok(oldPlace.edition && oldPlace.sentence?.startsWith('Las paredes de piedra'), `the place keeps its edition and its text: ${JSON.stringify(oldPlace)}`);

  // The newer edition opens at the same sentence, in its own fourth file, not in its section 1 (chapter one).
  await open(page, ctx.books.spanishRevised);
  assert.ok(await atTop(page, 'Las paredes de piedra'), `the newer edition opens at the same sentence (${await wordsAtTop(page)})`);
  const said = await page.evaluate(() => document.body.textContent);
  assert.ok(said.includes('Opened where you were in your other copy of El reloj de la montaña.'), 'it says it opened at the place from the other copy');
  assert.ok(said.includes('This file is a different edition of the book.'), 'and that this is another edition');

  // Reading on in the newer edition leaves the first edition's place as it was.
  await scrollToParagraph(page, 'Tomás sacó de la caja');
  const places = await keptPlaces(page);
  assert.equal(places.length, 2, `a place for each edition: ${JSON.stringify(places)}`);
  assert.equal(places.find((p) => p.edition === oldPlace.edition)?.sectionIndex, 1, 'the first edition still has its place in its section 1');
  assert.equal(places.find((p) => p.edition !== oldPlace.edition)?.sectionIndex, 3, 'the newer edition has its place in its section 3');

  // Graham-2: the start page lists both copies, each with its file's name, and the switcher outlines the one open.
  await page.evaluate(() => document.querySelector('#btn-shelf').click());
  await page.waitFor(() => document.querySelector('#shelf .shelf-tile.current') || null, { message: 'the book switcher' });
  const tiles = await page.evaluate(() => [...document.querySelectorAll('#shelf .shelf-tile')].map((t) => ({ text: t.textContent, current: t.classList.contains('current') })));
  const copies = tiles.filter((t) => t.text.includes('spanish'));
  assert.equal(copies.length, 2, `the switcher shows both copies: ${JSON.stringify(tiles)}`);
  assert.ok(copies.find((t) => t.current)?.text.includes('spanishRevised'), 'the copy open is the one outlined');
  await page.clickButton('Start page', { within: '#shelf' });
  await page.waitFor(() => document.querySelectorAll('.start-recent-book').length === 2 || null, { message: 'two rows on the start page' });
  const rows = await page.evaluate(() => [...document.querySelectorAll('.start-recent-book')].map((r) => r.querySelector('.start-book-copy')?.textContent ?? ''));
  assert.deepEqual(rows.sort(), ['spanish', 'spanishRevised'], 'each row names its file');

  // The first edition opens at its own place again, and the newer one at its own.
  await open(page, ctx.books.spanish);
  assert.ok(await atTop(page, 'Las paredes de piedra'), `the first edition opens at its own place (${await wordsAtTop(page)})`);
  await open(page, ctx.books.spanishRevised);
  assert.ok(await atTop(page, 'Tomás sacó de la caja'), `the newer edition opens at its own place (${await wordsAtTop(page)})`);
}

/** Graham-6: a session's line in History opens the book there, keeping the place left. */
export async function historyOpensTheBookAtALine(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('input[type="file"][accept*=".epub"]'), { message: 'the start page' });
  await open(page, ctx.books.spanish);
  await page.goToChapter('La montaña');
  await page.waitFor(() => !window.__e2e.busy() && window.__e2e.words().some((s) => s.textContent === 'paredes'), { message: 'chapter three' });
  await page.settled({ atLeast: 400 });
  await scrollToParagraph(page, 'Tomás sacó de la caja');
  // The session notes its line every few seconds.
  await new Promise((resolve) => setTimeout(resolve, 5500));
  await page.evaluate(() => {
    const s = window.__e2e.scroller();
    s.scrollTop = 0;
  });
  await page.settled({ atLeast: 400 });
  assert.doesNotMatch(await wordsAtTop(page), /^Tomás sacó/, 'the reader has moved away from the line');

  await page.openPlace('History');
  await page.waitFor(() => document.querySelector('.diary-entry-head') || null, { message: 'a session in History' });
  await page.evaluate(() => document.querySelector('.diary-entry-head').click());
  await page.waitFor(() => document.querySelector('.diary-open-line') || null, { message: 'Open in book under the line' });
  const line = await page.evaluate(() => document.querySelector('.diary-open-line').previousElementSibling.textContent);
  await page.evaluate(() => document.querySelector('.diary-open-line').click());
  await page.waitFor(() => !document.querySelector('dialog[open].diary-content, dialog[open] .diary') && !window.__e2e.busy(), { message: 'History closed and the book shown' });
  await page.settled({ atLeast: 600 });
  const top = await wordsAtTop(page);
  const lineStart = line.trim().split(/\s+/).slice(0, 3).join(' ');
  assert.ok(top.startsWith(lineStart), `the book shows the line (${top}; the line: ${line})`);
}
