/**
 * The reader's words are counted one way on every screen, before and after a book joins word forms under their
 * dictionary form (R22 lucia-2, graham-3, hana-1 and 2, mats-5, priya-3: 2,450 in Vocabulary, 2,396 in the backup and
 * 2,311 in the search box; All 855 beside Known 628 + Learning 332; "skolen" not found once joined under skole).
 *
 * A Spanish reader, as an older version left them: preguntaba and preguntó, both Learning (forms of preguntar in the
 * small test table, fixtures/form-tables.mjs), bajar Known and its form bajó Learning (kept apart: different levels),
 * and perro, gato and mesa. Read on the start page with no book open (the table not in use yet), then the book opens
 * and the table joins the two forms of preguntar, and everything is read again: Vocabulary's search field, its level
 * buttons and its level totals, the backup's message, and Practice's count of the words due.
 *
 * And the language picked under "I am learning" sticks, and Continue reading opens that language's book (R22 hana-3).
 */
import assert from 'node:assert/strict';

export const knownDefects = {};
export const timeouts = { countsAgreeBeforeAndAfterABookJoinsForms: 180_000 };

const DAY = 24 * 60 * 60 * 1000;

const tableInUse = (page) => page.waitFor(() => performance.getEntriesByName('hilight forms es', 'measure').length > 0, { timeout: 15_000, message: 'the Spanish table in use' });

const putWords = (page, rows) =>
  page.evaluate(
    (rows) =>
      new Promise((resolve, reject) => {
        const open = indexedDB.open('hilight-vocab');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const tx = open.result.transaction('words', 'readwrite');
          for (const row of rows) tx.objectStore('words').put(row);
          tx.oncomplete = () => {
            open.result.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
    rows,
  );

/** Read on in the book a little, so that the start page follows its language. */
async function readSome(page) {
  await page.evaluate(() => {
    const s = window.__e2e.scroller();
    s.scrollTop = s.scrollHeight / 3;
  });
  await page.settled({ atLeast: 800 });
}

/** To the start page, with no book open. */
async function toStartPage(page) {
  await page.moreBooks();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden) .home') || null, { message: 'the start page' });
  await page.settled({ atLeast: 300 });
}

/** Vocabulary from the start page: the search field's count, each level button's count, and each level's total. */
async function readVocabulary(page) {
  await page.clickButton('Vocabulary', { within: '#upload-area' });
  await page.waitFor(() => document.querySelector('#vocab-panel.open .vb-row'), { message: 'Vocabulary listed' });
  await page.settled({ atLeast: 400 });
  const read = () =>
    page.evaluate(() => ({
      search: document.querySelector('#vocab-panel .vocab-search')?.getAttribute('placeholder') ?? '',
      buttons: [...document.querySelectorAll('#vocab-panel .vt-level-row button')].map((b) => b.getAttribute('aria-label')),
      total: document.querySelector('#vocab-panel .vt-level-total-count')?.textContent.replace(/\s+/g, ' ').trim() ?? null,
      rows: [...document.querySelectorAll('#vocab-panel .vb-row')].map((r) => r.dataset.key ?? r.dataset.word),
    }));
  const all = await read();
  const totals = {};
  for (const name of ['Learning', 'Known']) {
    await page.clickButton(`${name}, `, { within: '#vocab-panel .vt-level-row', partial: true });
    await page.waitFor((n) => document.querySelector('#vocab-panel .vt-level-total-count')?.textContent.includes(n) || null, { message: `the ${name} total` }, name);
    totals[name] = Number((await read()).total.match(/^([\d,]+)/)[1].replace(/,/g, ''));
    await page.clickButton('All', { within: '#vocab-panel .vt-level-row' });
    await page.settled({ atLeast: 200 });
  }
  // A form found by its spelling, also once it is listed under its dictionary form.
  const search = async (text) => {
    await page.evaluate((t) => {
      const input = document.querySelector('#vocab-panel .vocab-search');
      input.value = t;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }, text);
    await page.settled({ atLeast: 400 });
    const rows = (await read()).rows;
    await page.evaluate(() => {
      const input = document.querySelector('#vocab-panel .vocab-search');
      input.value = '';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await page.settled({ atLeast: 200 });
    return rows;
  };
  const found = await search('preguntó');
  await page.key('Escape');
  await page.waitFor(() => !document.querySelector('#vocab-panel.open'), { message: 'Vocabulary closed' });
  const count = (label) => Number(all.buttons.find((b) => b?.startsWith(`${label}, `))?.match(/, ([\d,]+)$/)?.[1].replace(/,/g, '') ?? NaN);
  // The language is named with the count, as Practice names it (R23 nina-2).
  return { listed: Number(all.search.match(/Search ([\d,]+) Spanish words?/)?.[1].replace(/,/g, '') ?? NaN), buttons: { Learning: count('Learning'), Known: count('Known') }, totals, found };
}

/** Back up now from Home, beside Backups until there is a backup and then in Backups: how many words its message says the file holds. */
async function backupCount(page) {
  const onHome = await page.evaluate(() => window.__e2e.button('Back up now', '.home-backups') !== null);
  if (!onHome) await page.clickButton('Backups', { within: '.home-backups', partial: true, reveal: true });
  await page.clickButton('Back up now', { reveal: true });
  const said = await page.waitFor(() => document.body.innerText.match(/holds ([\d,]+) words?/)?.[1] ?? null, { message: 'the backup message' });
  if (!onHome) await page.escapeOut();
  return Number(said.replace(/,/g, ''));
}

/**
 * Practice from the start page: what Start says with 5 chosen (the due words and those never practised, up to 5) and
 * with All chosen (the due ones only). The start screen shows no count of the words due since TP7.
 */
async function practiceDue(page) {
  await page.clickButton('Choose words to practise', { within: '#upload-area', reveal: true });
  await page.waitFor(() => document.querySelector('.practice-content:is([open], .practice-column) .practice-sources'), { message: 'Practice' });
  await page.clickButton('5', { within: '.practice-size' });
  const five = await page.evaluate(() => document.querySelector('.practice-start')?.textContent.trim() ?? '');
  await page.clickButton('All', { within: '.practice-size' });
  const start = await page.evaluate(() => document.querySelector('.practice-start')?.textContent.trim() ?? '');
  await page.escapeOut();
  return { five, start };
}

export async function countsAgreeBeforeAndAfterABookJoinsForms(ctx) {
  const page = await ctx.newPage({ formTables: 'small' });
  await page.goto(ctx.appUrl);
  await page.evaluate(() => localStorage.setItem('hilight-fetch-ahead', 'off'));
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  await page.waitForBook();
  await readSome(page);
  await toStartPage(page);
  const dir = ctx.tempDir('downloads');
  await page.allowDownloads(dir);
  await putWords(page, [
    { language: 'es', word: 'preguntaba', level: 1 },
    { language: 'es', word: 'preguntó', level: 1 },
    { language: 'es', word: 'bajar', level: 2 },
    { language: 'es', word: 'bajó', level: 1 },
    { language: 'es', word: 'perro', level: 1 },
    { language: 'es', word: 'gato', level: 2 },
    { language: 'es', word: 'mesa', level: 2 },
  ]);
  // perro is due; preguntaba's turn comes tomorrow; preguntó and bajó were never practised.
  await page.evaluate((day) => {
    const now = Date.now();
    return window.__e2e.givePractice({ es: { perro: { box: 1, due: now - day }, preguntaba: { box: 2, due: now + day } } });
  }, DAY);
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden) .home') || null, { message: 'the start page' });
  await page.settled({ atLeast: 500 });

  const problems = [];
  const agree = (when, v, backup) => {
    const parts = v.totals.Learning + v.totals.Known;
    if (v.listed !== parts) problems.push(`${when}: "Search ${v.listed} words", and the level totals ${v.totals.Learning} + ${v.totals.Known}`);
    if (v.buttons.Learning !== v.totals.Learning || v.buttons.Known !== v.totals.Known) problems.push(`${when}: the level buttons ${JSON.stringify(v.buttons)}, and the totals ${JSON.stringify(v.totals)}`);
    if (backup !== v.listed) problems.push(`${when}: the backup holds ${backup} words, Vocabulary says ${v.listed}`);
  };

  const before = await readVocabulary(page);
  agree('before the book', before, await backupCount(page));
  assert.equal(before.listed, 7, 'seven words before the forms are known');
  const duesBefore = await practiceDue(page);
  // 1 due and 2 never practised.
  assert.equal(duesBefore.five, 'Start with 3 words');
  assert.equal(duesBefore.start, 'Start with 1 word');

  // The book opens, the table comes into use, and the two forms of preguntar are joined, which is said.
  await page.clickButton('Continue reading');
  await page.waitForBook();
  await tableInUse(page);
  // bajó (Learning) and bajar (Known) had different levels, so they join at once with their Undo (PR 742, 10 Dec); the
  // forms listed under their dictionary forms are said too. Both are the update's changes, rows of the one What's new
  // card, shown together once the work is done (Ane, 21 Dec 2026: no parade of messages one after another).
  const card = await page.waitFor(() => {
    const text = document.querySelector('.what-changed')?.innerText ?? '';
    return /had different levels/.test(text) && /listed under/.test(text) ? text : null;
  }, { message: 'the What’s new card with both changes' });
  assert.match(card, /Forms of “bajar” had different levels\. They are now all Known, the higher level\./);
  // preguntaba and preguntó under preguntar, bajó under bajar.
  assert.match(card, /3 saved Spanish words are now listed under their dictionary forms, such as (preguntaba under preguntar|preguntó under preguntar|bajó under bajar)\./);
  // It names no place: its button opens the words (R23 nina-3).
  assert.doesNotMatch(card, /Backups, under Recent changes/);
  // The line lies over nothing on the card.
  assert.equal(await page.evaluate(() => document.querySelector('.toast-area')?.childElementCount ?? 0), 0, 'nothing in the line while the card is up');
  // A step on the page leaves the card's rows as they are: the card goes when the reader closes it.
  await page.key('ArrowDown');
  await page.settled({ atLeast: 300 });
  assert.match(await page.evaluate(() => document.querySelector('.what-changed')?.innerText ?? ''), /listed under their dictionary forms/, 'the row stays after a step');
  await page.clickButton('Show the words', { within: '.what-changed' });
  await page.waitFor(() => document.querySelector('.copies-change [aria-expanded="true"]') || null, { message: 'Backups open at the change, its words shown' });
  assert.match(await page.evaluate(() => document.querySelector('.copies-change:has([aria-expanded="true"])')?.textContent ?? ''), /listed under their dictionary forms|listed under its dictionary form/);
  await page.escapeOut();
  await page.evaluate(() => document.querySelector('.what-changed .frame-close')?.click());
  await page.waitFor(() => document.querySelector('.what-changed') === null, { message: 'the card closed' });
  await page.escapeOut();
  await toStartPage(page);

  const after = await readVocabulary(page);
  agree('after the book', after, await backupCount(page));
  // preguntar, bajar (bajó joined to it, at the level further along), perro, gato, mesa.
  assert.deepEqual(after.totals, { Learning: 2, Known: 3 });
  assert.ok(after.found.includes('preguntar'), `a search for preguntó finds preguntar (${after.found})`);
  const duesAfter = await practiceDue(page);
  // 1 due, perro: the two forms of preguntar are one word now, its turn tomorrow (preguntaba's), and bajó, never
  // practised, joined bajar at Known (PR 742), which is not practised.
  assert.equal(duesAfter.five, 'Start with 1 word');
  assert.deepEqual(problems, [], 'every screen counts the same words');
  await page.close();
}

export async function thePickedLanguageSticksAndContinueReadingOpensItsBook(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  await page.waitForBook();
  await readSome(page);
  await toStartPage(page);
  const pill = () => page.evaluate(() => document.querySelector('.app-header [aria-label^="Language you are learning"]')?.getAttribute('aria-label') ?? '');
  assert.match(await pill(), /Spanish/);
  await page.choose('Language you are learning', 'fr', { within: '.app-header' });
  await page.settled({ atLeast: 500 });
  assert.match(await pill(), /French/);
  // The menu lists the reader's own languages first, the one chosen last at the top and marked, then a band and the
  // rest in the app's order (R23 nina-1).
  await page.evaluate(() => document.querySelector('.app-header [aria-label^="Language you are learning"]').click());
  const menu = await page.waitFor(
    () => {
      const box = document.querySelector('.app-header .ink-menu');
      if (!box) return null;
      const rows = [...box.querySelectorAll('.ink-menu-option, .ink-menu-gap')].map((el) => (el.classList.contains('ink-menu-gap') ? '|' : el.dataset.value + (el.getAttribute('aria-checked') === 'true' ? '*' : '')));
      const chosen = box.querySelector('[aria-checked="true"]').getBoundingClientRect();
      const card = box.getBoundingClientRect();
      return { rows, inView: chosen.top >= card.top && chosen.bottom <= card.bottom };
    },
    { message: 'the language menu' },
  );
  assert.deepEqual(menu.rows.slice(0, 4), ['fr*', 'es', '|', 'en'], 'French, then Spanish, then the rest');
  assert.equal(menu.inView, true, 'the chosen language is in view');
  await page.key('Escape');
  // No French book: Continue reading does not open the Spanish one.
  assert.equal(await page.evaluate(() => [...document.querySelectorAll('button')].some((b) => b.textContent.trim().startsWith('Continue reading'))), false, 'no Continue reading for a language with no book');
  // Opened again: still French.
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden) .home') || null, { message: 'the start page' });
  await page.settled({ atLeast: 500 });
  assert.match(await pill(), /French/, 'the language picked stays after the app is opened again');
  await page.close();
}

/** The Spanish book open, with five Learning words saved, two of them in the book. `beforeReload` runs before the page is loaded with them. */
async function openWithLearningWords(ctx, size, beforeReload = async () => {}) {
  const page = await ctx.newPage(size);
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  await page.waitForBook();
  await readSome(page);
  await putWords(page, ['casa', 'ventana', 'barco', 'nube', 'queso'].map((word) => ({ language: 'es', word, level: 1 })));
  await beforeReload(page);
  await page.reload();
  await page.waitForBook();
  return page;
}

const vocabularyListed = async (page) => {
  await page.openPlace('Vocabulary');
  await page.waitFor(() => document.querySelector('#vocab-panel.open .vb-row'), { message: 'Vocabulary listed' });
};

/**
 * "Show all" beside "5 Learning words" lists those 5, not every word of the book (simulated readers, 25 Dec 2026), and
 * the button is still under the finger, now to go back to this book.
 */
async function showAllKeepsTheLevel(ctx, size) {
  const page = await openWithLearningWords(ctx, size);
  await vocabularyListed(page);
  await page.clickButton('Learning, ', { within: '#vocab-panel .vt-level-row', partial: true });
  const listed = () => page.evaluate(() => [...document.querySelectorAll('#vocab-panel .vb-row')].map((r) => r.dataset.key).sort());
  const button = (label) => page.waitFor((name) => {
    const b = document.querySelector('#vocab-panel .vt-showing button');
    return b?.textContent.trim() === name ? window.__e2e.rect(b) : null;
  }, { message: `"${label}"` }, label);
  await page.settled({ atLeast: 300 });
  const showAll = await button('Show all 5');
  assert.deepEqual(await listed(), ['casa', 'ventana'], "this book's Learning words");
  if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/show-all-before-${size.width}.png`);
  await page.click(showAll.x, showAll.y);
  await page.settled({ atLeast: 300 });
  const back = await button('Only this book');
  if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/show-all-after-${size.width}.png`);
  assert.deepEqual(await listed(), ['barco', 'casa', 'nube', 'queso', 'ventana'], 'every Learning word');
  assert.ok(Math.abs(back.y - showAll.y) <= 1 && back.left <= showAll.x && back.right >= showAll.x, `the button stays under the finger (${JSON.stringify([showAll, back])})`);
  await page.click(showAll.x, showAll.y);
  await button('Show all 5');
  assert.deepEqual(await listed(), ['casa', 'ventana'], "this book's again");
  await page.close();
}

export async function smallPhoneShowAllKeepsTheLevel(ctx) {
  await showAllKeepsTheLevel(ctx, { width: 320, height: 640 });
}

export async function phoneShowAllKeepsTheLevel(ctx) {
  await showAllKeepsTheLevel(ctx, { width: 390, height: 844 });
}

export async function laptopShowAllKeepsTheLevel(ctx) {
  await showAllKeepsTheLevel(ctx, { width: 1280, height: 800 });
}

/**
 * "Practise 2 words" is there as soon as the words are listed: it needs the practice records, and when it came after
 * the list it moved everything under it 52 px down. No idle moment comes here, so nothing has been read ahead.
 */
export async function phonePractiseButtonComesWithTheList(ctx) {
  const page = await openWithLearningWords(ctx, { width: 390, height: 844 }, (page) =>
    page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: 'window.requestIdleCallback = () => 0;' }),
  );
  await vocabularyListed(page);
  assert.equal(await page.evaluate(() => document.querySelector('#vocab-panel .vt-practise-label')?.textContent), 'Practise 2 words');
  await page.close();
}
