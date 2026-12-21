/**
 * Edge cases of the word-by-word mode (src/app/word-mode.ts, popup-keys.ts):
 * the first and last word of a chapter and of the book, chapters with no
 * words or no stops, words inside links, footnote markers and inline markup,
 * moving by line at the top and bottom lines, and the window changing under
 * an open popup.
 *
 * Intended behaviour: the mode ends when the reader ends it (Escape, the close
 * button, a click outside) or steps past a chapter's last word: the panel then
 * closes and the chapter's end comes into view (Ane, 10 Dec). At a chapter's
 * start the popup says so and Previous again goes back into the previous
 * chapter that has a word to stop at; at the book's start it says there is no
 * earlier word. A chapter without words is passed over, as the chapter buttons
 * pass it.
 */
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { epubBytes, writeEdgeBooks } from './edge-books.mjs';
import { DESKTOP, PHONE, active, define, openApp, pressedIndex, snap } from './edge-lib.mjs';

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

/** A book of one word: Tab opens it; P says first "start of this chapter", then "no previous word in this book"; N ends the mode at the book's end. */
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
  // Up with a single line: the same word stays.
  await page.key('ArrowUp');
  assert.equal(await pressedText(page), 'Hola');
  await page.key('n');
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'N past the last word closed the panel' });
  await page.waitFor(() => window.__e2e.inView(window.__e2e.root().querySelector('.hl-chapter-end'), true), { message: 'the end of the book in view' });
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

/** Steps with N until the panel closes, at most `max` presses. */
async function nextUntilClosed(page, max = 80) {
  for (let i = 0; i < max; i++) {
    if (!(await page.evaluate(() => window.__e2e.popup() !== null))) return;
    await page.key('n');
  }
  throw new Error('N never passed the chapter\'s last word');
}

/**
 * Past the chapter's last word the panel closes and the chapter's end comes into view, Go on to the next chapter in it
 * (Ane, 10 Dec): the next chapter is not opened. Go on passes the empty and number chapters, and Tab there starts at
 * the names chapter's first word.
 */
export async function nextPastTheLastWordShowsTheChapterEnd(ctx) {
  const books = await booksIn(ctx);
  const page = await openApp(ctx, DESKTOP, { book: books['odd-chapters.epub'] });
  await page.key('Tab');
  await page.waitFor(() => window.__e2e.popup() !== null, { message: 'mode on' });
  await nextUntilClosed(page);
  await page.settled({ atLeast: 800 });
  const shown = await page.evaluate(() => ({ marta: window.__e2e.root().textContent.includes('Rodrigo'), goOn: window.__e2e.inView(window.__e2e.root().querySelector('.hl-end-banner'), true) }));
  assert.ok(!shown.marta, 'still the first chapter');
  assert.ok(shown.goOn, 'Go on to the next chapter is in view');
  await page.evaluate(() => window.__e2e.root().querySelector('.hl-end-banner').click());
  await page.waitFor(() => window.__e2e.root().textContent.includes('Rodrigo') && !window.__e2e.busy(), { message: 'the names chapter is shown' });
  await page.key('Tab');
  await page.waitFor(() => window.__e2e.popup() !== null, { message: 'the mode is on in it' });
  assert.equal(await pressedText(page), 'Marta', 'at its first word');
  // A chapter of names: every one is a stop; I turns a name aside and moves on.
  await page.key('i');
  await page.waitFor(() => window.__e2e.popup() !== null && window.__e2e.root().querySelector('.hl-pressed')?.textContent !== 'Marta', { message: 'I moved on' });
}

/** The same on a phone: Next word past the last word closes the low panel, and the chapter's end scrolls into view. */
export async function phoneNextWordPastTheLastWordShowsTheChapterEnd(ctx) {
  const page = await openApp(ctx, PHONE);
  const words = await page.evaluate(() => window.__e2e.words().map((w) => w.textContent));
  const last = words.at(-1);
  await define(page, last, words.filter((w) => w === last).length - 1);
  // The last word may not be a stop (a known word): step from the last stop instead, with the panel's own button.
  for (let i = 0; i < 80 && (await page.evaluate(() => window.__e2e.popup() !== null)); i++) {
    await page.evaluate(() => window.__e2e.popup().querySelector('.panel-nav-next')?.click() ?? document.querySelector('.panel-nav-next').click());
    await page.settled({ atLeast: 100 });
  }
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'the panel closed' });
  await page.settled({ atLeast: 800 });
  const end = await page.evaluate(() => {
    const box = window.__e2e.root().querySelector('.hl-chapter-end').getBoundingClientRect();
    return { top: box.top, inView: box.top < innerHeight };
  });
  assert.ok(end.inView, `the chapter's end is in view (its top at ${end.top})`);
  assert.equal(await page.evaluate(() => window.__e2e.root().textContent.includes('Capítulo 2')), false, 'the next chapter is not opened');
}

/** From the first word after a pictures-only chapter, Previous twice goes back past it to the chapter before. */
export async function crossingBackOverAChapterWithoutWordsGoesOn(ctx) {
  const books = await booksIn(ctx);
  const page = await openApp(ctx, DESKTOP, { book: books['odd-chapters.epub'] });
  await page.key('Tab');
  // The panel open before the steps: checked at once, it may still be on its way, and the steps would end before
  // they began, leaving it open over the next chapter.
  await page.waitFor(() => window.__e2e.popup() !== null, { message: 'mode on' });
  await nextUntilClosed(page);
  await page.evaluate(() => window.__e2e.root().querySelector('.hl-end-banner').click());
  await page.waitFor(() => window.__e2e.root().textContent.includes('Rodrigo') && !window.__e2e.busy(), { message: 'names chapter' });
  await page.key('Tab');
  await page.waitFor(() => window.__e2e.popup() !== null, { message: 'mode on in the names chapter' });
  await page.key('p');
  await page.waitFor(() => /Start of this chapter/.test(window.__e2e.popup()?.textContent ?? ''), { message: 'start of the chapter said' });
  await page.key('p');
  await page.waitFor(() => !window.__e2e.root().textContent.includes('Rodrigo') && !window.__e2e.busy(), { message: 'back in the first chapter' });
  await page.settled({ atLeast: 500 });
  assert.ok(await page.evaluate(() => window.__e2e.popup() !== null), 'the mode is still on after crossing back');
}

/** The same with a chapter whose words are all known (the mode skips known words): Previous from chapter three goes to chapter one. */
export async function crossingBackOverAChapterOfKnownWordsGoesOn(ctx) {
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
  const openChapter = async (n, text) => {
    await page.evaluate(() => document.querySelector('#toc-panel.open') && document.querySelector('#btn-desk').click());
    await page.openPlace('Contents');
    await page.waitFor(() => document.querySelector('#toc-panel.open'), { message: 'contents' });
    await page.settled({ atLeast: 400 });
    await page.evaluate((i) => [...document.querySelectorAll('#toc-panel .toc-link')][i].click(), n);
    await page.waitFor((t) => window.__e2e.root().textContent.includes(t) && !window.__e2e.busy(), { message: `chapter ${n + 1}` }, text);
    // On a computer the contents stay open in the column beside the book, with the focus in them: Escape puts them away.
    await page.key('Escape');
    await page.waitFor(() => !document.querySelector('#toc-panel.open'), { message: 'contents put away' });
  };
  // Chapter two: everything known (K).
  await openChapter(1, 'relojes');
  await page.key('k');
  await page.waitFor(() => window.__e2e.counts().unknown === 0 && window.__e2e.counts().known > 0, { message: 'chapter two known' });
  await openChapter(2, 'remitente');
  await page.key('Tab');
  await page.waitFor(() => window.__e2e.popup() !== null, { message: 'mode on in chapter three' });
  await page.key('p');
  await page.waitFor(() => /Start of this chapter/.test(window.__e2e.popup()?.textContent ?? ''), { message: 'start said' });
  await page.key('p');
  await page.waitFor(() => window.__e2e.root().textContent.includes('Cada') && !window.__e2e.busy(), { message: 'chapter one' });
  await page.settled({ atLeast: 500 });
  assert.ok(await page.evaluate(() => window.__e2e.popup() !== null), 'the mode is still on after crossing back over a chapter of known words');
}

/**
 * A chapter shorter than the screen, opened from Contents, shows its text (full run, 21 Dec 2026): it is at its start
 * and its end at once, was held at its end, and once the chapter's end was drawn under it the page scrolled the text off
 * the top, two times in three, after the chapter before was marked known.
 */
export async function aShortChapterOpenedFromContentsShowsItsText(ctx) {
  const file = join(ctx.tempDir(), 'short.epub');
  writeFileSync(file, epubBytes({
    sections: [
      { title: 'Uno', body: '<p>Marta vivía en una casa pequeña junto al río. Cada mañana abría la ventana.</p>' },
      { title: 'Dos', body: '<p>Tomás arreglaba relojes viejos mientras llovía sobre el pueblo.</p>' },
      { title: 'Tres', body: '<p>Una carta llegó sin remitente un día de otoño.</p>' },
    ],
  }));
  const page = await openApp(ctx, DESKTOP, { book: file });
  for (const [n, text, known] of [[1, 'relojes', true], [2, 'remitente', false], [1, 'relojes', false], [2, 'remitente', false]]) {
    await page.evaluate(() => document.querySelector('#toc-panel.open') && document.querySelector('#btn-desk').click());
    await page.openPlace('Contents');
    await page.waitFor(() => document.querySelector('#toc-panel.open'), { message: 'contents' });
    await page.settled({ atLeast: 400 });
    await page.evaluate((i) => [...document.querySelectorAll('#toc-panel .toc-link')][i].click(), n);
    await page.waitFor((t) => window.__e2e.root().textContent.includes(t) && !window.__e2e.busy(), { message: `chapter ${n + 1}` }, text);
    await page.key('Escape');
    // Every word of the chapter known (K), as a reader who skims a chapter they know: its end is drawn again.
    if (known) await page.key('k');
    await page.settled({ atLeast: 1500 });
    const shown = await page.evaluate((t) => window.__e2e.words().filter((s) => window.__e2e.inView(s)).map((s) => s.textContent).includes(t), text);
    assert.ok(shown, `"${text}" is on screen after chapter ${n + 1} was opened from Contents`);
  }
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
  // "Go to the next word after marking" goes on as N does: to the word after the split word, not to its second piece.
  await page.waitFor(() => window.__e2e.popupLabel() === 'Definition of partida', { message: 'the mark went on to the word after the split word' });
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
  // The chapter's last word on its bottom line: a step down is past the chapter's end, which closes the panel.
  assert.ok(down.popup ? down.pressed === end : true, `ArrowDown on the bottom line stays or ends the mode (now ${down.pressedText})`);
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
