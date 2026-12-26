/**
 * Remove on Settings' Storage page (Ane, 25 Dec 2026: "very laggy or nonresponsive this removing of data"). After Remove
 * was confirmed, everything HiLight keeps was measured again before the row changed, and the first press moved the
 * button away, so a second press in the same place did nothing. A reader with thousands of saved words and looked-up
 * definitions removes a download here, on a phone with the processor slowed four times and on a laptop.
 */
import assert from 'node:assert/strict';
import { LAPTOP, openFullReader } from './lib/full-reader.mjs';
import { openSettingsAt } from './lib/settings.mjs';

export const knownDefects = {};
/** Times how soon something shows: run alone, not beside other runs (run.mjs, --jobs). */
export const runsAlone = true;

/** Ane's phone: wide enough that a short row once had Remove at its side. */
const PHONE = { width: 393, height: 852 };
const SLOWER = 4;
/** From the confirming press to the row gone, at 4x slower. */
const GONE_WITHIN_MS = 300;
/** Rounding. */
const STILL_PX = 1;
const DEFINITIONS = 4000;
/** Downloads, by the cache they are kept in, in MB. */
const DOWNLOADS = { 'hilight-translation-data': 65, 'hilight-voice-data': 63 };

/** Two downloads, and as many looked-up definitions as months of reading leave. */
const keepMuch = (page) =>
  page.evaluate(
    async (downloads, definitions) => {
      for (const [name, size] of Object.entries(downloads)) {
        const cache = await caches.open(name);
        await cache.put(`${location.origin}/${name}/file`, new Response('x', { headers: { 'Content-Length': String(size * 1e6) } }));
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
    DOWNLOADS,
    DEFINITIONS,
  );

/** What the row of the translation download says, how high it is, and where the middle of its first button is. */
const translationRow = () => {
  const row = [...document.querySelectorAll('.stored-row')].find((one) => one.textContent.startsWith('Translation of sentences'));
  const button = row?.querySelector('button');
  return row && { text: row.textContent, top: row.getBoundingClientRect().top, height: row.getBoundingClientRect().height, button: button && window.__e2e.rect(button) };
};

async function removesAtOnce(ctx, size) {
  const page = await openFullReader(ctx, size);
  await keepMuch(page);
  await openSettingsAt(page, 'storage');
  await page.waitFor(() => document.querySelector('.remove-all') !== null, { message: 'both downloads listed', timeout: 30_000 });
  await page.evaluate(() => [...document.querySelectorAll('.stored-row')].find((one) => one.textContent.startsWith('Translation of sentences')).scrollIntoView({ block: 'center' }));
  await page.settled({ atLeast: 1000 });
  await page.session.send('Emulation.setCPUThrottlingRate', { rate: SLOWER });
  try {
    // The first press asks, with Remove still under the finger and nothing below moved.
    const before = await page.evaluate(translationRow);
    const at = before.button;
    await page.click(at.x, at.y);
    await page.waitFor(() => window.__e2e.button('Keep', '.modal') !== null, { message: 'the question' });
    const asking = await page.evaluate(translationRow);
    const moved = Math.max(Math.abs(asking.button.x - at.x), Math.abs(asking.button.y - at.y));
    ctx.measure('Remove moved by its own press', Math.round(moved), 'px');

    // A second press in the same place removes: timed in the page, from the press to the first frame that says so.
    // The red button is greyed out for a moment, so that a double press removes nothing.
    await page.waitFor(() => document.querySelector('.stored-row .btn-danger:not([aria-disabled])') !== null, { message: 'Remove takes a press' });
    await page.settled();
    await page.evaluate(() => {
      window.__gone = null;
      const said = () => [...document.querySelectorAll('.stored-row')].some((one) => /^Translation of sentences.*Removed\./.test(one.textContent));
      document.addEventListener(
        'click',
        () => {
          const pressed = performance.now();
          const look = () => (said() ? (window.__gone = performance.now() - pressed) : requestAnimationFrame(look));
          requestAnimationFrame(look);
        },
        { once: true, capture: true },
      );
    });
    await page.click(asking.button.x, asking.button.y);
    const gone = await page.waitFor(() => window.__gone, { message: 'the row says Removed', timeout: 60_000 });
    ctx.measure('row says Removed after Remove', Math.round(gone), 'ms');

    assert.ok(moved <= STILL_PX, `Remove stays under the finger (moved ${moved} px)`);
    assert.ok(Math.abs(asking.height - before.height) <= STILL_PX, `the row keeps its height (${before.height} px, then ${asking.height} px)`);
    assert.ok(gone <= GONE_WITHIN_MS, `the row says Removed at once (${Math.round(gone)} ms)`);
    await page.waitFor(async () => !(await caches.has('hilight-translation-data')), { message: 'the download deleted' });
    assert.ok(Math.abs((await page.evaluate(translationRow)).top - before.top) <= STILL_PX, 'the row stays where it was');
    assert.ok(await page.evaluate(() => caches.has('hilight-voice-data')), 'the other download stays');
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
