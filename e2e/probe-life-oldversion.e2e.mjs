/**
 * Probe (situation 6): storage written by an older HiLight, opened by this build; and a reload right after a mark.
 * Prints PROBE lines; asserts nothing.
 */
export const onlyWhenNamed = true;
import { readFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';

/** On the same origin, without the app (its privacy page), write the old databases; then open the app. */
async function seedOld(page, ctx, { withIndexes, epub }) {
  await page.goto(new URL('privacy/', ctx.appUrl).href);
  const b64 = readFileSync(epub).toString('base64');
  const r = await page.evaluate(async (withIndexes, b64) => {
    const open = (name, version, up) => new Promise((res, rej) => {
      const q = indexedDB.open(name, version);
      q.onupgradeneeded = () => up(q.result);
      q.onsuccess = () => res(q.result);
      q.onerror = () => rej(q.error);
    });
    const vocab = await open('hilight-vocab', 2, (db) => {
      const s = db.createObjectStore('words', { keyPath: ['language', 'word'] });
      if (withIndexes) { s.createIndex('by_language', 'language'); s.createIndex('by_level', ['language', 'level']); }
    });
    await new Promise((res) => {
      const tx = vocab.transaction('words', 'readwrite');
      for (const [word, level] of [['casa', 1], ['río', 3], ['marta', 2], ['vivía', 4]]) tx.objectStore('words').put({ language: 'es', word, level });
      tx.oncomplete = res;
    });
    vocab.close();
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)).buffer;
    const lib = await open('hilight-library', 1, (db) => db.createObjectStore('books'));
    await new Promise((res) => {
      const tx = lib.transaction('books', 'readwrite');
      tx.objectStore('books').put({ name: 'spanish.epub', sectionIndex: 1, scrollFraction: 0.3 }, 'last');
      tx.objectStore('books').put(bytes, 'last-data');
      tx.oncomplete = res;
    });
    lib.close();
    localStorage.setItem('hilight-lang', 'es');
    localStorage.setItem('hilight-word-histories', '{"es\\ncasa":[]}');
    return 'seeded';
  }, withIndexes, b64);
  return r;
}

async function openAndLook(ctx, withIndexes) {
  const page = await ctx.newPage();
  const out = { withIndexes, seeded: await seedOld(page, ctx, { withIndexes, epub: ctx.books.spanish }) };
  await page.goto(ctx.appUrl);
  await sleep(4000);
  out.screen = await page.evaluate(() => ({
    book: !!window.__e2e.content(),
    start: !!document.querySelector('#upload-area:not([hidden])'),
    levels: ['casa', 'río', 'marta', 'vivía'].map((w) => `${w}=${window.__e2e.levelsOf?.(w)?.[0] ?? '-'}`).join(' '),
    heading: window.__e2e.content()?.querySelector('h1,h2')?.textContent.trim(),
    message: [...document.querySelectorAll('.message-line, .toast, [role="alert"], [role="status"]')].map((e) => e.innerText.trim()).filter(Boolean).join(' | ').slice(0, 300),
  }));
  out.dbVersion = await page.evaluate(() => new Promise((res) => { const q = indexedDB.open('hilight-vocab'); q.onsuccess = () => { res(`${q.result.version} ${[...q.result.objectStoreNames]}`); q.result.close(); }; }));
  // Vocabulary.
  try {
    await page.openPlace('Vocabulary');
    await sleep(1500);
    out.vocab = await page.evaluate(() => document.querySelector('#vocab-panel')?.innerText.replace(/\s+/g, ' ').slice(0, 200));
  } catch (e) {
    out.vocab = 'FAILED ' + e.message.slice(0, 80);
  }
  await page.screenshot(`/tmp/probe-shots/oldversion-${withIndexes ? 'idx' : 'noidx'}.png`);
  out.errors = page.errors.filter((e) => !/404|Failed to load/.test(e)).slice(0, 6);
  console.log('PROBE', JSON.stringify(out, null, 1));
}

export async function oldDatabaseWithIndexes(ctx) { await openAndLook(ctx, true); }
export async function oldDatabaseWithoutIndexes(ctx) { await openAndLook(ctx, false); }

/** A word marked, then the page reloaded at once (a few ms later), five times: is each mark kept? */
export async function reloadRightAfterAMark(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await sleep(1000);
  const results = [];
  for (const [i, delay] of [[0, 0], [1, 5], [2, 20], [3, 60], [4, 150]]) {
    const w = await page.evaluate((i) => {
      const s = window.__e2e.words().filter((x) => window.__e2e.inView(x) && x.dataset.level === '0' && x.textContent.length > 3)[i];
      return { ...window.__e2e.rect(s), word: s.dataset.word };
    }, i);
    await page.click(w.x, w.y);
    await page.waitFor(() => window.__e2e.popup() !== null, { timeout: 5000 });
    const level = await page.evaluate(() => {
      const b = [...document.querySelectorAll('.hl-popup .level-band button')].find((x) => x.getAttribute('aria-pressed') !== 'true');
      return window.__e2e.rect(b);
    });
    await page.click(level.x, level.y);
    await page.waitFor((word) => window.__e2e.levelsOf(word)[0] !== '0', { timeout: 5000, interval: 5 }, w.word);
    await sleep(delay);
    await page.session.send('Page.reload', {});
    await sleep(200);
    await page.waitForBook({ timeout: 20_000 });
    await sleep(1200);
    results.push(`${w.word} +${delay}ms: ${await page.evaluate((word) => window.__e2e.levelsOf(word)[0], w.word)}`);
    if (await page.evaluate(() => window.__e2e.popup() !== null)) await page.key('Escape');
  }
  console.log('PROBE', JSON.stringify(results));
}
