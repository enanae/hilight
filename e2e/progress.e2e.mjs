/**
 * Stories PG1 to PG7, an honest sense of progress, at phone size in the Spanish test book:
 *
 * - PG1: the bottom bar shows the place and ⋯ only, by default; "Show it" in Settings › Page brings back "64% known",
 *   and ⋯ stays where it was.
 * - PG4: the Reading log says how often the reader looks words up now and when they began the book; Vocabulary says what "% known"
 *   counts with "Sort this book's unknown words" in ⋯ (the box of what it counts went in GT3: the label and key say it).
 * - The Reading log, version 28 (28 Dec 2026): under This book, Over time has one row per chapter, and All books has
 *   none; one of the hardest pages can be read again with nothing marked, also from a book that is not open.
 * - PG6: on the start page a book not started says how it compares with the book being read, and a long press shows
 *   the numbers.
 * - PG7: a book end with no words changed since its opening leaves the first page out.
 *
 * With E2E_SHOTS set to a folder, the screens are saved there for the mockup check (theme from E2E_THEME).
 */
import assert from 'node:assert/strict';
import { knowMuchOfTheBook } from './lib/known-book.mjs';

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
  // The first four sessions are in chapter one, the last two in the next.
  const chapter = (name, section) => ({ startChapter: name, endChapter: name, startSection: section, endSection: section });
  const inChapter = rows.map((_, i) => (i < 4 ? chapter('La casa del río', 0) : chapter('El puente', 1)));
  return rows.map(([start, read, looked], i) => ({
    id: `seed-${i}`,
    language: 'es',
    book: BOOK_ID,
    title: 'El reloj de la montaña',
    start,
    end: start + 40 * 60 * 1000,
    read,
    lookUps: looked,
    walked: 0,
    ...inChapter[i],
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
    return { place: r('.footline-place'), known: document.querySelector('#footline .footline-known')?.textContent ?? null, more: r('.footline-end') };
  });

export async function phoneSettingsHideHowMuchIsKnown(ctx) {
  const page = await openSpanish(ctx);
  await knowMuchOfTheBook(page);
  await page.waitFor(() => document.querySelector('#footline .footline-known'), { timeout: 30_000, message: '"% known" in the bar' });
  const shown = await footParts(page);
  assert.match(shown.known, /^\d+% known$/);
  await shot(page, 'pg1-reading');

  // Settings › Page and text: the tick box, ticked, with a drawing of the bar as it is (guidelines GB1, GB4).
  await page.openPlace('Settings');
  await page.waitFor(() => document.querySelector('.modal .book-tabs, .settings-book'), { message: 'Settings' });
  await page.evaluate(() => [...document.querySelectorAll('.modal .settings-row-page')].find((b) => /^Page and text/.test(b.textContent))?.click());
  const KNOWN_LABEL = 'Show how much of the book you know, beside ⋯';
  await page.waitFor((l) => [...document.querySelectorAll('.modal .book-switch-label')].some((x) => x.textContent === l), { message: KNOWN_LABEL }, KNOWN_LABEL);
  const row = await page.evaluate((l) => {
    const field = [...document.querySelectorAll('.modal .book-switch')].find((x) => x.querySelector('.book-switch-label').textContent === l);
    field.scrollIntoView({ block: 'center' });
    return { ticked: field.querySelector('input.tick-box').checked, drawing: field.querySelector('.page-picture').textContent };
  }, KNOWN_LABEL);
  assert.deepEqual(row, { ticked: true, drawing: 'Your book2 pages left in this chapter64% known' });
  await page.settled({ atLeast: 300 });
  await shot(page, 'pg1-settings');
  const boxAt = () => page.evaluate((l) => window.__e2e.rect([...document.querySelectorAll('.modal .book-switch')].find((x) => x.querySelector('.book-switch-label').textContent === l).querySelector('input.tick-box')), KNOWN_LABEL);
  const tick = await boxAt();
  await page.click(tick.x, tick.y);
  await page.waitFor(() => localStorage.getItem('hilight-top-strip') === 'hide', { message: 'stored' });
  const pressed = await boxAt();
  assert.ok(Math.abs(pressed.y - tick.y) < 1, 'the tick box stays under the finger');
  await page.escapeOut({ message: 'Settings closed' });
  await page.waitFor(() => !document.querySelector('#footline .footline-known'), { message: '"% known" gone' });
  const hidden = await footParts(page);
  assert.equal(Math.round(shown.more.right), Math.round(hidden.more.right), '⋯ keeps its place');
  assert.equal(Math.round(shown.place.left), Math.round(hidden.place.left), 'the place keeps its place');
  await page.close();
}

export async function phoneVocabularySaysHowMuchOfTheBookIsKnown(ctx) {
  const page = await openSpanish(ctx, { stored: { 'hilight-diary': JSON.stringify(pastSittings()) } });
  await page.settled({ atLeast: 2500 });
  await page.openPlace('Vocabulary');
  await page.waitFor(() => document.querySelector('#vocab-panel.open .vt-share-line'), { timeout: 30_000, message: 'the share line' });
  const note = await page.evaluate(() => ({
    share: document.querySelector('#vocab-panel .vt-share-line').textContent,
    began: document.querySelector('#vocab-panel .vt-share-began-label')?.textContent ?? null,
    key: document.querySelector('#vocab-panel .vt-share-key').textContent,
    box: document.querySelector('#vocab-panel .vt-counts-box'),
  }));
  // GT3: the number, what it counts, the notch's "when you began" and a key; no box of grey text.
  assert.match(note.share, /^\d+%of the text in this bookyou marked Known$/);
  // Dated (R21 B): the day the book was first opened.
  assert.match(note.began, /^\d+% on \d{1,2} [A-Z][a-z]+( \d{4})?$/);
  // The key: two "Aa" samples, as words at those levels look on the page (GV1).
  assert.equal(note.key, 'AaKnownAaNot Known yet');
  assert.equal(note.box, null, 'no "What this counts" box');
  await shot(page, 'pg4-vocabulary');

  // Sort this book's unknown words, from ⋯ (design guidelines 14: used now and then), opens Sort with this book's words.
  await page.clickButton('More', { within: '#vocab-panel .vt-search-row' });
  await page.clickButton('Sort unknown words seen in this book', { within: '#vocab-panel' });
  await page.waitFor(() => document.querySelector('.sort')?.innerText.includes('This sort has only the unknown words you have seen in El reloj de la montaña.'), { timeout: 10_000, message: 'Sort with this book’s words' });
  await page.close();
}

export async function phoneReadingLogComparesChapters(ctx) {
  const page = await openSpanish(ctx, { stored: { 'hilight-diary': JSON.stringify(pastSittings()) } });
  await page.openPlace('Reading log');
  await page.waitFor(() => document.querySelector('.diary-over-time'), { message: 'Over time' });
  const over = await page.evaluate(() => ({
    rows: [...document.querySelectorAll('.diary-chapter')].map((row) => [...row.children].map((x) => x.textContent).join('|')),
    bars: [...document.querySelectorAll('.diary-chapter-bar > i')].map((bar) => bar.getBoundingClientRect().width / bar.parentElement.getBoundingClientRect().width),
    sum: document.querySelector('.diary-over-time-sum').textContent,
    lookUps: document.querySelector('.diary-look-ups')?.textContent ?? null,
  }));
  assert.deepEqual(over.rows, ['La casa del río||3', 'El puente||1']);
  assert.ok(over.bars[0] > 0.99 && over.bars[1] < 0.5, `the longest bar for the most look-ups: ${over.bars}`);
  assert.equal(over.sum, 'In “La casa del río” you looked up 3 words out of every 100. In “El puente” you looked up 1.');
  // "Now" also holds the words read in this test's own sitting, so about 90.
  assert.match(over.lookUps, /^In this book you look up about 1 word in every (8\d|9\d|100) you read\. When you began it, you looked up 1 word in every 25\.$/);
  await shot(page, 'pg4-reading-log');
  await page.clickButton('All Spanish books', { within: '.diary' });
  await page.waitFor(() => !document.querySelector('.diary-over-time'), { message: 'no chapters under All books' });
  await page.close();
}

/** Two past sessions, whose pages are in chapter one and chapter two, and one from last week, too soon to read again. */
function sessionsWithPages(now = Date.now()) {
  const session = (days, section, read, lines, words) => ({
    id: `page-${days}`,
    language: 'es',
    book: BOOK_ID,
    title: 'El reloj de la montaña',
    start: now - days * 86_400_000,
    end: now - days * 86_400_000 + 1_800_000,
    startSection: section,
    endSection: section,
    firstLine: lines[0],
    lastLine: lines[1],
    read,
    lookUps: words.length,
    walked: 0,
    words: words.map((word) => ({ word, looked: true })),
  });
  return [
    session(40, 0, 150, ['Su hermano Tomás hablaba poco.', 'Marta no preguntó por la carta.'], ['rueda', 'diminuta', 'muelle', 'taller']),
    session(30, 1, 300, ['Marta se puso el abrigo y salió detrás de él.', 'Marta volvió corriendo antes que él.'], ['abrigo', 'leña', 'olía']),
    session(5, 0, 100, ['Marta vivía en una casa pequeña junto al río.', 'Marta no preguntó por la carta.'], ['jardín', 'sombra', 'piedras', 'ventana']),
  ];
}

const pageAgain = (page) =>
  page.evaluate(() => ({
    text: document.querySelector('.diary-again-text')?.textContent ?? null,
    underlined: [...document.querySelectorAll('.diary-again-word.was-looked-up')].map((x) => x.textContent),
    said: document.querySelector('.diary-again-said')?.textContent ?? null,
  }));

async function readAnEarlierPageAgain(ctx, size) {
  const page = await openSpanish(ctx, { stored: { 'hilight-diary': JSON.stringify(sessionsWithPages()) }, size });
  const press = size.mobile === false ? 'Click' : 'Tap';
  await page.openPlace('Reading log');
  await page.waitFor(() => document.querySelector('button.diary-earlier-row'), { message: 'an earlier page' });
  assert.match(await page.evaluate(() => document.querySelector('.diary-earlier-why').textContent), /^This was one of the pages in El reloj de la montaña where you looked up the most words\. You read it on \d+\s[A-Z][a-z]+( \d{4})?\.$/);
  await page.evaluate(() => document.querySelector('button.diary-earlier-row').click());
  await page.waitFor(() => document.querySelector('.diary-again-text'), { message: 'the page' });
  const first = await pageAgain(page);
  assert.match(first.text, /rueda diminuta o un muelle brillante/);
  assert.deepEqual(first.underlined, [], 'nothing is marked');
  assert.equal(first.said, '');

  // A word pressed: its definition in the room under the page, which does not move.
  const top = () => page.evaluate(() => document.querySelector('.diary-again-definition').getBoundingClientRect().top);
  const before = await top();
  assert.equal(await page.evaluate(() => document.querySelector('.diary-again-definition').textContent), `${press} a word to see its definition.`);
  const word = await page.evaluate(() => window.__e2e.rect([...document.querySelectorAll('.diary-again-word')].find((x) => x.textContent === 'muelle')));
  await page.click(word.x, word.y);
  await page.waitFor(() => document.querySelector('.diary-again-definition b')?.textContent === 'muelle', { message: 'the word under the page' });
  assert.ok(Math.abs((await top()) - before) < 1, 'the room for the definition was kept');

  await page.clickButton('Show what I looked up', { within: '.diary' });
  await page.waitFor(() => document.querySelector('.was-looked-up'), { message: 'the words underlined' });
  const shown = await pageAgain(page);
  assert.deepEqual(shown.underlined, ['taller', 'rueda', 'diminuta', 'muelle']);
  assert.match(shown.said, /^The underlined words are the ones you looked up on .+\. Today you looked up muelle\.$/);
  await shot(page, `earlier-page-${press}`);

  // The next page starts with nothing marked, and is not the one of last week.
  await page.clickButton('Another page', { within: '.diary' });
  await page.waitFor(() => /abrigo/.test(document.querySelector('.diary-again-text').textContent), { message: 'another page' });
  assert.deepEqual((await pageAgain(page)).underlined, []);
  await page.waitFor(() => window.__e2e.button('Another page', '.diary'), { message: 'and round again' });
  await page.clickButton('Another page', { within: '.diary' });
  await page.waitFor(() => /muelle/.test(document.querySelector('.diary-again-text').textContent), { message: 'the first page again' });

  await page.clickButton('Reading log', { within: '.modal' });
  await page.waitFor(() => document.querySelector('.diary-days, .diary-day') && !document.querySelector('.diary-again-text'), { message: 'the list' });
  return page;
}

export async function phoneReadsAnEarlierPageAgain(ctx) {
  const page = await readAnEarlierPageAgain(ctx, {});
  // From a book that is not open, while another is: its text is read from the shelf, in a new visit.
  await page.escapeOut({ message: 'the Reading log closed' });
  await page.moreBooks();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the start page' });
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the start page, in a new visit' });
  await page.openBook(ctx.books.chapters);
  await page.waitFor(() => !window.__e2e.busy() && window.__e2e.words().length > 0, { message: 'the other book' });
  await page.openPlace('Reading log');
  await page.clickButton('All Spanish books', { within: '.diary' });
  await page.waitFor(() => document.querySelector('button.diary-earlier-row'), { timeout: 15_000, message: 'a page from a closed book' });
  await page.close();
}

export async function desktopReadsAnEarlierPageAgain(ctx) {
  await (await readAnEarlierPageAgain(ctx, { width: 1280, height: 800, mobile: false })).close();
}

/** With the book not on the device, there is no page to read again, and the days are there as before. */
export async function phoneOffersNoPageOfABookThatIsGone(ctx) {
  const gone = sessionsWithPages().map((session) => ({ ...session, book: 'Otro libro\nNadie', title: 'Otro libro' }));
  const page = await openSpanish(ctx, { stored: { 'hilight-diary': JSON.stringify(gone) } });
  await page.openPlace('Reading log');
  await page.clickButton('All Spanish books', { within: '.diary' });
  await page.waitFor(() => /Otro libro/.test(document.querySelector('.diary').textContent), { message: 'the days' });
  assert.equal(await page.evaluate(() => document.querySelector('.diary-earlier')), null);
  await page.close();
}

export async function phoneCoversComparedWithTheBookBeingRead(ctx) {
  const page = await openSpanish(ctx, { stored: { 'hilight-learning': 'es' } });
  await page.settled({ atLeast: 2500 });
  // Some words Known, so that the two books differ.
  for (const word of ['casa', 'puerta', 'agua']) {
    await page.markWord(word, 'Known');
  }
  await page.moreBooks();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the start page' });
  // Under "Start another book" the cover draws the comparison (R21 C): a green fill and the dashed line of the book
  // being read, no hint line and no sample cover; held, the numbers sit on the cover and nothing else changes.
  await page.waitFor(() => document.querySelector('.start-starter .start-compared'), { timeout: 30_000, message: 'a cover compared' });
  const atRest = await page.evaluate(() => {
    const row = document.querySelector('.start-starter');
    row.scrollIntoView({ block: 'center' });
    const cover = row.querySelector('.start-compared-cover');
    const fill = cover.querySelector('.start-compared-fill');
    const mark = cover.querySelector('.start-compared-mark');
    return {
      line: row.querySelector('.start-compared').firstChild.textContent,
      hint: document.querySelector('.start-compared-note') !== null || /see its number/.test(document.body.textContent),
      fill: fill ? fill.getBoundingClientRect().height / cover.getBoundingClientRect().height : null,
      mark: mark !== null,
      numbers: cover.querySelectorAll('.start-compared-number').length,
      rowHeight: row.getBoundingClientRect().height,
    };
  });
  assert.match(atRest.line, /^(Easier for you than El reloj|About as hard as El reloj for you|Harder for you than El reloj)$/);
  assert.equal(atRest.hint, false, 'no hint line and no sample cover');
  assert.ok(atRest.fill > 0 && atRest.fill <= 1, `the cover fills green up to how much is known (${atRest.fill})`);
  assert.ok(atRest.mark, 'the book being read has its line on the cover');
  assert.equal(atRest.numbers, 0, 'no numbers at rest');
  await page.settled({ atLeast: 300 });
  await shot(page, 'pg6-start');
  const cover = await page.evaluate(() => window.__e2e.rect(document.querySelector('.start-starter .start-compared-cover')));
  await page.longPress(cover.x, cover.y);
  await page.waitFor(() => document.querySelectorAll('.start-starter .start-compared-number').length === 2, { message: 'the numbers on the cover' });
  const held = await page.evaluate(() => {
    const row = document.querySelector('.start-starter');
    return {
      numbers: [...row.querySelectorAll('.start-compared-number')].map((n) => n.textContent),
      line: row.querySelector('.start-compared').firstChild.textContent,
      rowHeight: row.getBoundingClientRect().height,
      inside: [...row.querySelectorAll('.start-compared-number')].every((n) => {
        const c = row.querySelector('.start-compared-cover').getBoundingClientRect();
        const r = n.getBoundingClientRect();
        return r.top >= c.top - 0.5 && r.bottom <= c.bottom + 0.5 && r.left >= c.left - 0.5 && r.right <= c.right + 0.5;
      }),
    };
  });
  assert.ok(held.numbers.every((n) => /^(\d+|<1)%$/.test(n)), `two numbers: ${held.numbers}`);
  assert.ok(held.inside, 'the numbers sit inside the cover');
  assert.equal(held.line, atRest.line, 'the line under the title stays');
  assert.equal(held.rowHeight, atRest.rowHeight, 'the card keeps its height');
  await shot(page, 'pg6-start-held');
  assert.ok(await page.evaluate(() => document.querySelector('#upload-area:not(.hidden)') !== null), 'the long press opened nothing');
  // The starter's words were counted for this once: at the next visit its file is not read again.
  await page.reload();
  await page.waitFor(() => document.querySelector('.start-starter .start-compared'), { timeout: 10_000, message: 'the cover compared at the next visit' });
  assert.equal(await page.evaluate(() => document.querySelector('.start-starter .start-compared').firstChild.textContent), atRest.line, 'the same comparison');
  assert.deepEqual(await page.evaluate(() => performance.getEntriesByType('resource').map((r) => r.name).filter((name) => name.includes('/starters/'))), [], 'no starter book fetched again');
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
  assert.deepEqual(shown, { title: 'End of El reloj de la montaña', firstPage: false });
  await page.close();
}


/** On a computer: Vocabulary's note, the Diary's Over time and the book end's first page fit the column and the page. */
export async function desktopProgressFitsTheColumn(ctx) {
  const page = await openSpanish(ctx, { stored: { 'hilight-diary': JSON.stringify(pastSittings()), 'hilight-learning': 'es' }, size: { width: 1280, height: 800, mobile: false } });
  await page.settled({ atLeast: 2500 });
  await page.openPlace('Vocabulary');
  await page.waitFor(() => document.querySelector('#vocab-panel.open .vt-share-began-label'), { timeout: 30_000, message: 'the share of the book known' });
  const inside = await page.evaluate(() => {
    const panel = document.querySelector('#vocab-panel').getBoundingClientRect();
    const box = document.querySelector('#vocab-panel .vt-share').getBoundingClientRect();
    return box.left >= panel.left && box.right <= panel.right;
  });
  assert.ok(inside, 'the share block stays inside the column');
  await shot(page, 'desktop-pg4-vocabulary');
  await page.clickButton('Close', { within: '#footline' });
  await page.openPlace('Reading log');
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
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-mark-rest-yes'), { message: 'Mark Known' });
  await page.evaluate(() => window.__e2e.root().querySelector('.hl-mark-rest-yes').click());
  // Names stay unknown: the app never marks a name on its own (R20 L6).
  await page.waitFor(() => window.__e2e.counts().known > 0 && window.__e2e.words().every((s) => s.dataset.level !== '0' || /^\p{Lu}/u.test(s.textContent)), { message: 'chapter one known' });
  await page.goToChapter('La montaña');
  await page.evaluate(() => {
    const s = window.__e2e.scroller();
    s.scrollTop = s.scrollHeight;
  });
  // The first page then and today is under Show your words and what’s next (SP5): the first chapter end showed its words already.
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-book-end .hl-end-toggle'), { timeout: 10_000, message: 'the end of the book' });
  await page.evaluate(() => window.__e2e.root().querySelector('.hl-end-toggle[aria-expanded="false"]')?.click());
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-first-page'), { timeout: 10_000, message: 'the first page then and today' });
  await page.evaluate(() => window.__e2e.root().querySelector('.hl-book-end').scrollIntoView({ block: 'start' }));
  await page.settled({ atLeast: 400 });
  const first = await page.evaluate(() => window.__e2e.root().querySelector('.hl-first-page-text').textContent);
  assert.match(first, /^Marta vivía en una casa pequeña junto al río\./, 'the story, not its heading');
  await shot(page, 'desktop-pg7-book-end');
  // The book is finished now, so no book is being read: the starter is offered with nothing to compare it with
  // (phoneCoversComparedWithTheBookBeingRead draws the comparison).
  await page.moreBooks();
  await page.waitFor(() => document.querySelector('.start-starter'), { timeout: 30_000, message: 'the starter offered' });
  await page.evaluate(() => document.querySelector('.start-starter').closest('.start-tile').scrollIntoView({ block: 'center' }));
  await page.settled({ atLeast: 300 });
  assert.equal(await page.evaluate(() => document.querySelector('.start-compared')), null, 'nothing compared with a finished book');
  await shot(page, 'desktop-pg6-start');
  await page.close();
}
