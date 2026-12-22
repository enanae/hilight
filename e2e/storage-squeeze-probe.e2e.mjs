/**
 * Red-team probe, not a test (coordinator, 22 Dec 2026: crash cover, "running out of storage, or iOS deleting stored
 * files, in the middle of a download, a save or an update"). Each case prints SQUEEZE lines: what the reader sees, the
 * console errors, and whether the book can still be read.
 *  - packFull: the site's storage too small for the Korean pack as it downloads.
 *  - packEvicted: the pack downloaded, then its stored files deleted (as iOS does to a site not opened for a while),
 *    first while the book is open, then across a reload.
 */
import { setTimeout as sleep } from 'node:timers/promises';

export const onlyWhenNamed = true;
export const timeouts = { packFull: 600_000, packEvicted: 600_000 };
const STARTER = (code) => new URL(`../public/starters/${code}.epub`, import.meta.url).pathname;

const state = (page) =>
  page.evaluate(async () => {
    const stored = {};
    for (const name of await caches.keys()) stored[name] = (await (await caches.open(name)).keys()).length;
    const text = document.body.innerText.replace(/\s+/g, ' ');
    return {
      words: window.__e2e.words().length,
      busy: window.__e2e.busy(),
      said: [...document.querySelectorAll('.message-line, .toast, .notice-toast, .language-pack-progress, .word-list-question, [role="alert"], [role="status"]')].map((e) => e.textContent.replace(/\s+/g, ' ').trim().slice(0, 200)).filter(Boolean),
      roomWords: (text.match(/[^.]*(room|space|full|storage|download|stored)[^.]*/gi) ?? []).slice(0, 4),
      stored,
      analysers: localStorage.getItem('hilight-analysers'),
    };
  });

const tapWords = async (page, n) => {
  for (let i = 0; i < n; i++) {
    const w = await page.evaluate((i) => { const all = window.__e2e.words().filter((w) => window.__e2e.inView(w)); const w = all[(i * 7) % Math.max(all.length, 1)]; if (!w) return null; const r = w.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, word: w.textContent }; }, i);
    if (!w) return;
    await page.click(w.x, w.y);
    await sleep(600);
    await page.key('Escape');
    await sleep(200);
  }
};

const report = async (page, label) => console.log(`SQUEEZE ${label}: ${JSON.stringify(await state(page))} errors ${JSON.stringify(page.errors.filter((e) => !/status of 404/.test(e)).slice(-5)).slice(0, 600)}`);

export async function packFull(ctx) {
  const page = await ctx.newPage({ width: 375, height: 812, mobile: true });
  await page.goto(ctx.appUrl);
  // The device full: every write to the Cache API and IndexedDB refused as a full disk refuses it, until the flag is
  // taken away (a quota override did not reach the Cache API here).
  await page.evaluate(() => {
    localStorage.setItem('e2e-full', '1');
  });
  await page.session.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `if (localStorage.getItem('e2e-full') === '1') {
      const full = () => Promise.reject(new DOMException('The quota has been exceeded.', 'QuotaExceededError'));
      Cache.prototype.put = full; Cache.prototype.add = full; Cache.prototype.addAll = full;
    }`,
  });
  await page.reload();
  console.log('SQUEEZE quota', JSON.stringify(await page.evaluate(async () => navigator.storage.estimate())));
  await page.setInputFiles('input[type="file"][accept*=".epub"]', [STARTER('ko')]);
  await page.clickButton('Download and start reading', { within: '.word-list-question', timeout: 20_000 });
  for (const t of [5, 15, 30, 60]) {
    console.log('SQUEEZE estimate', JSON.stringify(await page.evaluate(async () => navigator.storage.estimate())));
    await sleep(t * 1000 - (t > 5 ? 0 : 0));
    await report(page, `full, ${t} s after Download`);
  }
  await tapWords(page, 5);
  await report(page, 'full, after tapping 5 words');
  await page.evaluate(() => localStorage.removeItem('e2e-full'));
  await page.reload();
  await sleep(20_000);
  await report(page, 'room again, after a reload');
  await sleep(60_000);
  await report(page, 'room again, a minute later');
  await tapWords(page, 5);
  await report(page, 'room again, after tapping 5 words');
}

export async function packEvicted(ctx) {
  const page = await ctx.newPage({ width: 375, height: 812, mobile: true });
  await page.goto(ctx.appUrl);
  await page.setInputFiles('input[type="file"][accept*=".epub"]', [STARTER('ko')]);
  await page.clickButton('Download and start reading', { within: '.word-list-question', timeout: 20_000 });
  await page.waitFor(() => document.querySelector('.language-pack-progress, [data-hl-finishing]') === null && window.__e2e.words().length > 0, { timeout: 300_000, message: 'the pack in use' });
  await sleep(3000);
  await report(page, 'pack in use');
  const removed = await page.evaluate(async () => { const names = await caches.keys(); const gone = []; for (const n of names) if (!/workbox|precache|app/i.test(n)) { await caches.delete(n); gone.push(n); } return { names, gone }; });
  console.log('SQUEEZE caches', JSON.stringify(removed));
  // Kiwi sleeps after 20 s without a question; the next tap wakes it from the files it kept, now gone.
  await sleep(25_000);
  await tapWords(page, 6);
  await sleep(5000);
  await report(page, 'files gone, same visit, after tapping 6 words');
  await page.reload();
  await sleep(20_000);
  await report(page, 'files gone, after a reload');
  await tapWords(page, 6);
  await sleep(20_000);
  await report(page, 'files gone, after a reload and 6 taps');
}
