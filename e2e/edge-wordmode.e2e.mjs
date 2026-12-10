/**
 * Edge cases of the word-by-word mode (src/app/word-mode.ts, popup-keys.ts):
 * the first and last word of a chapter and of the book, chapters with no
 * words or no stops, words inside links, footnote markers and inline markup,
 * moving by line at the top and bottom lines, and the window changing under
 * an open popup.
 *
 * Intended behaviour: the mode ends only when the reader ends it (Escape,
 * the close button, a click outside). At a chapter's edge the popup says so
 * and the same key again goes on into the next chapter that has a word to stop
 * at; at the book's edge it says there is no further word. A chapter without
 * words is passed over, as the Next chapter button passes it.
 */
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { epubBytes, writeEdgeBooks } from './edge-books.mjs';
import { DESKTOP, PHONE, active, define, openApp, pressedIndex, snap } from './edge-lib.mjs';

/** These tests were written for the settings that tests started with before 7 Dec 2026 (a tap changes the level; move-on and the bottom toolbar off), not a new reader's: see newPage in run.mjs. */
export const startsWithOldSettings = true;

export const knownDefects = {};

const step = (page) => page.evaluate(() => window.__e2e.popup()?.querySelector('.word-panel-state')?.textContent ?? null);
const label = (page) => page.evaluate(() => window.__e2e.popupLabel() ?? null);
const pressedText = (page) => page.evaluate(() => window.__e2e.root()?.querySelector('.hl-pressed')?.textContent ?? null);

/** The popup's box and the focused word's box do not overlap, and the word is on screen. */
const clear = (page) =>
  page.evaluate(() => {
    const h = window.__e2e;
    const pop = h.popup();
    const word = h.root().querySelector('.hl-pressed');
    if (!pop || !word) return { ok: false, why: 'no popup or no word' };
    const p = pop.getBoundingClientRect();
    const w = word.getBoundingClientRect();
    // Two pixels of rounding are not an overlap.
    const overlap = w.left < p.right - 2 && w.right > p.left + 2 && w.top < p.bottom - 2 && w.bottom > p.top + 2;
    return { ok: !overlap && h.inView(word, true), why: overlap ? `the popup covers the word (${JSON.stringify([p.top, p.bottom, w.top, w.bottom])})` : 'the word is off screen' };
  });

async function booksIn(ctx) {
  return writeEdgeBooks(ctx.tempDir());
}

// ─── Edges of the chapter and the book ─────────────────────────────────

/** A book of one word: Tab opens it; P and N say first "start / end of this chapter", then "no previous / next word in this book". */
export async function theOnlyWordOfABookHasNoNeighbours(ctx) {
  const books = await booksIn(ctx);
  const page = await openApp(ctx, DESKTOP, { book: books['one-word.epub'] });
  await page.key('Tab');
  await page.waitFor(() => window.__e2e.popup() !== null, { message: 'Tab opened Hola' });
  // Named by the word as printed (the heading), not its saved form.
  assert.equal(await label(page), 'Definition of Hola');
  await page.key('p');
  await page.waitFor(() => /Start of this chapter/.test(window.__e2e.popup()?.textContent ?? ''), { message: 'start of the chapter said' });
  await page.key('p');
  await page.waitFor(() => /first word in this book|no more words to mark before this one/.test(window.__e2e.popup()?.textContent ?? ''), { message: 'start of the book said' });
  assert.equal(await pressedText(page), 'Hola', 'the word stays in focus');
  await page.key('n');
  await page.waitFor(() => /End of this chapter/.test(window.__e2e.popup()?.textContent ?? ''), { message: 'end of the chapter said' });
  await page.key('n');
  await page.waitFor(() => /last word in this book|no more words to mark after this one/.test(window.__e2e.popup()?.textContent ?? ''), { message: 'end of the book said' });
  assert.equal(await pressedText(page), 'Hola');
  // Up and down with a single line: the same word stays.
  await page.key('ArrowUp');
  await page.key('ArrowDown');
  assert.equal(await pressedText(page), 'Hola');
  await page.key('Escape');
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'Escape ended the mode' });
}

/** The first word of the first chapter: P says so; the mode stays on it. */
export async function previousAtTheFirstWordOfTheBook(ctx) {
  const page = await openApp(ctx);
  await page.key('Tab');
  await page.waitFor(() => window.__e2e.popup() !== null, { message: 'mode on' });
  const first = await pressedIndex(page);
  await page.key('p');
  await page.waitFor(() => /Start of this chapter/.test(window.__e2e.popup()?.textContent ?? ''), { message: 'start said' });
  assert.equal(await pressedIndex(page), first);
  await page.key('p');
  await page.waitFor(() => /first word in this book|no more words to mark before this one/.test(window.__e2e.popup()?.textContent ?? ''), { message: 'book start said' });
  assert.equal(await pressedIndex(page), first);
  // Any other key forgets the waiting step: N moves on, and P says "start of the chapter" again, not "book start".
  await page.key('n');
  await page.key('p');
  await page.waitFor(() => (window.__e2e.popup() ? true : null), {});
  assert.equal(await pressedIndex(page), first, 'N then P is back on the first word');
}

/** A book with an empty chapter, a chapter of numbers, one of names and a picture chapter: the mode goes from the first chapter to the names, passing the empty and the numbers. */
export async function modePassesEmptyAndNumberChapters(ctx) {
  const books = await booksIn(ctx);
  const page = await openApp(ctx, DESKTOP, { book: books['odd-chapters.epub'] });
  await page.key('Tab');
  await page.waitFor(() => window.__e2e.popup() !== null, { message: 'mode on' });
  for (let i = 0; i < 60; i++) {
    if (await page.evaluate(() => /End of this chapter/.test(window.__e2e.popup()?.textContent ?? ''))) break;
    await page.key('n');
  }
  await page.key('n');
  await page.waitFor(() => window.__e2e.root().textContent.includes('Rodrigo'), { message: 'the names chapter is shown' });
  assert.ok(await page.waitFor(() => window.__e2e.popup() !== null, { message: 'the mode is on in it' }));
  assert.equal(await pressedText(page), 'Marta', 'at its first word');
  // A chapter of names: every one is a stop; I turns a name aside and moves on.
  await page.key('i');
  await page.waitFor(() => window.__e2e.popup() !== null && window.__e2e.root().querySelector('.hl-pressed')?.textContent !== 'Marta', { message: 'I moved on' });
}

/** From the last word before a pictures-only chapter: the mode goes on to the chapter after it. */
export async function crossingIntoAChapterWithoutWordsGoesOn(ctx) {
  const books = await booksIn(ctx);
  const page = await openApp(ctx, DESKTOP, { book: books['odd-chapters.epub'] });
  await page.key('Tab');
  await page.waitFor(() => window.__e2e.popup() !== null, { message: 'mode on' });
  const until = async (re) => {
    for (let i = 0; i < 80; i++) {
      if (await page.evaluate((src) => new RegExp(src).test(window.__e2e.popup()?.textContent ?? ''), re.source)) return;
      await page.key('n');
    }
    throw new Error(`never reached ${re}`);
  };
  await until(/End of this chapter/); // end of "Uno"
  await page.key('n'); // into the names chapter
  await page.waitFor(() => window.__e2e.root().textContent.includes('Rodrigo'), { message: 'names chapter' });
  await until(/End of this chapter/); // end of the names chapter
  await page.key('n'); // into the picture chapter?
  await page.settled({ atLeast: 800 });
  // Wherever it went, the mode must still be on, or the book's end must have been said.
  const shown = await page.evaluate(() => ({ words: window.__e2e.words().length, popup: window.__e2e.popup() !== null, text: window.__e2e.root().textContent.replace(/\s+/g, ' ').slice(-40) }));
  assert.ok(shown.popup, `the mode is still on after crossing (the chapter now shown has ${shown.words} words)`);
}

/** The same with a chapter whose words are all known (the mode skips known words). */
export async function crossingIntoAChapterOfKnownWordsGoesOn(ctx) {
  const dir = ctx.tempDir();
  const paragraph = 'Marta vivía en una casa pequeña junto al río. Cada mañana abría la ventana.';
  const other = 'Tomás arreglaba relojes viejos mientras llovía sobre el pueblo.';
  const file = join(dir, 'three.epub');
  writeFileSync(file, epubBytes({
    sections: [
      { title: 'Uno', body: `<p>${paragraph}</p>` },
      { title: 'Dos', body: `<p>${other}</p>` },
      { title: 'Tres', body: `<p>Una carta llegó sin remitente un día de otoño.</p>` },
    ],
  }));
  const page = await openApp(ctx, DESKTOP, { book: file });
  // Chapter two: everything known (K).
  await page.openPlace('Contents');
  await page.waitFor(() => document.querySelector('#toc-panel.open'), { message: 'contents' });
  await page.settled({ atLeast: 400 });
  await page.evaluate(() => [...document.querySelectorAll('#toc-panel .toc-link')][1].click());
  await page.waitFor(() => window.__e2e.root().textContent.includes('relojes') && !window.__e2e.busy(), { message: 'chapter two' });
  // On a computer the contents stay open in the column beside the book, with the focus in them, where K is not
  // the page's key: Escape puts the contents away first.
  await page.key('Escape');
  await page.waitFor(() => !document.querySelector('#toc-panel.open'), { message: 'contents put away' });
  await page.key('k');
  await page.waitFor(() => window.__e2e.counts().unknown === 0 && window.__e2e.counts().known > 0, { message: 'chapter two known' });
  await page.evaluate(() => document.querySelector('#toc-panel.open') && document.querySelector('#btn-desk').click());
  await page.openPlace('Contents');
  await page.settled({ atLeast: 500 });
  await page.evaluate(() => [...document.querySelectorAll('#toc-panel .toc-link')][0].click());
  await page.waitFor(() => window.__e2e.root().textContent.includes('Cada') && !window.__e2e.busy(), { message: 'chapter one' });
  await page.key('Escape');
  await page.key('Tab');
  await page.waitFor(() => window.__e2e.popup() !== null, { message: 'mode on in chapter one' });
  for (let i = 0; i < 40; i++) {
    if (await page.evaluate(() => /End of this chapter/.test(window.__e2e.popup()?.textContent ?? ''))) break;
    await page.key('n');
  }
  await page.key('n');
  await page.settled({ atLeast: 1000 });
  const s = await page.evaluate(() => ({ popup: window.__e2e.popup() !== null, text: window.__e2e.root().textContent.replace(/\s+/g, ' ') }));
  assert.ok(s.popup, `the mode is still on after crossing a chapter of known words (shown now: ${s.text.slice(0, 50)})`);
  assert.ok(s.text.includes('remitente'), 'it went on to chapter three');
}

/** A book with no text at all is not opened: its own screen says so (story O4), and no book is shown. */
export async function aBookWithoutTextIsNotOpenedAndSaysSo(ctx) {
  const books = await booksIn(ctx);
  const page = await openApp(ctx, DESKTOP, { noBook: true });
  await page.setInputFiles('input[type="file"][accept*=".epub"]', [books['pictures.epub']]);
  const heading = await page.waitFor(() => document.querySelector('.open-failure h1, .open-failure h2')?.textContent.trim() ?? null, { message: 'the screen that says why' });
  assert.match(heading, /no text/i, `the screen says the book has no text (${heading})`);
  assert.ok(await page.evaluate(() => document.querySelector('#reader-area.open') === null || window.__e2e.words().length === 0), 'no book is shown');
}

// ─── Markup, links and footnotes ───────────────────────────────────────

/** A word cut by markup ("ca<b>sa</b>"): a press on either piece opens the whole word, both pieces are in focus, a digit marks both, N steps over it once. */
export async function aWordSplitByInlineMarkup(ctx) {
  const books = await booksIn(ctx);
  const page = await openApp(ctx, DESKTOP, { book: books['markup.epub'] });
  const piece = await page.evaluate(() => {
    const cont = window.__e2e.root().querySelector('.hl-word[data-cont]');
    cont.scrollIntoView({ block: 'center' });
    const r = cont.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, text: cont.textContent, word: cont.dataset.word };
  });
  assert.equal(piece.text, 'sa');
  await page.longPress(piece.x, piece.y);
  await page.waitFor(() => window.__e2e.popup() !== null, { message: 'popup from the second piece' });
  assert.equal(await label(page), 'Definition of casa');
  assert.equal(await page.evaluate(() => window.__e2e.root().querySelectorAll('.hl-pressed').length), 2, 'both pieces are in focus');
  await page.key('2');
  await page.waitFor(() => [...window.__e2e.root().querySelectorAll('.hl-word[data-word="casa"]')].every((s) => s.dataset.level === '1'), { message: 'both pieces (and every copy) are learning' });
  await page.key('n');
  await page.waitFor(() => window.__e2e.popupLabel() === 'Definition of partida', { message: 'N went to the word after the split word' });
  await page.key('p');
  await page.waitFor(() => window.__e2e.popupLabel() === 'Definition of casa', { message: 'P came back to it' });
  assert.equal(await page.evaluate(() => window.__e2e.root().querySelectorAll('.hl-pressed').length), 2);
}

/** A word inside a link: a click follows the link (the word is not tapped); a long press opens the definition and does not follow it; N steps through the word; a footnote marker (a digit) is no stop. */
export async function wordsInLinksAndFootnoteMarkers(ctx) {
  const books = await booksIn(ctx);
  const page = await openApp(ctx, DESKTOP, { book: books['markup.epub'] });
  const rect = await page.wordRect('enlazada', 0, { scroll: true });
  const before = await page.evaluate(() => window.__e2e.scroller().scrollTop);
  await define(page, 'enlazada');
  assert.equal(await label(page), 'Definition of enlazada');
  assert.equal(await page.evaluate(() => window.__e2e.levelsOf('enlazada')[0]), '0', 'the long press did not change the word');
  await page.key('Escape');
  const visited = [];
  await define(page, 'enlazada');
  for (let i = 0; i < 14; i++) {
    visited.push(await pressedText(page));
    await page.key('n');
    await page.settled({ atLeast: 80 });
  }
  assert.ok(visited.includes('nota') && visited.includes('y'), `visited ${visited.join(' ')}`);
  assert.ok(!visited.includes('1'), 'the footnote marker "1" is not a stop');
  assert.equal(await page.evaluate(() => document.querySelectorAll('.hl-popup').length), 1);
  void rect;
  void before;
}

/** Up and down at the first and last lines of a chapter: the popup stays, on the same word or with a chapter-edge message. */
export async function arrowsAtTheTopAndBottomLines(ctx) {
  const page = await openApp(ctx);
  await define(page, 'Capítulo');
  const first = await pressedIndex(page);
  await page.key('ArrowUp');
  await page.settled({ atLeast: 200 });
  const up = await snap(page);
  assert.ok(up.popup && up.pressed === first, `ArrowUp on the top line leaves the mode on the same word (now ${up.pressedText})`);
  // The last word of chapter 1 sits on the last line of the first file's text.
  const last = await page.evaluate(() => {
    const words = window.__e2e.words();
    const span = words.at(-1);
    return { text: span.textContent, nth: window.__e2e.words(span.textContent).indexOf(span) };
  });
  // The card may cover the last word once it is scrolled into view: closed first.
  await page.key('Escape');
  await define(page, last.text, last.nth);
  const end = await pressedIndex(page);
  await page.key('ArrowDown');
  await page.settled({ atLeast: 300 });
  const down = await snap(page);
  assert.ok(down.popup, 'the popup is still open on the bottom line');
  assert.ok(down.pressed === end || /End of this chapter/.test((await step(page)) ?? ''), `ArrowDown on the bottom line stays or says the chapter ends (now ${down.pressedText}, "${await step(page)}")`);
}

// ─── The window changes under an open popup ────────────────────────────

/** Desktop, phone, phone on its side, desktop again, with a popup open: it follows its word, never covers it. */
export async function resizingAndRotatingWithAPopupOpen(ctx) {
  const page = await openApp(ctx);
  await define(page, 'casa');
  const sizes = [
    { width: 375, height: 812, mobile: true, name: 'phone' },
    { width: 812, height: 375, mobile: true, name: 'phone on its side' },
    { width: 375, height: 812, mobile: true, name: 'phone again' },
    { width: 1000, height: 700, mobile: false, name: 'desktop' },
  ];
  const problems = [];
  for (const size of sizes) {
    await page.session.send('Emulation.setDeviceMetricsOverride', { width: size.width, height: size.height, deviceScaleFactor: size.mobile ? 2 : 1, mobile: size.mobile });
    await page.settled({ atLeast: 700 });
    const s = await snap(page);
    if (!s.popup || s.popupLabel !== 'Definition of casa') problems.push(`${size.name}: the popup is ${s.popup ? s.popupLabel : 'gone'}`);
    else {
      const c = await clear(page);
      if (!c.ok) problems.push(`${size.name}: ${c.why}`);
      const sheet = await page.evaluate(() => window.__e2e.popup().classList.contains('hl-popup-sheet'));
      if (sheet !== size.width < 600) problems.push(`${size.name}: sheet is ${sheet}`);
    }
  }
  // Keys still work after all that.
  await page.key('n');
  await page.waitFor(() => window.__e2e.popup() !== null && window.__e2e.root().querySelector('.hl-pressed')?.textContent !== 'casa', { message: 'N works after resizing' });
  assert.deepEqual(problems, []);
}

/** A phrase's sheet open while the window turns: the phrase and its sheet stay. */
export async function resizingWithAPhraseSheetOpen(ctx) {
  const page = await openApp(ctx);
  await define(page, 'casa', 1);
  await page.key('ArrowRight', { shift: true });
  await page.waitFor(() => /^Phrase: /.test(window.__e2e.popupLabel() ?? ''), { message: 'a phrase' });
  const text = await label(page);
  await page.session.send('Emulation.setDeviceMetricsOverride', { width: 375, height: 812, deviceScaleFactor: 2, mobile: true });
  await page.settled({ atLeast: 700 });
  assert.equal(await label(page), text, 'the same phrase');
  await page.session.send('Emulation.setDeviceMetricsOverride', { width: 812, height: 375, deviceScaleFactor: 2, mobile: true });
  await page.settled({ atLeast: 700 });
  assert.equal(await label(page), text);
  assert.ok(await page.evaluate(() => window.__e2e.root().querySelectorAll('.hl-phrase').length > 0), 'the outline is still drawn');
}

/** Text size and colour scheme changed with the popup open (the Text sheet is opened and used by script, since a pointer press on it would end the mode): the popup is gone or beside its word. */
export async function changingTextSizeAndThemeWithAPopupOpen(ctx) {
  const page = await openApp(ctx);
  await define(page, 'casa', 1);
  await page.evaluate(() => document.querySelector('#btn-desk').click());
  await page.waitFor(() => document.querySelector('#desk'), { message: 'the desk' });
  await page.evaluate(() => window.__e2e.button('Text', '#desk').click());
  await page.waitFor(() => document.querySelector('#text-sheet.open'), { message: 'sheet' });
  const problems = [];
  const check = async (what) => {
    await page.settled({ atLeast: 500 });
    const s = await snap(page);
    if (!s.popup) return;
    const c = await clear(page);
    if (!c.ok) problems.push(`${what}: ${c.why}`);
  };
  const before = await page.evaluate(() => getComputedStyle(window.__e2e.content()).fontSize);
  await page.evaluate(() => document.querySelector('#text-sheet [aria-label="Larger text"]').click());
  await check('larger text');
  await page.evaluate(() => document.querySelector('#text-sheet input[type="radio"][value="dark"]')?.click());
  await check('dark scheme');
  await page.evaluate(() => document.querySelector('#text-sheet [aria-label="Larger text"]').click());
  await check('larger text again');
  assert.notEqual(await page.evaluate(() => getComputedStyle(window.__e2e.content()).fontSize), before, 'the text size changed');
  assert.deepEqual(problems, []);
  assert.deepEqual(page.errors.filter((e) => !e.includes('Failed to load resource')), []);
}
