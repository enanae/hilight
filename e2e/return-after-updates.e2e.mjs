/**
 * Coming back after several updates (Ane, 21 Dec 2026: "smooth out the user experience for coming back to the app
 * after several vocab and app updates? right now there's just a lot of overlapping notices"). A returning reader whose
 * words several updates have work to do on, all at once: forms to list under their dictionary form, forms at different
 * levels, a phrase to fold into its grammar pattern, a backup reminder that waited 30 minutes of reading, and a close
 * iOS made while the reader was reading.
 */
import assert from 'node:assert/strict';

export const knownDefects = {};
export const timeouts = { aReturnAfterSeveralUpdatesShowsOneMessageAtATime: 120_000, aLongCardOnASmallPhoneKeepsEveryChangeInReach: 120_000, aSlowDownloadDoesNotHoldBackTheOtherMessages: 120_000, onALaptopTheCardStandsAloneToo: 120_000 };

const DAY = 24 * 60 * 60 * 1000;

const putRows = (page, db, store, rows) =>
  page.evaluate(
    ({ db, store, rows }) =>
      new Promise((resolve, reject) => {
        const open = indexedDB.open(db);
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const tx = open.result.transaction(store, 'readwrite');
          for (const row of rows) tx.objectStore(store).put(row);
          tx.oncomplete = () => {
            open.result.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
    { db, store, rows },
  );

/** Every message on screen now, by its place: the line above the bottom bar, the What's new card, a tip. */
const messagesOnScreen = (page) =>
  page.evaluate(() => {
    const visible = (el) => {
      const b = el.getBoundingClientRect();
      return b.width > 0 && b.height > 0 && getComputedStyle(el).visibility !== 'hidden';
    };
    const places = { line: '.toast-area .message-line, .toast-area .placed-message, .toast-area > *', card: '.what-changed', tip: '.tip-line, .slip-tip', panel: '.word-panel-low-state' };
    const out = {};
    for (const [name, sel] of Object.entries(places)) {
      const texts = [...document.querySelectorAll(sel)].filter(visible).map((el) => el.innerText.replace(/\s+/g, ' ').trim()).filter(Boolean);
      if (texts.length) out[name] = [...new Set(texts)];
    }
    return out;
  });

/** A returning reader, as several updates find them. */
async function returningReader(page, ctx, { fromBeforeTheNewScreen = false } = {}) {
  await page.goto(ctx.appUrl);
  await page.evaluate(() => localStorage.setItem('hilight-fetch-ahead', 'off'));
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  await page.waitForBook();
  await page.settled({ atLeast: 1500 });
  // This visit's own one-time work ends with the phrases. On a busy machine it ended after the rows below were put, and
  // noted the phrases as done, so the update had nothing left to change on the return (28 Dec 2026).
  await page.waitFor(() => JSON.parse(localStorage.getItem('hilight-phrases-in-patterns') ?? '{}').es?.patterns != null, { timeout: 30_000, message: "the first visit's one-time work on the words and phrases" });
  const now = Date.now();
  const words = [
    { language: 'es', word: 'preguntaba', level: 1 },
    { language: 'es', word: 'preguntó', level: 1 },
    { language: 'es', word: 'bajar', level: 2 },
    { language: 'es', word: 'bajó', level: 1 },
  ];
  for (let i = 0; i < 30; i++) words.push({ language: 'es', word: `palabra${i}`, level: 1, changed: now - 10 * DAY });
  await putRows(page, 'hilight-vocab', 'words', words);
  await putRows(page, 'hilight-phrases', 'phrases', [{ language: 'es', id: 'he vuelto a perder', text: 'he vuelto a perder', words: ['he', 'vuelto', 'a', 'perder'], translation: null, sentence: null, book: null, level: 3, saved: '2026-12-01T10:00:00.000Z' }]);
  await page.evaluate(({ now, DAY }) => {
    const tally = { changed: 30, words: {}, reminded: 0, since: now - 10 * DAY };
    localStorage.setItem('hilight-backup-reminder', JSON.stringify(tally));
    localStorage.setItem('hilight-read-since-end', String(31 * 60 * 1000));
    // The tab before was on screen when iOS closed it: its lock is gone, its record says open.
    // The updates' one-time work on the words has not run on them yet.
    for (const key of ['hilight-phrases-in-patterns', 'hilight-words-joined', 'hilight-apostrophes-joined']) localStorage.removeItem(key);
    localStorage.setItem('hilight-in-use', JSON.stringify({ tabs: { gone: { open: true } }, closedInARow: 0 }));
  }, { now, DAY });
  // A reader away since before the reading screen changed (story Q12, PG1) has its rows on the card as well.
  if (fromBeforeTheNewScreen) await page.evaluate(() => { localStorage.removeItem('hilight-told-quieter-screen'); });
}

export async function aReturnAfterSeveralUpdatesShowsOneMessageAtATime(ctx) {
  const page = await ctx.newPage({ formTables: 'real' });
  await returningReader(page, ctx);
  await page.reload();
  const seen = [];
  const started = Date.now();
  let shot = 0;
  while (Date.now() - started < 15_000) {
    const now = await messagesOnScreen(page);
    const key = JSON.stringify(now);
    if (seen.at(-1)?.key !== key) {
      seen.push({ at: Date.now() - started, key, now });
      if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/return-${String(++shot).padStart(2, '0')}.png`);
    }
    await new Promise((done) => setTimeout(done, 150));
  }
  // The reader puts each message away with ×, and the next comes.
  const parade = [];
  for (let i = 0; i < 12; i++) {
    const now = await messagesOnScreen(page);
    if (Object.keys(now).length === 0) break;
    parade.push(now);
    if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/parade-${String(i + 1).padStart(2, '0')}.png`);
    const closed = await page.evaluate(() => {
      const x = document.querySelector('.toast-area .message-line-close, .toast-area .hl-message-close, .toast-area .placed-message-close, .what-changed .frame-close');
      x?.click();
      return !!x;
    });
    if (!closed) break;
    await page.settled({ atLeast: 1200 });
  }
  if (process.env.E2E_SHOTS) console.log(JSON.stringify({ seen: seen.map(({ at, now }) => ({ at, now })), parade }, null, 1));
  // One message at a time: never the line and the card together, and nothing replaced within the first second.
  const atOnce = seen.filter(({ now }) => Object.values(now).flat().length > 1);
  assert.deepEqual(atOnce.map(({ now }) => now), [], 'never more than one message on screen at once');
  const shown = seen.filter(({ now }) => Object.keys(now).length > 0);
  assert.equal(shown.length, 1, `one message on coming back, not one after another (${JSON.stringify(shown.map(({ at, now }) => ({ at, now })))})`);
  // It is the What's new card, with every change the updates made to the words, each with its own button.
  const card = shown[0].now.card?.[0] ?? '';
  assert.match(card, /Forms of “bajar” had different levels/);
  assert.match(card, /listed under their dictionary forms/);
  assert.match(card, /“he vuelto a perder” is now saved as volver a \+ infinitive/);
  // Closed, it leaves one message at a time, and the asks still wait for some reading in this visit.
  assert.ok(parade.length <= 2, `after the card, at most one more message (${JSON.stringify(parade)})`);
  assert.ok(parade.slice(1).every((now) => !/Back up/.test(JSON.stringify(now))), 'no ask before the reader has read a little');
}

/** The card's rows and where its last button is, with the line's messages. */
const cardNow = (page) =>
  page.evaluate(() => {
    const card = document.querySelector('.what-changed');
    if (!card) return null;
    const box = card.getBoundingClientRect();
    const back = card.querySelector('.what-changed .frame-close');
    const line = [...document.querySelectorAll('.toast-area > *')].map((el) => el.getBoundingClientRect()).filter((b) => b.height > 0);
    return {
      rows: [...card.querySelectorAll('.what-changed-row')].map((row) => row.innerText.replace(/\s+/g, ' ').trim()),
      changes: card.querySelectorAll('.what-changed-change').length,
      top: box.top,
      bottom: box.bottom,
      scrolls: card.querySelector('.what-changed-rows').scrollHeight > card.querySelector('.what-changed-rows').clientHeight + 1,
      backId: back ? 1 : 0,
      lineOverCard: line.some((b) => b.bottom > box.top + 1),
      head: document.querySelector('.reader-head, header')?.getBoundingClientRect().bottom ?? 0,
    };
  });

/** Wait, here in the test, until the card holds at least `changes` changes. */
async function cardWith(page, changes, message) {
  const until = Date.now() + 30_000;
  for (;;) {
    const now = await cardNow(page);
    if (now && now.changes >= changes) return now;
    if (Date.now() > until) throw new Error(`timed out waiting for ${message} (${JSON.stringify(now)})`);
    await new Promise((done) => setTimeout(done, 150));
  }
}

export async function aLongCardOnASmallPhoneKeepsEveryChangeInReach(ctx) {
  // The longest card a return can bring: away since before the reading screen changed, with every kind of change the
  // updates made to the words, on the smallest phone (320 x 568).
  const page = await ctx.newPage({ formTables: 'real', width: 320, height: 568 });
  await returningReader(page, ctx, { fromBeforeTheNewScreen: true });
  await page.reload();
  const card = await cardWith(page, 3, 'the card with the changes');
  if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/small-phone-long-card-start.png`);
  // The old screen's rows and every change, each on a row of its own: none took another's place.
  assert.ok(card.rows.length >= 6, `every row on the card (${JSON.stringify(card.rows)})`);
  assert.equal(new Set(card.rows).size, card.rows.length, 'no row twice');
  assert.equal(card.lineOverCard, false, 'nothing in the line lies over the card');
  assert.ok(card.top >= card.head - 1, 'the card leaves the book name at the top in view');
  // Every Undo can be reached and pressed; each row then says what was taken back, and the others stay.
  for (let i = 0; i < 5; i++) {
    const pressed = await page.evaluate(() => {
      const undo = [...document.querySelectorAll('.what-changed .what-changed-change button')].find((b) => b.textContent.trim() === 'Undo');
      if (!undo) return false;
      undo.scrollIntoView({ block: 'nearest' });
      undo.click();
      return true;
    });
    if (!pressed) break;
    await page.settled({ atLeast: 300 });
  }
  const after = await cardNow(page);
  assert.equal(after.rows.length, card.rows.length, 'rows stay after Undo');
  assert.ok(after.rows.filter((row) => row.startsWith('Taken back:')).length >= 2, `undone rows say so (${JSON.stringify(after.rows)})`);
  // Its one button is in view without scrolling the card, from the first row to the last, and closes it.
  assert.ok(card.scrolls, 'the card is longer than the screen here');
  await page.evaluate(() => (document.querySelector('.what-changed-rows').scrollTop = 0));
  const backAtTop = await page.evaluate(() => {
    const b = document.querySelector('.what-changed .frame-close').getBoundingClientRect();
    return b.bottom <= innerHeight && b.top >= 0;
  });
  assert.ok(backAtTop, 'Close in view with the card scrolled to its top');
  await page.evaluate(() => (document.querySelector('.what-changed-rows').scrollTop = 1e6));
  const back = await page.evaluate(() => {
    const b = document.querySelector('.what-changed .frame-close').getBoundingClientRect();
    return { top: b.top, bottom: b.bottom, h: innerHeight };
  });
  assert.ok(back.top >= 0 && back.bottom <= back.h, `Close in view (${JSON.stringify(back)})`);
  if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/small-phone-long-card-end.png`);
  await page.clickButton('Close', { within: '.what-changed' });
  await page.waitFor(() => document.querySelector('.what-changed') === null, { message: 'the card closed' });
}

export async function aSlowDownloadDoesNotHoldBackTheOtherMessages(ctx) {
  // The table of forms is on its way for 20 seconds (a slow phone network): the card waits for its rows, but the
  // message about the unexpected close does not wait with them; once the rows come, the card shows them, and the
  // message comes back after it.
  const page = await ctx.newPage({ formTables: 'real' });
  await returningReader(page, ctx);
  // The table kept from the last visit would show the rows at once (24 Dec 2026), so this reader's browser has let it go.
  await page.evaluate(() => caches.delete('hilight-form-tables'));
  const letGo = page.holdRequests('/forms/');
  await page.reload();
  const started = Date.now();
  const closed = await page.waitFor(() => /closed unexpectedly/.test(document.querySelector('.toast-area')?.innerText ?? '') || null, { message: 'the close message while the table is on its way', timeout: 15_000 });
  assert.ok(closed);
  assert.ok(Date.now() - started < 12_000, `shown within 12 s (${Date.now() - started} ms)`);
  assert.equal(await page.evaluate(() => document.querySelector('.what-changed')), null, 'no card before its rows');
  letGo();
  const card = await cardWith(page, 2, 'the card once the table came');
  assert.equal(card.lineOverCard, false, 'the line holds no message over the card');
  // Rows that come while the card is up join it: it never goes away and comes back.
  let gone = 0;
  for (let i = 0; i < 20; i++) {
    if (!(await page.evaluate(() => document.querySelector('.what-changed') !== null))) gone++;
    await new Promise((done) => setTimeout(done, 100));
  }
  assert.equal(gone, 0, 'the card stays up');
  await page.clickButton('Close', { within: '.what-changed' });
  await page.waitFor(() => /closed unexpectedly/.test(document.querySelector('.toast-area')?.innerText ?? '') || null, { message: 'the close message back after the card' });
}

export async function onALaptopTheCardStandsAloneToo(ctx) {
  const page = await ctx.newPage({ formTables: 'real', width: 1280, height: 800 });
  await returningReader(page, ctx);
  await page.reload();
  const card = await cardWith(page, 3, 'the card on a laptop');
  assert.equal(card.lineOverCard, false, 'nothing in the line lies over the card');
  if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/laptop-card.png`);
  const lines = await page.evaluate(() => document.querySelector('.toast-area')?.innerText.trim() ?? '');
  assert.equal(lines, '', 'the line waits while the card is up');
}
