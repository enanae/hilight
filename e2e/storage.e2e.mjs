/** What survives a reload, a backup round trip, and a reload with no network (phone size). */
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { addFromCopy, closeSettings, openCopies, openSettingsAt } from './lib/settings.mjs';
import { downloadedJson } from './lib/downloads.mjs';

// Marked in the word panel, which is then closed so the page is left as a reader would leave it.
async function markAndClose(page, word, nth = 0) {
  await page.markWord(word, 'Learning', { nth });
  await page.key('Escape');
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'the word panel closed' });
}

async function openSpanish(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  return page;
}

async function marginTap(page, side) {
  const box = await page.evaluate(() => window.__e2e.rect(window.__e2e.scroller()));
  // 12 px in: the outer few pixels can be the scroller's overlay scrollbar for a moment after a jump, which takes the tap.
  await page.click(side === 'right' ? box.right - 12 : box.left + 12, box.top + box.height / 2);
}

export const knownDefects = {};

/** The first word of the page not more than half hidden at the top (the place the reader keeps), and where it stands. */
function firstWordAtTheTop(page) {
  return page.evaluate(() => {
    const top = window.__e2e.scroller().getBoundingClientRect().top;
    const words = window.__e2e.words();
    const index = words.findIndex((w) => {
      const r = w.getBoundingClientRect();
      return r.height > 0 && r.top + r.height / 2 > top;
    });
    const r = words[index].getBoundingClientRect();
    return { index, text: words[index].textContent, fromTop: r.top - top, height: r.height };
  });
}

export async function reloadRestoresBookPlaceAndWords(ctx) {
  const page = await openSpanish(ctx);
  // Into the second file, then two screens down.
  await page.goToChapter('El puente', { message: 'chapter 2' });
  await page.waitFor(() => window.__e2e.root().querySelector('#cap2') && !window.__e2e.busy(), { message: 'chapter 2 shown' });
  for (let i = 0; i < 2; i++) {
    const before = await page.evaluate(() => window.__e2e.scroller().scrollTop);
    await marginTap(page, 'right');
    await page.waitFor((b) => window.__e2e.scroller().scrollTop > b, { message: 'paged forward' }, before);
  }
  const word = await page.evaluate(() => {
    const h = window.__e2e;
    const span = h.words().find((s) => h.inView(s) && s.textContent.length > 4 && s.dataset.level === '0');
    return { word: span.dataset.word, text: span.textContent, nth: h.words(span.textContent).indexOf(span) };
  });
  await markAndClose(page, word.text, word.nth);
  await page.waitFor((w) => window.__e2e.levelsOf(w).every((l) => l === '1'), { message: `"${word.word}" learning` }, word.word);
  const before = await firstWordAtTheTop(page);
  // The level is written to IndexedDB in the background; a moment for it, as a reader would take.
  await page.settled({ atLeast: 300 });

  await page.reload();
  await page.waitForBook();
  // The end of the tale above the place counts its words after the page is shown, and its line can grow by a line
  // as the count comes in. The held place puts the page back before the next paint (place-hold.ts), so the reader
  // never sees it move; a script run in between does (25 px, 1 run in 2 under load, 16 Dec 2026). So the place is
  // read once that count is in and the page is still.
  await page.waitFor(() => ![...window.__e2e.root().querySelectorAll('.hl-part-end-row')].some((row) => row.shadowRoot?.textContent.includes('Counting the words')), { message: 'the end of the tale above counted' });
  await page.settled();
  const after = await page.evaluate((w) => ({
    chapter2: window.__e2e.root().querySelector('#cap2') !== null,
    levels: window.__e2e.levelsOf(w),
  }), word.word);
  const top = await firstWordAtTheTop(page);
  assert.ok(after.chapter2, 'the second file is shown again');
  // The place is its first word and how far down its line sat (reader.ts, ReadingPlace.lineShift, PR 838): the page
  // opens exactly as it was left, with the same word at the same height.
  assert.equal(top.index, before.index, `the same first word (${before.text} before, ${top.text} after)`);
  assert.ok(Math.abs(top.fromTop - before.fromTop) <= 2, `that word as far down as before (${Math.round(before.fromTop)} px before, ${Math.round(top.fromTop)} px after)`);
  assert.ok(after.levels.length > 0 && after.levels.every((l) => l === '1'), `"${word.word}" is still learning (${after.levels})`);
}

export async function backupAndImport(ctx) {
  const page = await openSpanish(ctx);
  await markAndClose(page, 'casa');
  await page.waitFor(() => window.__e2e.levelsOf('casa').every((l) => l === '1'), { message: '"casa" learning' });

  const downloads = ctx.tempDir('downloads');
  await page.allowDownloads(downloads);
  // Copies are saved and opened in Copies of your words (story KW5), reached from Settings' Data page.
  await openCopies(page);
  await page.clickButton('Back up now', { within: '.copies-place' });
  const { name: file, path, contents: backup } = await downloadedJson(downloads);
  assert.match(file, /^HiLight words, .+, \d{1,2} \w{3} \d{4}, \d{2}\.\d{2}\.json$/);
  const text = JSON.stringify(backup);
  assert.ok(text.includes('"casa"'), 'the backup holds "casa"');
  await closeSettings(page);

  // Everything the app stored is cleared; the book is opened again and the backup imported.
  await page.clearStorage();
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the start screen after clearing storage' });
  await page.openBook(ctx.books.spanish);
  assert.deepEqual([...new Set(await page.evaluate(() => window.__e2e.levelsOf('casa')))], ['0'], 'after clearing, "casa" is unknown');
  // The place in the book was stored again as the page unloaded, so this device counts as one that read before
  // (what-changed.ts) and shows "Where things moved" once, over the footline.
  if (await page.evaluate(() => window.__e2e.button('Back to the book') !== null)) await page.clickButton('Back to the book');
  await openCopies(page);
  // What the copy would do is shown first (story KW3); then said under the buttons (round A, MA4).
  const notice = await addFromCopy(page, path);
  assert.doesNotMatch(notice, /could not|not a backup/i, `the import succeeded: "${notice}"`);
  await page.waitFor(() => window.__e2e.levelsOf('casa').every((l) => l === '1'), { message: `"casa" learning again after the import (notice: ${notice})` });
}

export async function offlineReload(ctx) {
  const page = await openSpanish(ctx);
  // The service worker installs its files and takes control of the page.
  await page.waitFor(() => navigator.serviceWorker?.controller !== null && navigator.serviceWorker?.controller !== undefined, {
    timeout: 15_000,
    message: 'the service worker controls the page',
  });
  await page.setOffline(true);
  await ctx.server.stop();
  await page.reload();
  await page.waitForBook();
  const shown = await page.evaluate(() => ({
    toolbar: window.__e2e.button('Menu', '#footline') !== null,
    text: window.__e2e.content().textContent.includes('Marta vivía'),
  }));
  assert.ok(shown.toolbar, 'the app is shown');
  assert.ok(shown.text, 'the book is shown');
  await page.setOffline(false);
}

/**
 * The language data files the page fetches by name (word families, grammar tables) are kept by the service worker, so
 * the Family tab and the grammar tables work offline after the browser's own short cache has let them go (17 Dec 2026).
 */
export async function languageDataFilesWorkOffline(ctx) {
  const page = await openSpanish(ctx);
  await page.waitFor(() => navigator.serviceWorker?.controller != null, { timeout: 15_000, message: 'the service worker controls the page' });
  const files = ['families/es.json.gz', 'forms/paradigms.es.txt.gz'];
  const fetchAll = (cache) =>
    page.evaluate(
      async (names, mode) => Promise.all(names.map((name) => fetch(new URL(name, document.baseURI), { cache: mode }).then((r) => r.status, () => 'failed'))),
      files,
      cache,
    );
  assert.deepEqual(await fetchAll('default'), [200, 200], 'fetched online');
  // A copy is written after the page has its answer.
  await page.waitFor(
    async (names) => (await Promise.all(names.map((name) => caches.match(new URL(name, document.baseURI).href)))).every(Boolean),
    { timeout: 10_000, message: 'both files kept' },
    files,
  );
  await page.setOffline(true);
  await ctx.server.stop();
  await page.reload();
  await page.waitForBook();
  // Past the browser's own cache, as on a phone hours later.
  assert.deepEqual(await fetchAll('no-store'), [200, 200], 'the kept copies answer offline');
  await page.setOffline(false);
}

/**
 * A first visit keeps the lists of the language being read (its own definitions, usual senses, expressions) and no
 * other language's: those of all 21 were downloaded for every reader, about half of the background download (22 Dec
 * 2026). The Danish definitions, not used yet, answer offline too.
 */
export async function onlyTheListsOfTheLanguageReadAreKept(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('.start-language .ink-pill'), { message: 'the start page' });
  await page.choose('Language you are learning', 'da', { within: '.start-language' });
  await page.clickButton('Start with a free book', { within: '#upload-area' });
  await page.waitFor(() => document.querySelector('.reader-area.open') && !window.__e2e.busy(), { timeout: 30_000, message: 'the Danish starter book open' });
  const keptDefinitions = () =>
    page.evaluate(async () => {
      const name = (await caches.keys()).find((cache) => cache.startsWith('hilight-app-'));
      const kept = name ? (await (await caches.open(name)).keys()).map((request) => request.url) : [];
      // With a language's code: the code that finds expressions on the page may be a file named expressions too. The
      // eight letters of its build are read whole, as they can look like a code themselves (expressions-xc-7Inwz.js).
      return kept.filter((url) => /\/(glosses|expressions)-[a-z]{2}(-[a-z]+)*-[\w-]{8}\.js/.test(url));
    });
  let kept = [];
  for (const deadline = Date.now() + 20_000; Date.now() < deadline; await sleep(200)) {
    kept = await keptDefinitions();
    if (kept.filter((url) => /-da-/.test(url)).length === 3) break;
  }
  assert.equal(kept.filter((url) => /-da-/.test(url)).length, 3, `the Danish definitions and expressions are kept (${kept.join(', ') || 'nothing'})`);
  assert.deepEqual(kept.filter((url) => !/-da-/.test(url)), [], 'no other language’s');

  await page.setOffline(true);
  await ctx.server.stop();
  await page.reload();
  await page.waitForBook();
  const answers = await page.evaluate((urls) => Promise.all(urls.map((url) => fetch(url, { cache: 'no-store' }).then((r) => r.status, () => 'failed'))), kept);
  assert.deepEqual(answers, [200, 200, 200], 'the kept lists answer offline');
  await page.setOffline(false);
}

/**
 * Safe updates (safety epic, S14): a reader on version A with saved words, a
 * place and a setting; version B is published (a new sw.js, as every release
 * makes); "Reload to update" brings it in, and the words, the place and the
 * setting are all still there, with B's worker in charge.
 */
export async function anUpdateKeepsWordsPlaceAndSettings(ctx) {
  const page = await openSpanish(ctx);
  await page.waitFor(() => navigator.serviceWorker?.controller != null, { timeout: 15_000, message: 'version A\'s worker controls the page' });
  // Version A is recorded as one that started well, so it is the version to go back to and its files stay
  // (service-worker.js, started). On the first visit that depends on whether its worker took over before the start was
  // reported, so on a slow computer it was recorded and on a fast one not: said here, it is so every time.
  await page.evaluate(() => navigator.serviceWorker.controller.postMessage({ type: 'started' }));
  await page.evaluate(() => {
    localStorage.setItem('hilight-theme', 'sepia');
    document.documentElement.dataset.theme = 'sepia';
  });
  for (let i = 0; i < 2; i++) {
    const before = await page.evaluate(() => window.__e2e.scroller().scrollTop);
    await marginTap(page, 'right');
    await page.waitFor((b) => window.__e2e.scroller().scrollTop > b, { message: 'paged forward' }, before);
  }
  const word = await page.evaluate(() => {
    const h = window.__e2e;
    const span = h.words().find((s) => h.inView(s) && s.textContent.length > 4 && s.dataset.level === '0');
    return { word: span.dataset.word, text: span.textContent, nth: h.words(span.textContent).indexOf(span) };
  });
  await markAndClose(page, word.text, word.nth);
  await page.waitFor((w) => window.__e2e.levelsOf(w).every((l) => l === '1'), { message: `"${word.word}" learning` }, word.word);
  // A mark shows no message since PR 658 (Ane, 9 Dec): nothing stands in front of the offer to update.
  const before = await page.evaluate(() => window.__e2e.scroller().scrollTop);
  await page.settled({ atLeast: 300 });

  const worker = join(ctx.buildDir, 'sw.js');
  const versionA = readFileSync(worker, 'utf8');
  const cacheA = versionA.match(/hilight-app-[0-9a-f]+/)[0];
  const cacheB = `${cacheA.slice(0, -4)}b0b0`;
  try {
    writeFileSync(worker, versionA.replaceAll(cacheA, cacheB));
    await page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r.update()));
    await page.waitFor(() => [...document.querySelectorAll('button')].some((b) => b.textContent.includes('Reload to update')) || null, { timeout: 20_000, message: 'Reload to update' });
    // A message that came up on its own takes no press in its first half second (unasked.ts): read first, as a reader does.
    await page.settled({ atLeast: 600 });
    await page.clickButton('Reload to update');
    await page.waitFor((c) => caches.keys().then((keys) => keys.includes(c)), { timeout: 15_000, message: 'version B\'s files are stored' }, cacheB);
    await page.waitForBook();
    // The place is held while the page settles (reader.ts, holdPlace): the chapter's end is drawn a frame after the
    // text, and the restored word reaches the top of the screen once there is room below it.
    await page.waitFor((b) => Math.abs(window.__e2e.scroller().scrollTop - b) < 30, { timeout: 3000, message: 'the place restored' }, before).catch(() => {});
    const after = await page.evaluate(
      (w, a) => Promise.all([caches.keys(), window.__e2e.levelsOf(w), window.__e2e.scroller().scrollTop, document.documentElement.dataset.theme]).then(([keys, levels, scrollTop, theme]) => ({
        earlierKept: keys.includes(a),
        levels,
        scrollTop,
        theme,
      })),
      word.word,
      cacheA,
    );
    assert.ok(after.earlierKept, 'version A, which started well, is kept to go back to');
    assert.ok(after.levels.length > 0 && after.levels.every((l) => l === '1'), `"${word.word}" is still learning (${after.levels})`);
    assert.ok(Math.abs(after.scrollTop - before) < 30, `the place is kept (${Math.round(before)} before, ${Math.round(after.scrollTop)} after)`);
    assert.equal(after.theme, 'sepia', 'the setting is kept');
  } finally {
    writeFileSync(worker, versionA);
  }
}

/**
 * Bug check (8 Dec): a new version arriving while a word's sheet was open on a phone put "Reload to update" under the
 * sheet, where it could not be seen or pressed. It shows in the line just above the sheet, as the panel's own
 * messages do, and works from there.
 */
export async function anUpdateWhileAWordSheetIsOpenShowsAboveTheSheet(ctx) {
  const page = await openSpanish(ctx);
  await page.waitFor(() => navigator.serviceWorker?.controller != null, { timeout: 15_000, message: 'the worker controls the page' });
  const word = await page.wordRect('casa', 0, { scroll: true });
  await page.longPress(word.x, word.y);
  await page.waitFor(() => window.__e2e.popup() !== null, { message: "the word's sheet" });
  await page.settled({ atLeast: 300 });

  const worker = join(ctx.buildDir, 'sw.js');
  const versionA = readFileSync(worker, 'utf8');
  const cacheA = versionA.match(/hilight-app-[0-9a-f]+/)[0];
  const cacheB = `${cacheA.slice(0, -4)}d0d0`;
  try {
    writeFileSync(worker, versionA.replaceAll(cacheA, cacheB));
    await page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r.update()));
    const offer = await page.waitFor(
      () => {
        const button = window.__e2e.button('Reload to update');
        if (!button) return null;
        const r = button.getBoundingClientRect();
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return { seen: button.contains(hit), onSheet: button.closest('.hl-popup') !== null, sheetOpen: window.__e2e.popup() !== null };
      },
      { timeout: 20_000, message: 'Reload to update offered' },
    );
    assert.ok(offer.sheetOpen, 'the sheet is still open');
    assert.ok(offer.onSheet, 'the offer is in the line above the sheet');
    assert.ok(offer.seen, 'nothing covers the offer');
    await page.clickButton('Reload to update');
    await page.waitFor((c) => caches.keys().then((keys) => keys.includes(c)), { timeout: 15_000, message: "the new version's files are stored" }, cacheB);
    await page.waitForBook();
  } finally {
    writeFileSync(worker, versionA);
  }
}

/**
 * R22 ruth-3: "A new version of HiLight is ready" took the place of the backup warning, and after Reload to update the
 * warning never came back. Here the reminder is due (260 words changed, none in a backup, over a week ago) and was
 * marked shown by an older build a minute before; the update comes and the reader reloads at once. After the reload the
 * reminder still waits, and the chapter end asks it.
 */
export async function aBackupWarningComesBackAfterReloadToUpdate(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.evaluate(() => {
    const now = Date.now();
    localStorage.setItem('hilight-backup-reminder', JSON.stringify({ changed: 260, reminded: 260, since: now - 9 * 86_400_000, remindedAt: now - 60_000 }));
    // The note that this browser may delete the words was answered: the chapter end's one request is the reminder.
    localStorage.setItem('hilight-keep-data-note', 'answered');
  });
  await page.reload();
  await page.openBook(ctx.books.spanish);
  await page.waitFor(() => navigator.serviceWorker?.controller != null, { timeout: 15_000, message: 'the worker controls the page' });
  await page.settled({ atLeast: 300 });

  const worker = join(ctx.buildDir, 'sw.js');
  const versionA = readFileSync(worker, 'utf8');
  const cacheA = versionA.match(/hilight-app-[0-9a-f]+/)[0];
  const cacheB = `${cacheA.slice(0, -4)}e0e0`;
  try {
    writeFileSync(worker, versionA.replaceAll(cacheA, cacheB));
    await page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r.update()));
    await page.waitFor(() => [...document.querySelectorAll('button')].some((b) => b.textContent.includes('Reload to update')) || null, { timeout: 20_000, message: 'Reload to update' });
    // A message that came up on its own takes no press in its first half second (unasked.ts): read first, as a reader does.
    await page.settled({ atLeast: 600 });
    await page.clickButton('Reload to update');
    await page.waitFor((c) => caches.keys().then((keys) => keys.includes(c)), { timeout: 15_000, message: "the new version's files are stored" }, cacheB);
    await page.waitForBook();
  } finally {
    writeFileSync(worker, versionA);
  }
  await page.waitFor(() => !window.__e2e.busy() && window.__e2e.words().length > 0, { message: 'the book after the update' });
  await page.evaluate(() => {
    const s = window.__e2e.scroller();
    s.scrollTop = s.scrollHeight;
  });
  const asked = await page.waitFor(() => window.__e2e.root().querySelector('.hl-request .hl-request-text')?.textContent ?? null, {
    timeout: 8000,
    message: 'the backup reminder at the chapter end after the update',
  });
  assert.equal(asked, '260 words have changed, and you have no backup yet.');
}

/** Sprint 23: a reload with a book stored shows the reading screen with the title from the start; the start screen never shows. */
export async function reloadShowsTheBookNotTheStartScreen(ctx) {
  const page = await openSpanish(ctx);
  await page.waitFor(() => localStorage.getItem('hilight-last-title') !== null, { message: "the book's title kept for the next start" });
  await page.settled({ atLeast: 300 });
  const { identifier } = await page.session.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `(() => {
      const seen = { start: false, titleBeforeText: false, texts: 0 };
      window.__start = seen;
      const look = () => {
        const upload = document.querySelector('#upload-area');
        if (upload && window.__e2e?.visible(upload)) seen.start = seen.start || { at: performance.now(), boot: document.documentElement.dataset.boot ?? null, stored: localStorage.getItem('hilight-last-title') };
        const text = window.__e2e?.root()?.querySelector('.hl-word');
        const boot = document.querySelector('#boot-frame .boot-title');
        const title = document.querySelector('.hl-opening-title, #book-title');
        if (!text && ((boot && boot.textContent && window.__e2e?.visible(boot)) || (title && title.textContent))) seen.titleBeforeText = true;
        if (!text) requestAnimationFrame(look);
      };
      requestAnimationFrame(look);
    })();`,
  });
  try {
    await page.reload();
    await page.waitForBook();
  } finally {
    await page.session.send('Page.removeScriptToEvaluateOnNewDocument', { identifier });
  }
  const seen = await page.evaluate(() => window.__start);
  assert.equal(seen.start, false, `the start screen was not shown (${JSON.stringify(seen.start)})`);
  assert.ok(seen.titleBeforeText, "the book's title showed before its text");
}

/**
 * A backup of 13 books restored on a new device (R22 mats-3): the shelf keeps the files of 6, and the message names the
 * other 7 and says why, instead of saying "6 books" alone; the words come back whole.
 */
export async function aRestoreOfThirteenBooksSaysWhichWereNotPutBack(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  const data = readFileSync(ctx.books.spanish).toString('base64');
  const books = Array.from({ length: 13 }, (_, i) => ({
    id: `Libro ${i + 1}\nAutora`,
    name: `libro-${i + 1}.epub`,
    title: `Libro ${i + 1}`,
    author: 'Autora',
    language: 'es',
    sectionIndex: 1,
    scrollFraction: 0.25,
    openedAt: Date.now() - i * 60_000,
    data,
  }));
  const file = join(ctx.tempDir('thirteen'), 'HiLight words, 13 books.json');
  writeFileSync(file, JSON.stringify({ app: 'hilight', backup: 1, words: [{ language: 'es', word: 'casa', level: 1 }], settings: {}, books }));
  await page.waitFor(() => document.querySelector('.start-back .backup-open-input'), { message: 'Restore from backup on the start screen' });
  await page.setInputFiles('.start-back .backup-open-input', [file]);
  await page.clickButton('Add from this backup', { reveal: true, timeout: 15_000 });
  const short = await page.waitFor(() => (document.querySelector('.data-row-message')?.textContent.includes('Added from the backup') ? document.querySelector('.data-row-message').textContent : null), {
    timeout: 30_000,
    message: 'the backup added',
  });
  // Said in short, with which books and why behind Details (nightly clutter review, 16 Dec).
  assert.match(short, /7 books were not restored\./, short);
  await page.clickButton('Details', { within: '.data-row-message' });
  const said = await page.evaluate(() => document.querySelector('.data-row-message').textContent);
  assert.match(said, /6 books/, said);
  assert.match(said, /7 books were not restored \(“Libro 7”, “Libro 8”, “Libro 9” and 4 more\), because HiLight keeps only 6 books on a device\./, said);
  assert.match(said, /Your words and your place in them are kept\. To read them, open their files again\./, said);
  const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('hilight-book-positions') ?? '[]').map((p) => p.book));
  assert.ok(kept.includes('Libro 13\nAutora'), `the place of a book not put back is kept (${JSON.stringify(kept)})`);
}
