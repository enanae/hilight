/**
 * Helpers for the edge-case tests (edge-*.e2e.mjs). Not a test file: the runner loads only *.e2e.mjs.
 */
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';

export const DESKTOP = { width: 1000, height: 700, mobile: false };
export const PHONE = { width: 375, height: 812 };
export { sleep };

/** A page with the app loaded and a book open. `before` runs in the page before a reload (to set localStorage). */
export async function openApp(ctx, size = DESKTOP, { book = 'spanish', before = null, noBook = false, noWords = false } = {}) {
  const page = await ctx.newPage(size);
  await page.goto(ctx.appUrl);
  if (before) {
    await page.evaluate(before);
    await page.reload();
  }
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the start screen' });
  if (noBook) return page;
  const path = ctx.books[book] ?? book;
  if (noWords) {
    // A book with no word to show: wait for the reading screen instead.
    await page.setInputFiles('input[type="file"][accept*=".epub"]', [path]);
    await page.waitFor(() => document.querySelector('#reader-area.open') && !window.__e2e.busy() && document.querySelector('#upload-area.hidden'), { message: 'the reading screen' });
  } else await page.openBook(path);
  return page;
}

/**
 * Waits until the open book is kept in the browser (its id under the library's open-book key), which happens just
 * after it shows. A reload before that finds no book to reopen and shows the start screen, as it should.
 */
export async function bookKept(page) {
  await page.waitFor(
    () =>
      new Promise((resolve) => {
        const request = indexedDB.open('hilight-library');
        request.onerror = () => resolve(false);
        request.onsuccess = () => {
          const db = request.result;
          const keys = db.transaction('books').objectStore('books').getAllKeys();
          keys.onsuccess = () => {
            db.close();
            resolve(keys.result.length > 0);
          };
          keys.onerror = () => (db.close(), resolve(false));
        };
      }),
    { message: 'the book kept in the browser' },
  );
}

/** What has focus, as a short string: id, aria-label or class, noting a shadow root. Source text, evaluated in the page. */
export const ACTIVE = `(() => {
  let a = document.activeElement;
  let shadow = false;
  while (a && a.shadowRoot && a.shadowRoot.activeElement) { shadow = true; a = a.shadowRoot.activeElement; }
  if (!a) return 'none';
  const cls = typeof a.className === 'string' ? a.className.trim().split(/\\s+/)[0] : '';
  const name = a.id ? '#' + a.id : a.getAttribute('aria-label') ? '[' + a.getAttribute('aria-label') + ']' : cls ? a.tagName.toLowerCase() + '.' + cls : a.tagName.toLowerCase();
  return (shadow ? 'shadow>' : '') + name;
})()`;

export const active = (page) => page.evaluate(ACTIVE);

/** The state of every surface and of focus. */
export function snap(page) {
  return page.evaluate((src) => {
    const h = window.__e2e;
    const dialog = document.querySelector('dialog[open]');
    const pressed = h.root()?.querySelector('.hl-pressed') ?? null;
    const words = h.words();
    return {
      focus: (0, eval)(src),
      toc: document.querySelector('#toc-panel.open') !== null,
      vocab: document.querySelector('#vocab-panel.open') !== null,
      text: document.querySelector('#text-sheet.open') !== null,
      menu: document.querySelector('#desk') !== null,
      dialog: dialog ? (dialog.querySelector('h2')?.textContent ?? '?') : null,
      popup: h.popup() !== null,
      popupLabel: h.popupLabel() ?? null,
      pressed: pressed ? words.indexOf(pressed) : -1,
      pressedText: pressed?.textContent ?? null,
      refOpen: document.querySelector('.reader-content-area.ref-open') !== null,
      bookOpen: document.querySelector('#reader-area.open') !== null,
    };
  }, ACTIVE);
}

/** Whether any surface (panel, dialog, sheet, menu, popup) is open. */
export const anyOpen = (s) => s.toc || s.vocab || s.text || s.menu || s.dialog !== null || s.popup;

/** The index among the word spans of the first word on screen (what Tab starts at). */
export const firstVisibleIndex = (page) => page.evaluate(() => window.__e2e.words().indexOf(window.__e2e.firstVisible()));

/** Close everything with Escape, up to n times, until nothing is open. */
export async function clearAll(page, n = 5) {
  for (let i = 0; i < n; i++) {
    const s = await snap(page);
    if (!anyOpen(s)) return s;
    await page.key('Escape');
  }
  return snap(page);
}

/** Long press a word (scrolled into view) and wait for its definition. */
export async function define(page, text, nth = 0) {
  const rect = await page.wordRect(text, nth, { scroll: true });
  assert.ok(rect, `the word ${text}`);
  await page.longPress(rect.x, rect.y);
  await page.waitFor((t) => window.__e2e.words().some((s) => s.classList.contains('hl-pressed') && s.textContent === t) && window.__e2e.popup() !== null, { message: `the definition of ${text}` }, text);
}

/** The index of the pressed word, or -1. */
export const pressedIndex = (page) => page.evaluate(() => window.__e2e.words().findIndex((s) => s.classList.contains('hl-pressed')));

/** Press Tab (or Shift+Tab) until the element with this id has focus; false after `max` presses. */
export async function tabTo(page, id, { shift = false, max = 30 } = {}) {
  for (let i = 0; i < max; i++) {
    await page.key('Tab', { shift });
    if ((await active(page)) === `#${id}`) return true;
  }
  return false;
}

/** A level of the word at `index`, by the page's word list. */
export const levelAt = (page, index) => page.evaluate((i) => window.__e2e.words()[i]?.dataset.level ?? null, index);
