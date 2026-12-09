/** Probe (rare paths): a new reader's places, a one-chapter book, a book with nothing left to learn, the same book opened twice. Prints PROBE lines. */
export const onlyWhenNamed = true;
export const startsWithOldSettings = true;
import { setTimeout as sleep } from 'node:timers/promises';
import { writeEdgeBooks } from './edge-books.mjs';
import { PLACES, settle, closeAll } from './lib/full-reader.mjs';
import { openApp, PHONE } from './edge-lib.mjs';

const log = (...a) => console.log('PROBE', ...a);
const placeText = (page, sel) => page.evaluate((s) => document.querySelector(s)?.innerText.replace(/\s+/g, ' ').trim().slice(0, 500) ?? '(not open)', sel);

async function walkPlaces(page, tag) {
  for (const [name, sel] of PLACES) {
    if (name === 'Settings' || name === 'Help' || name === 'Text') continue;
    try {
      await page.openPlace(name);
      await page.waitFor((s) => document.querySelector(s), { message: name, timeout: 8000 }, sel);
      await settle(page, 600);
      log(tag, name, '::', await placeText(page, sel));
    } catch (e) {
      log(tag, name, 'FAILED', e.message);
    }
    await closeAll(page);
  }
}

export async function aNewReadersPlaces(ctx) {
  const page = await openApp(ctx, PHONE);
  await walkPlaces(page, 'new reader');
}

export async function aOneChapterBookAndNothingLeftToLearn(ctx) {
  const files = writeEdgeBooks(ctx.tempDir());
  const page = await openApp(ctx, PHONE, { book: files['one-word.epub'] });
  await walkPlaces(page, 'one word');
  // Mark the one word Known, then look again.
  const r = await page.wordRect('Hola');
  for (let i = 0; i < 3 && (await page.evaluate(() => window.__e2e.words()[0].dataset.level)) !== '2'; i++) { await page.click(r.x, r.y); await settle(page, 300); }
  log('Hola level', await page.evaluate(() => window.__e2e.words()[0].dataset.level), 'page', await page.evaluate(() => document.querySelector('#reader-area')?.innerText.replace(/\s+/g, ' ').slice(0, 300)));
  await walkPlaces(page, 'all known');
}

export async function theSameBookOpenedTwice(ctx) {
  const page = await openApp(ctx, PHONE);
  await page.evaluate(() => window.__e2e.scroller().scrollTo(0, 300));
  await settle(page, 1500);
  const before = await page.evaluate(() => ({ top: window.__e2e.scroller().scrollTop, foot: document.querySelector('#footline')?.innerText }));
  await page.setInputFiles('input[type="file"][accept*=".epub"]', [ctx.books.spanish]);
  await sleep(2500);
  await page.waitForBook();
  const after = await page.evaluate(() => ({ top: window.__e2e.scroller().scrollTop, foot: document.querySelector('#footline')?.innerText, msgs: [...document.querySelectorAll('.error-toast, .app > .toast-area > *')].map((e) => e.innerText) }));
  log('same book again: before', JSON.stringify(before), 'after', JSON.stringify(after));
  await page.moreBooks().catch((e) => log('moreBooks failed', e.message));
  await settle(page, 600);
  log('shelf', await page.evaluate(() => [...document.querySelectorAll('#shelf [class*="book"], .start-books *')].map((e) => e.getAttribute('aria-label') || '').filter(Boolean).join(' | ').slice(0, 400)));
  log('start text', await page.evaluate(() => document.querySelector('#upload-area, #shelf')?.innerText.replace(/\s+/g, ' ').slice(0, 400)));
}

export async function startWithNothingToPractise(ctx) {
  const files = writeEdgeBooks(ctx.tempDir());
  const page = await openApp(ctx, PHONE, { book: files['one-word.epub'] });
  const r = await page.wordRect('Hola');
  for (let i = 0; i < 3 && (await page.evaluate(() => window.__e2e.words()[0].dataset.level)) !== '2'; i++) { await page.click(r.x, r.y); await settle(page, 300); }
  await page.openPlace('Practice');
  await settle(page, 600);
  const b = await page.evaluate(() => { const x = window.__e2e.button('Start', '.practice-content[open]'); return x ? { disabled: x.disabled || x.getAttribute('aria-disabled'), ...window.__e2e.rect(x) } : null; });
  log('Start button', JSON.stringify(b));
  if (b) { await page.click(b.x, b.y); await settle(page, 600); log('after Start', await placeText(page, '.practice-content[open]')); }
}

export async function slowLookupThenAnotherWord(ctx) {
  const page = await openApp(ctx, PHONE);
  const release = page.holdRequests('wiktionary.org');
  const a = await page.wordRect('casa');
  await page.longPress(a.x, a.y);
  await sleep(800);
  log('slow: panel for casa', await page.evaluate(() => window.__e2e.popupLabel()), await page.evaluate(() => window.__e2e.popup()?.innerText.replace(/\s+/g, ' ').slice(0, 200)));
  await page.key('Escape');
  await settle(page, 300);
  const b = await page.wordRect('río');
  await page.longPress(b.x, b.y);
  await sleep(500);
  release();
  await sleep(2000);
  log('after release: panel', await page.evaluate(() => window.__e2e.popupLabel()), await page.evaluate(() => window.__e2e.popup()?.innerText.replace(/\s+/g, ' ').slice(0, 300)));
}
