/**
 * Remove in Settings, Data (Ane, 25 Dec 2026: "very laggy or nonresponsive this removing of data"). After Remove was
 * confirmed, everything HiLight keeps was measured again before the row went, and the first press moved the button
 * away, so a second press in the same place did nothing. A reader with thousands of saved words and looked-up
 * definitions removes older copies of their words here, on a phone with the processor slowed four times and on a
 * laptop.
 */
import assert from 'node:assert/strict';
import { LAPTOP, openFullReader } from './lib/full-reader.mjs';
import { openSettingsAt } from './lib/settings.mjs';

export const knownDefects = {};

/** Ane's phone: wide enough that a short row once had Remove at its side. */
const PHONE = { width: 393, height: 852 };
const SLOWER = 4;
/** From the confirming press to the row gone, at 4x slower. */
const GONE_WITHIN_MS = 300;
/** Rounding. */
const STILL_PX = 1;
const DEFINITIONS = 4000;
const COPIES = { es: 400, de: 20, fr: 5 };

/** Older copies of the words in three languages, and as many looked-up definitions as months of reading leave. */
const keepMuch = (page) =>
  page.evaluate(
    async (copies, definitions) => {
      for (const [language, count] of Object.entries(copies)) {
        const words = Array.from({ length: count }, (_, i) => ({ word: `palabra${i}`, level: '1' }));
        localStorage.setItem(`hilight-words-before-forms:${language}`, JSON.stringify({ kept: new Date().toISOString(), words }));
      }
      const db = await new Promise((done, failed) => {
        const request = indexedDB.open('hilight-vocab');
        request.onsuccess = () => done(request.result);
        request.onerror = () => failed(request.error);
      });
      const tx = db.transaction('definition-cache', 'readwrite');
      const text = 'a definition as long as a usual one, with an example. '.repeat(30);
      for (let i = 0; i < definitions; i++) tx.objectStore('definition-cache').put({ language: 'es', word: `palabra${i}`, source: 'test', definition: { text } });
      await new Promise((done, failed) => {
        tx.oncomplete = done;
        tx.onerror = () => failed(tx.error);
      });
      db.close();
    },
    COPIES,
    DEFINITIONS,
  );

/** The rows of the older copies, each with where the middle of its first button is. */
const copyRows = () =>
  [...document.querySelectorAll('.space-card .space-part')]
    .filter((row) => row.querySelector('.space-part-name').textContent.startsWith('Older copy'))
    .map((row) => {
      const button = [...row.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Remove');
      return { text: row.textContent, height: row.getBoundingClientRect().height, button: window.__e2e.rect(button) };
    });

async function removesAtOnce(ctx, size) {
  const page = await openFullReader(ctx, size);
  await keepMuch(page);
  await openSettingsAt(page, 'data');
  await page.waitFor(() => document.querySelectorAll('.space-card .space-part').length > 4, { message: 'the list of what takes up space', timeout: 30_000 });
  await page.evaluate(() => {
    [...document.querySelectorAll('.space-card .space-part')].filter((row) => row.textContent.startsWith('Older copy'))[1].scrollIntoView({ block: 'center' });
  });
  await page.settled({ atLeast: 1000 });
  await page.session.send('Emulation.setCPUThrottlingRate', { rate: SLOWER });
  try {
    const before = await page.evaluate(copyRows);
    assert.equal(before.length, Object.keys(COPIES).length, 'a row for each older copy');

    // The first press asks, with Remove still under the finger and nothing below moved.
    const at = before[1].button;
    await page.click(at.x, at.y);
    await page.waitFor(() => window.__e2e.button('Keep', '.space-card') !== null, { message: 'the question' });
    const asking = (await page.evaluate(copyRows))[1];
    const moved = Math.max(Math.abs(asking.button.x - at.x), Math.abs(asking.button.y - at.y));
    ctx.measure('Remove moved by its own press', Math.round(moved), 'px');

    // The second press in the same place removes: timed in the page, from the press to the first frame without the row.
    await page.evaluate(() => {
      window.__gone = null;
      const count = () => [...document.querySelectorAll('.space-card .space-part')].filter((row) => row.textContent.startsWith('Older copy')).length;
      const rows = count();
      document.addEventListener(
        'click',
        () => {
          const pressed = performance.now();
          const look = () => (count() < rows ? (window.__gone = performance.now() - pressed) : requestAnimationFrame(look));
          requestAnimationFrame(look);
        },
        { once: true, capture: true },
      );
    });
    await page.click(asking.button.x, asking.button.y);
    const gone = await page.waitFor(() => window.__gone, { message: 'the row gone', timeout: 60_000 });
    ctx.measure('row gone after Remove', Math.round(gone), 'ms');

    assert.equal(new Set(before.map((row) => row.text)).size, before.length, 'each row says which copy it is');
    assert.ok(moved <= STILL_PX, `Remove stays under the finger (moved ${moved} px)`);
    assert.ok(Math.abs(asking.height - before[1].height) <= STILL_PX, `the row keeps its height (${before[1].height} px, then ${asking.height} px)`);
    assert.ok(gone <= GONE_WITHIN_MS, `the row goes at once (${Math.round(gone)} ms)`);
    await page.waitFor(() => Object.keys(localStorage).filter((key) => key.startsWith('hilight-words-before-forms:')).length === 2, { message: 'one copy deleted' });
    assert.equal((await page.evaluate(copyRows)).length, 2, 'the other two are still listed');
  } finally {
    await page.session.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  }
}

export async function phoneRemovesAtOnceUnderTheFinger(ctx) {
  await removesAtOnce(ctx, PHONE);
}

export async function laptopRemovesAtOnceUnderThePointer(ctx) {
  await removesAtOnce(ctx, LAPTOP);
}
