/**
 * Stories PG1 to PG7, an honest sense of progress, at phone size in the Spanish test book:
 *
 * - PG1: the bottom bar shows the place and ⋯ only, by default; "Show it" in Settings › Page brings back "64% known",
 *   and ⋯ stays where it was.
 * - PG4: Vocabulary says how often the reader looks words up now and when they began the book, and what "% known"
 *   counts with "Sort this book's unknown words"; after a round of Sort the note folds to "What this counts".
 * - PG5: the Diary's All books view opens with Over time, one row per month; This book has none.
 * - PG6: on the start page a book not started says how it compares with the book being read, and a long press shows
 *   the numbers.
 * - PG7: a book end with no words changed since its opening leaves the first page out.
 *
 * With E2E_SHOTS set to a folder, the screens are saved there for the mockup check (theme from E2E_THEME).
 */
import assert from 'node:assert/strict';

/** These tests were written for the settings that tests started with before 7 Dec 2026 (a tap changes the level; move-on and the bottom toolbar off), not a new reader's: see newPage in run.mjs. */
export const startsWithOldSettings = true;

export const knownDefects = {};

const shot = (page, name) => (process.env.E2E_SHOTS ? page.screenshot(`${process.env.E2E_SHOTS}/${name}.png`) : null);
const BOOK_ID = 'El reloj de la montaña\nPrueba E2E';


/**
 * Three months of the reader's sittings in the test book, before today: words read and looked up, so that the look-up
 * rate has a "when you began it", a "now" and four months.
 */
function pastSittings(now = Date.now()) {
  const month = (back, day) => {
    const d = new Date(now);
    return new Date(d.getFullYear(), d.getMonth() - back, day, 20).getTime();
  };
  const rows = [
    [month(3, 4), 1200, 48],
    [month(3, 12), 1000, 40],
    [month(2, 3), 1600, 40],
    [month(1, 9), 1800, 30],
    [month(0, 1), 1400, 15],
    [month(0, 2), 1300, 15],
  ];
  return rows.map(([start, read, looked], i) => ({
    id: `seed-${i}`,
    language: 'es',
    book: BOOK_ID,
    title: 'El reloj de la montaña',
    start,
    end: start + 40 * 60 * 1000,
    startSection: 0,
    endSection: 0,
    read,
    words: Array.from({ length: looked }, (_, j) => ({ word: `palabra${i}x${j}`, looked: true })),
    passed: [{ word: 'sombrero', n: 2 }, { word: 'abrigo', n: 3 }],
  }));
}

async function openSpanish(ctx, { stored = {}, size = {} } = {}) {
  const page = await ctx.newPage(size);
  await page.goto(ctx.appUrl);
  if (process.env.E2E_THEME) stored['hilight-theme'] = process.env.E2E_THEME;
  if (Object.keys(stored).length > 0) {
    await page.evaluate((values) => Object.entries(values).forEach(([k, v]) => localStorage.setItem(k, v)), stored);
    await page.reload();
  }
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  await page.waitFor(() => !window.__e2e.busy() && window.__e2e.words().length > 0, { message: 'the book' });
  return page;
}

const footParts = (page) =>
  page.evaluate(() => {
    const r = (sel) => document.querySelector(`#footline ${sel}`)?.getBoundingClientRect().toJSON() ?? null;
    return { place: r('.footline-place'), known: document.querySelector('#footline .footline-words')?.textContent ?? null, more: r('.footline-end') };
  });

export async function phoneBottomBarHidesKnownUntilAskedFor(ctx) {
  const page = await openSpanish(ctx);
  await page.settled({ atLeast: 2500 });
  const hidden = await footParts(page);
  assert.equal(hidden.known, null, 'no "% known" by default');
  await shot(page, 'pg1-reading');

  // Settings › Try on › Page: the new pick-one row, Hide it on the page chosen.
  await page.openPlace('Settings');
  await page.waitFor(() => document.querySelector('.modal .book-tabs, .settings-book'), { message: 'Settings' });
  await page.evaluate(() => [...document.querySelectorAll('.modal button, .modal [role="tab"]')].find((b) => /Try on/.test(b.textContent))?.click());
  await page.settled({ atLeast: 300 });
  await page.evaluate(() => [...document.querySelectorAll('.modal button, .modal [role="tab"]')].find((b) => b.textContent.trim() === 'Page')?.click());
  await page.waitFor(() => document.querySelector('.bottom-bar-known'), { message: 'How much you know, while reading' });
  const row = await page.evaluate(() => {
    const field = document.querySelector('.bottom-bar-known').closest('.try-field');
    field.scrollIntoView({ block: 'center' });
    return {
      label: field.querySelector('.try-label').textContent,
      cells: [...field.querySelectorAll('label')].map((l) => `${l.textContent}:${l.querySelector('input').checked}`),
      hint: field.querySelector('.try-hint').textContent,
    };
  });
  assert.deepEqual(row, {
    label: 'How much you know, while reading',
    cells: ['Hide it on the page:true', 'Show it:false'],
    hint: 'The chapter end and Vocabulary still show how much you know.',
  });
  await page.settled({ atLeast: 300 });
  await shot(page, 'pg1-settings');
  const show = await page.evaluate(() => window.__e2e.rect([...document.querySelectorAll('.bottom-bar-known label')].at(-1)));
  await page.click(show.x, show.y);
  await page.waitFor(() => localStorage.getItem('hilight-bottom-bar-known') === 'show', { message: 'Show it stored' });
  const pressed = await page.evaluate(() => window.__e2e.rect([...document.querySelectorAll('.bottom-bar-known label')].at(-1)));
  assert.ok(Math.abs(pressed.y - show.y) < 1, 'the pressed cell stays under the finger');
  await page.escapeOut({ message: 'Settings closed' });
  await page.waitFor(() => document.querySelector('#footline .footline-words'), { timeout: 30_000, message: '"% known" back' });
  const shown = await footParts(page);
  assert.match(shown.known, /^\d+% known$/);
  assert.equal(Math.round(shown.more.right), Math.round(hidden.more.right), '⋯ keeps its place');
  assert.equal(Math.round(shown.place.left), Math.round(hidden.place.left), 'the place keeps its place');
  await page.close();
}

export async function phoneVocabularySaysHowOftenYouLookUp(ctx) {
  const page = await openSpanish(ctx, { stored: { 'hilight-diary': JSON.stringify(pastSittings()) } });
  await page.settled({ atLeast: 2500 });
  await page.openPlace('Vocabulary');
  await page.waitFor(() => document.querySelector('#vocab-panel.open .vt-share-line'), { timeout: 30_000, message: 'the share line' });
  const note = await page.evaluate(() => ({
    share: document.querySelector('#vocab-panel .vt-share-line').textContent,
    lookups: document.querySelector('#vocab-panel .vt-lookups')?.textContent ?? null,
    box: document.querySelector('#vocab-panel .vt-counts-box')?.textContent ?? null,
  }));
  assert.match(note.share, /^You know \d+% of this book’s text · \d+% when you began it$/);
  // "Now" also holds the words read in this test's own sitting, so about 90.
  assert.match(note.lookups, /^In this book you look up about 1 word in every (8\d|9\d|100) you read\. When you began it, 1 in every 25\.$/);
  assert.match(note.box, /^This counts the words you have marked Known, including words marked all at once, so it can be higher or lower than what you know\. Words you don’t mark stay Unknown\.Sort this book’s unknown words$/);
  await shot(page, 'pg4-vocabulary');

  // Sort this book's unknown words: one round, then the note folds.
  await page.clickButton('Sort this book’s unknown words', { within: '#vocab-panel' });
  await page.waitFor(() => document.querySelector('.sort')?.innerText.includes('Only the unknown words you have met in El reloj de la montaña.'), { timeout: 10_000, message: 'Sort with this book’s words' });
  await page.evaluate(() => localStorage.setItem('hilight-sorted-once', '1'));
  await page.reload();
  await page.waitFor(() => document.querySelector('#footline .footline-row'), { timeout: 15_000, message: 'the book again' });
  await page.settled({ atLeast: 2500 });
  await page.openPlace('Vocabulary');
  await page.waitFor(() => document.querySelector('#vocab-panel.open .vt-what-counts'), { timeout: 30_000, message: 'What this counts' });
  assert.equal(await page.evaluate(() => document.querySelector('#vocab-panel .vt-counts-box')), null, 'folded');
  await page.clickButton('What this counts', { within: '#vocab-panel' });
  await page.waitFor(() => document.querySelector('#vocab-panel .vt-counts-box'), { message: 'the note opened in place' });
  await page.close();
}

export async function phoneDiaryShowsLookUpsByMonth(ctx) {
  const page = await openSpanish(ctx, { stored: { 'hilight-diary': JSON.stringify(pastSittings()) } });
  await page.openPlace('Diary');
  await page.waitFor(() => document.querySelector('.diary'), { message: 'the diary' });
  assert.equal(await page.evaluate(() => document.querySelector('.diary-over-time')), null, 'not in This book');
  await page.clickButton('All Spanish books', { within: '.diary' });
  await page.waitFor(() => document.querySelector('.diary-over-time'), { message: 'Over time' });
  const over = await page.evaluate(() => ({
    head: document.querySelector('.diary-over-time .diary-day-head').textContent,
    rows: [...document.querySelectorAll('.diary-month')].map((r) => `${r.querySelector('.diary-month-name').textContent} ${r.querySelector('.diary-month-value').textContent}`),
    books: document.querySelector('.diary-month-books').textContent,
    sum: document.querySelector('.diary-over-time-sum').textContent,
  }));
  assert.equal(over.head, 'Over time');
  assert.deepEqual(over.rows.slice(0, 3).map((r) => r.split(' ').at(-1)), ['25', '40', '60']);
  assert.match(over.rows[3], / (8\d|9\d|100)$/);
  assert.equal(over.books, 'El reloj de la montaña');
  assert.match(over.sum, /^In \w+ you looked up 1 word in every 25 you read\. This month, 1 in every (8\d|9\d|100)\.$/);
  await shot(page, 'pg5-diary');
  await page.close();
}

export async function phoneCoversComparedWithTheBookBeingRead(ctx) {
  const page = await openSpanish(ctx, { stored: { 'hilight-learning': 'es' } });
  await page.settled({ atLeast: 2500 });
  // Some words Known, so that the two books differ.
  for (const word of ['casa', 'puerta', 'agua']) {
    const r = await page.wordRect(word, 0, { scroll: true });
    await page.click(r.x, r.y);
    await page.click(r.x, r.y);
  }
  await page.moreBooks();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the start page' });
  await page.waitFor(() => document.querySelector('.start-compared'), { timeout: 30_000, message: 'a cover compared' });
  const line = await page.evaluate(() => {
    const el = document.querySelector('.start-compared');
    el.closest('.start-starter, .start-recent-open').scrollIntoView({ block: 'center' });
    return { text: el.textContent, note: document.querySelector('.start-compared-note')?.textContent ?? null };
  });
  assert.match(line.text, /^(Easier for you than El reloj|Like El reloj for you|Harder for you than El reloj)$/);
  assert.equal(line.note, 'Compared with the book you are reading now, by how much of each text you know. Hold a cover to see its number.');
  await page.settled({ atLeast: 300 });
  await shot(page, 'pg6-start');
  const cover = await page.evaluate(() => window.__e2e.rect(document.querySelector('.start-compared').closest('.start-starter, .start-recent-open').querySelector('.book-cover')));
  await page.longPress(cover.x, cover.y);
  await page.waitFor(() => /^You know \d+% of its text\. El reloj: \d+%\.$/.test(document.querySelector('.start-compared').textContent), { message: 'the numbers in place' });
  assert.ok(await page.evaluate(() => document.querySelector('#upload-area:not(.hidden)') !== null), 'the long press opened nothing');
  await page.close();
}

export async function phoneBookEndLeavesOutTwoSamePages(ctx) {
  const page = await openSpanish(ctx);
  await page.settled({ atLeast: 2500 });
  await page.goToChapter('La montaña');
  await page.evaluate(() => {
    const s = window.__e2e.scroller();
    s.scrollTop = s.scrollHeight;
  });
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-book-end'), { timeout: 10_000, message: 'the end of the book' });
  await page.settled({ atLeast: 500 });
  const shown = await page.evaluate(() => ({
    title: window.__e2e.root().querySelector('.hl-book-end .hl-end-title').textContent,
    firstPage: window.__e2e.root().querySelector('.hl-first-page') !== null,
  }));
  assert.deepEqual(shown, { title: 'The end of El reloj de la montaña', firstPage: false });
  await page.close();
}


/** On a computer: Vocabulary's note, the Diary's Over time and the book end's first page fit the column and the page. */
export async function desktopProgressFitsTheColumn(ctx) {
  const page = await openSpanish(ctx, { stored: { 'hilight-diary': JSON.stringify(pastSittings()), 'hilight-learning': 'es' }, size: { width: 1280, height: 800, mobile: false } });
  await page.settled({ atLeast: 2500 });
  await page.openPlace('Vocabulary');
  await page.waitFor(() => document.querySelector('#vocab-panel.open .vt-lookups'), { timeout: 30_000, message: 'the look-up line' });
  const inside = await page.evaluate(() => {
    const panel = document.querySelector('#vocab-panel').getBoundingClientRect();
    const box = document.querySelector('#vocab-panel .vt-counts-box').getBoundingClientRect();
    return box.left >= panel.left && box.right <= panel.right;
  });
  assert.ok(inside, 'the note stays inside the column');
  await shot(page, 'desktop-pg4-vocabulary');
  await page.clickButton('Close', { within: '#footline' });
  await page.openPlace('Diary');
  await page.clickButton('All Spanish books', { within: '.diary' });
  await page.waitFor(() => document.querySelector('.diary-over-time'), { message: 'Over time' });
  await shot(page, 'desktop-pg5-diary');
  await page.escapeOut({ message: 'the diary closed' });
  // The rest of chapter one known, then the end of the book.
  await page.evaluate(() => {
    const s = window.__e2e.scroller();
    s.scrollTop = s.scrollHeight;
  });
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-mark-rest-btn:not([disabled])'), { message: 'Mark them Known' });
  await page.evaluate(() => window.__e2e.root().querySelector('.hl-mark-rest-btn').click());
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-mark-rest-yes[data-ready]'), { message: 'Mark Known' });
  await page.evaluate(() => window.__e2e.root().querySelector('.hl-mark-rest-yes[data-ready]').click());
  // Names stay unknown: the app never marks a name on its own (R20 L6).
  await page.waitFor(() => window.__e2e.counts().known > 0 && window.__e2e.words().every((s) => s.dataset.level !== '0' || /^\p{Lu}/u.test(s.textContent)), { message: 'chapter one known' });
  await page.goToChapter('La montaña');
  await page.evaluate(() => {
    const s = window.__e2e.scroller();
    s.scrollTop = s.scrollHeight;
  });
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-first-page'), { timeout: 10_000, message: 'the first page then and today' });
  await page.evaluate(() => window.__e2e.root().querySelector('.hl-book-end').scrollIntoView({ block: 'start' }));
  await page.settled({ atLeast: 400 });
  const first = await page.evaluate(() => window.__e2e.root().querySelector('.hl-first-page-text').textContent);
  assert.match(first, /^Marta vivía en una casa pequeña junto al río\./, 'the story, not its heading');
  await shot(page, 'desktop-pg7-book-end');
  await page.moreBooks();
  await page.waitFor(() => document.querySelector('.start-compared'), { timeout: 30_000, message: 'a cover compared' });
  await page.evaluate(() => document.querySelector('.start-compared').closest('.start-tile').scrollIntoView({ block: 'center' }));
  await page.settled({ atLeast: 300 });
  await shot(page, 'desktop-pg6-start');
  await page.close();
}
