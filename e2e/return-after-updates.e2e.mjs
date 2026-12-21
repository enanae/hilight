/**
 * Coming back after several updates (Ane, 21 Dec 2026: "smooth out the user experience for coming back to the app
 * after several vocab and app updates? right now there's just a lot of overlapping notices"). A returning reader whose
 * words several updates have work to do on, all at once: forms to list under their dictionary form, forms at different
 * levels, a phrase to fold into its grammar pattern, a backup reminder that waited 30 minutes of reading, and a close
 * iOS made while the reader was reading.
 */
import assert from 'node:assert/strict';

export const knownDefects = {};
export const timeouts = { aReturnAfterSeveralUpdatesShowsOneMessageAtATime: 120_000 };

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
async function returningReader(page, ctx) {
  await page.goto(ctx.appUrl);
  await page.evaluate(() => localStorage.setItem('hilight-fetch-ahead', 'off'));
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  await page.waitForBook();
  await page.settled({ atLeast: 1500 });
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
      const x = document.querySelector('.toast-area .message-line-close, .toast-area .hl-message-close, .toast-area .placed-message-close, .what-changed-back');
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
