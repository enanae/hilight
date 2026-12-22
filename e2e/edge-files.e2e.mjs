/**
 * Edge cases: odd files and books, files dropped or chosen in unusual ways,
 * a second book while the first loads, one huge paragraph, and the page
 * reloaded or left by the browser's Back and Forward with a surface open.
 *
 * Intended behaviour: a file that is not a book gives one message and changes
 * nothing (the start screen stays, or the book being read stays); a book
 * with no text says so; the page says a book file can be dropped anywhere on
 * it; the last book chosen is the one shown and the one restored; a reload
 * returns to the book at its place with nothing left open.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { writeEdgeBooks } from './edge-books.mjs';
import { DESKTOP, PHONE, active, bookKept, define, openApp, snap } from './edge-lib.mjs';

export const knownDefects = {};

const FILE_INPUT = 'input[type="file"][accept*=".epub"]';

const toasts = (page) =>
  page.evaluate(() => [...new Set([...document.querySelectorAll('.error-toast, .app > .toast-area > *')].map((e) => e.textContent.trim()).filter(Boolean))]);

async function books(ctx) {
  return writeEdgeBooks(ctx.tempDir());
}

/** Files that are not books, on the start screen: one message each, the start screen stays, and a good book opens afterwards. */
export async function badFilesOnTheStartScreen(ctx) {
  const files = await books(ctx);
  const page = await openApp(ctx, DESKTOP, { noBook: true });
  const problems = [];
  for (const name of ['zero.epub', 'not-an-epub.epub', 'truncated.epub', 'empty-zip.epub']) {
    await page.setInputFiles(FILE_INPUT, [files[name]]);
    // The message for the file before may still be up while this one opens: wait for the opening to end too.
    const shown = await page.waitFor(async () => {
      const t = [...document.querySelectorAll('.error-toast')].map((e) => e.textContent.trim());
      return t.length && !window.__e2e.busy() ? t : null;
    }, { message: `a message for ${name}` }).catch(() => null);
    if (!shown) problems.push(`${name}: no message`);
    const s = await page.evaluate(() => ({ start: !document.querySelector('#upload-area.hidden'), reader: document.querySelector('#reader-area.open') !== null, busy: window.__e2e.busy() }));
    if (!s.start || s.reader || s.busy) problems.push(`${name}: ${JSON.stringify(s)}`);
    await page.settled({ atLeast: 300 });
  }
  assert.deepEqual(problems, []);
  // A file that is not a book at all: the screen that names the cause (story O4), and back to the start.
  await page.setInputFiles(FILE_INPUT, [files['notes.docx']]);
  await page.waitFor(() => document.querySelector('.open-failure h2')?.textContent === "HiLight can't open this file", { message: 'the failure screen for notes.docx' });
  await page.clickButton('Back to Home', { within: '.open-failure' });
  await page.waitFor(() => !document.querySelector('.open-failure') && document.querySelector('#upload-area:not(.hidden)'), { message: 'the start screen again' });
  await page.setInputFiles(FILE_INPUT, [files['one-word.epub']]);
  await page.waitForBook();
  assert.equal(await page.evaluate(() => window.__e2e.words().length), 1, 'a good book opens after the bad ones');
}

/** A bad file chosen while a book is open: a message, and the book stays where it was, readable. */
export async function badFileWhileReadingKeepsTheBook(ctx) {
  const files = await books(ctx);
  const page = await openApp(ctx);
  await page.evaluate(() => window.__e2e.scroller().scrollTo(0, 600));
  await page.settled({ atLeast: 300 });
  const top = await page.evaluate(() => window.__e2e.scroller().scrollTop);
  const words = await page.evaluate(() => window.__e2e.words().length);
  for (const name of ['zero.epub', 'not-an-epub.epub', 'truncated.epub']) {
    await page.setInputFiles(FILE_INPUT, [files[name]]);
    await page.waitFor(() => document.querySelector('.error-toast'), { message: `a message for ${name}` });
    await page.settled({ atLeast: 300 });
  }
  const s = await page.evaluate(() => ({ words: window.__e2e.words().length, top: window.__e2e.scroller().scrollTop, busy: window.__e2e.busy(), title: document.querySelector('#book-title')?.textContent }));
  assert.equal(s.words, words, 'the same words are on the page');
  assert.ok(Math.abs(s.top - top) < 2, `the reading position did not move (${top} -> ${s.top})`);
  assert.ok(!s.busy, 'not left loading');
  assert.equal(s.title, 'El reloj de la montaña');
  await page.key('Tab');
  await page.waitFor(() => window.__e2e.popup() !== null, { message: 'the book still answers Tab' });
}

/** Two files chosen at once (the file input takes one): the first opens, the second is ignored, and nothing breaks. */
export async function twoFilesChosenAtOnce(ctx) {
  const files = await books(ctx);
  const page = await openApp(ctx, DESKTOP, { noBook: true });
  await page.setInputFiles(FILE_INPUT, [files['one-word.epub'], files['no-meta.epub']]);
  await page.waitForBook();
  assert.equal(await page.evaluate(() => window.__e2e.words().length), 1, 'the first file');
  assert.deepEqual(page.errors, []);
}

/** A file dragged onto the start screen: two files at once open the first; the page does not navigate away. */
export async function twoFilesDroppedOnTheStartScreen(ctx) {
  const files = await books(ctx);
  const page = await openApp(ctx, DESKTOP, { noBook: true });
  const payload = ['one-word.epub', 'no-meta.epub'].map((n) => readFileSync(files[n]).toString('base64'));
  const result = await page.evaluate((list) => {
    const dt = new DataTransfer();
    list.forEach((b64, i) => dt.items.add(new File([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], `book${i}.epub`)));
    const area = document.querySelector('#upload-area');
    const over = new DragEvent('dragover', { dataTransfer: dt, bubbles: true, cancelable: true });
    area.dispatchEvent(over);
    const drop = new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true });
    area.dispatchEvent(drop);
    return { overPrevented: over.defaultPrevented, dropPrevented: drop.defaultPrevented };
  }, payload);
  assert.deepEqual(result, { overPrevented: true, dropPrevented: true });
  await page.waitForBook();
  assert.equal(await page.evaluate(() => window.__e2e.words().length), 1, 'the first dropped book opened');
}

/**
 * A book dropped while Settings, Help or Practice is open over the book before: the dropped book opens in front, with
 * the place closed. It opened hidden behind the place, and Practice went on with the other book's words (red team, 21 Dec 2026).
 */
export async function aBookDroppedOverAnOpenPlaceOpensInFront(ctx) {
  const files = await books(ctx);
  const b64 = readFileSync(files['one-word.epub']).toString('base64');
  for (const place of ['Settings', 'Help', 'Practice']) {
    const page = await openApp(ctx, DESKTOP);
    if (place === 'Practice') {
      await page.markWord('casa');
      await page.key('Escape');
      await page.key('l');
    } else await page.openPlace(place);
    await page.waitFor(() => document.querySelector('dialog[open].modal') !== null, { message: `${place} open` });
    await page.evaluate((data) => {
      const dt = new DataTransfer();
      dt.items.add(new File([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], 'dropped.epub'));
      document.body.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
    }, b64);
    await page.waitFor(() => window.__e2e.words().length === 1 && !window.__e2e.busy(), { timeout: 15_000, message: `${place}: the dropped book open` });
    await page.waitFor(() => document.querySelector('dialog[open].modal') === null, { timeout: 5_000, message: `${place} closed in front of the dropped book` });
    await page.close();
  }
}

/**
 * A copy of the reader's words dragged onto the window, on the start screen and while reading, as a reader drags a
 * book: the copy is shown with its question to add it, not "HiLight can't open this file" (red team, 21 Dec 2026).
 */
export async function aCopyOfYourWordsDroppedIsOfferedToAdd(ctx) {
  const b64 = readFileSync(ctx.books.fullProfile).toString('base64');
  const dropCopy = (page, target) =>
    page.evaluate(
      (data, at) => {
        const dt = new DataTransfer();
        dt.items.add(new File([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], 'HiLight words, iPhone, 9 Dec 2026, 20.15.json'));
        document.querySelector(at).dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
      },
      b64,
      target,
    );
  for (const [name, options, target] of [
    ['start screen', { noBook: true }, '#upload-area'],
    ['reading screen', {}, '.epub-scroller'],
  ]) {
    const page = await openApp(ctx, DESKTOP, options);
    await dropCopy(page, target);
    await page.waitFor(() => [...document.querySelectorAll('button')].some((b) => b.textContent.includes('Add from this backup')) || document.querySelector('.open-failure'), {
      timeout: 15_000,
      message: `${name}: the copy shown`,
    });
    assert.equal(await page.evaluate(() => document.querySelector('.open-failure')), null, `${name}: no "can't open"`);
    assert.deepEqual(page.errors, [], name);
    await page.close();
  }
}

/** A book file dropped while a book is open: the page takes it and opens it. Dragged text is left alone; two files open the first and say so. */
export async function droppedFileOnTheReadingScreenOpensTheBook(ctx) {
  const files = await books(ctx);
  const page = await openApp(ctx);
  const b64 = readFileSync(files['one-word.epub']).toString('base64');
  // Dragged text or a link is not a file: not taken, so the browser keeps its own handling.
  const text = await page.evaluate(() => {
    const dt = new DataTransfer();
    dt.setData('text/plain', 'casa');
    const drop = new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true });
    document.querySelector('.epub-scroller').dispatchEvent(drop);
    return drop.defaultPrevented;
  });
  assert.equal(text, false, 'dragged text is left alone');
  const result = await page.evaluate((data) => {
    const dt = new DataTransfer();
    const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
    dt.items.add(new File([bytes], 'dropped.epub'));
    dt.items.add(new File([bytes], 'second.epub'));
    const target = document.querySelector('.epub-scroller');
    const over = new DragEvent('dragover', { dataTransfer: dt, bubbles: true, cancelable: true });
    target.dispatchEvent(over);
    const drop = new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true });
    target.dispatchEvent(drop);
    return { overPrevented: over.defaultPrevented, dropPrevented: drop.defaultPrevented };
  }, b64);
  assert.ok(result.overPrevented && result.dropPrevented, `the page takes the drop (${JSON.stringify(result)})`);
  await page.waitFor(() => window.__e2e.words().length === 1 && !window.__e2e.busy(), { timeout: 15_000, message: 'the dropped book is open' });
  assert.match(await page.evaluate(() => document.querySelector('.app').textContent), /Only one book can open at a time/, 'two files: the notice');
}

/** A second book chosen while the first is still loading: the second is the one shown, and the one that comes back after a reload. */
export async function secondBookChosenWhileTheFirstLoads(ctx) {
  const files = await books(ctx);
  const page = await openApp(ctx, DESKTOP, { noBook: true });
  await page.setInputFiles(FILE_INPUT, [ctx.books.large]);
  await page.setInputFiles(FILE_INPUT, [files['one-word.epub']]);
  await page.waitFor(() => window.__e2e.words().length === 1 && !window.__e2e.busy(), { timeout: 20_000, message: 'the second book alone on the page' });
  await page.settled({ atLeast: 2500 });
  const title = () => page.evaluate(() => document.querySelector('#book-title')?.textContent);
  assert.equal(await title(), 'Libro de prueba', 'still the second book once the first had time to finish');
  assert.equal(await page.evaluate(() => window.__e2e.words().length), 1);
  await page.reload();
  await page.waitFor(() => window.__e2e.words().length > 0 && !window.__e2e.busy(), { timeout: 15_000, message: 'a book restored' });
  assert.equal(await title(), 'Libro de prueba', 'the reload brings back the second book, not the first');
}

/** The first chosen is the small book and the second the large one: the large one wins and stays after the small one has long finished. */
export async function largeBookChosenAfterASmallOne(ctx) {
  const files = await books(ctx);
  const page = await openApp(ctx, DESKTOP, { noBook: true });
  await page.setInputFiles(FILE_INPUT, [files['one-word.epub']]);
  await page.setInputFiles(FILE_INPUT, [ctx.books.large]);
  await page.waitFor(() => document.querySelector('#book-title')?.textContent === 'El libro largo' && window.__e2e.words().length > 50 && !window.__e2e.busy(), { timeout: 30_000, message: 'the large book shown' });
  await page.settled({ atLeast: 1500 });
  assert.equal(await page.evaluate(() => document.querySelector('#book-title')?.textContent), 'El libro largo');
}

/** One paragraph of 20,000 words: it opens, Tab starts the mode at once, N walks on, a press in the middle works, and the page does not hang. */
export async function oneHugeParagraph(ctx) {
  const files = await books(ctx);
  const started = Date.now();
  const page = await openApp(ctx, DESKTOP, { book: files['huge-paragraph.epub'] });
  ctx.measure('a 20,000-word paragraph: open', Date.now() - started);
  assert.equal(await page.evaluate(() => window.__e2e.words().length), 20000);
  const t = Date.now();
  await page.key('Tab');
  await page.waitFor(() => window.__e2e.popup() !== null, { timeout: 5000, message: 'Tab starts the mode' });
  ctx.measure('a 20,000-word paragraph: Tab', Date.now() - t);
  for (let i = 0; i < 20; i++) await page.key('n');
  assert.ok(await page.evaluate(() => window.__e2e.popup() !== null), 'the mode is on after 20 steps');
  await page.key('Escape');
  // A long press on a word in the middle of the scrolled text.
  await page.evaluate(() => window.__e2e.scroller().scrollTo(0, window.__e2e.scroller().scrollHeight / 2));
  await page.settled({ atLeast: 500 });
  const mid = await page.evaluate(() => {
    const h = window.__e2e;
    const span = h.words().find((s) => h.inView(s));
    const r = h.rect(span);
    return { x: r.x, y: r.y };
  });
  await page.longPress(mid.x, mid.y);
  await page.waitFor(() => window.__e2e.popup() !== null, { message: 'a press in the middle opens a definition' });
  await page.key('K'.toLowerCase());
  assert.deepEqual(page.errors.filter((e) => !e.includes('Failed to load resource')), []);
}

/** A book with no title, no language and no contents list opens, with a stand-in title, and its words can be worked. */
export async function bookWithoutTitleLanguageOrContents(ctx) {
  const files = await books(ctx);
  const page = await openApp(ctx, DESKTOP, { book: files['no-meta.epub'] });
  assert.equal(await page.evaluate(() => document.querySelector('#book-title')?.textContent), 'Untitled');
  await page.key('Tab');
  await page.waitFor(() => window.__e2e.popup() !== null, { message: 'Tab starts the mode' });
  await page.key('Escape');
  await page.key('t');
  await page.waitFor(() => document.querySelector('#toc-panel.open'), { message: 'the contents panel opens' });
  assert.deepEqual(page.errors.filter((e) => !e.includes('Failed to load resource')), []);
}

// ─── Reload, Back and Forward with each surface open ───────────────────

const OPEN = {
  help: async (page) => page.key('?'),
  settings: async (page) => {
    await page.openDesk();
    await page.clickButton('Settings');
  },
  contents: async (page) => page.key('t'),
  vocabulary: async (page) => page.key('v'),
  text: async (page) => page.openPlace('Text'),
  more: async (page) => page.openDesk(),
  definition: async (page) => define(page, 'casa', 1),
  phrase: async (page) => {
    await define(page, 'casa', 1);
    await page.key('ArrowRight', { shift: true });
    await page.waitFor(() => /^Phrase: /.test(window.__e2e.popupLabel() ?? ''), { message: 'phrase' });
  },
  practice: async (page) => {
    await page.openPlace('Practice');
    await page.waitFor(() => document.querySelector('.practice-content:is([open], .practice-column)'), { message: 'practice' });
  },
};

/** The first word on screen (or the word at `index`) and its top, in pixels from the scroller's top. */
const placeOnScreen = (page, index = -1) =>
  page.evaluate((at) => {
    const h = window.__e2e;
    const words = h.words();
    const word = at >= 0 ? words[at] : h.firstVisible();
    if (!word) return { index: at, y: null };
    return { index: words.indexOf(word), y: Math.round(word.getBoundingClientRect().top - h.scroller().getBoundingClientRect().top) };
  }, index);

/** Reload with each surface open: the book comes back at its place with nothing open, and Tab starts the words. */
export async function reloadWithEachSurfaceOpen(ctx) {
  const page = await openApp(ctx);
  const problems = [];
  for (const [name, open] of Object.entries(OPEN)) {
    await page.evaluate(() => window.__e2e.scroller().scrollTo(0, 400));
    await page.settled({ atLeast: 300 });
    await open(page);
    // The reading position is kept a second after scrolling stops, and when the page is left.
    await page.settled({ atLeast: 1500 });
    // The place is the first word on screen and how far down it sits, not the scroll offset: a column that no slide
    // clears (Help and Settings on a 1000 px laptop) rewraps the text beside it (page-room.ts, #1051), and the same
    // place in the narrower lines is further down the page, where the reload, with nothing open, has full lines.
    const before = await placeOnScreen(page);
    await page.reload();
    try {
      await page.waitFor(() => window.__e2e.words().length > 0 && !window.__e2e.busy(), { timeout: 10_000, message: 'book restored' });
    } catch (error) {
      problems.push(`${name}: ${error.message}`);
      break;
    }
    await page.settled({ atLeast: 300 });
    const s = await snap(page);
    if (s.toc || s.vocab || s.text || s.menu || s.dialog || s.popup) problems.push(`${name}: something is open after the reload: ${JSON.stringify(s)}`);
    const after = await placeOnScreen(page, before.index);
    if (after.y === null || Math.abs(after.y - before.y) > 40) problems.push(`${name}: word ${before.index} at ${before.y} -> ${after.y}`);
    await page.key('Tab');
    const started = await page.waitFor(() => window.__e2e.popup() !== null, { timeout: 3000 }).catch(() => false);
    if (!started) problems.push(`${name}: Tab did not start the words after the reload (focus ${await active(page)})`);
    await page.key('Escape');
  }
  assert.deepEqual(problems, []);
}

/** Leave the app with Back and come Forward with a surface open: the book is there, not the start screen, and nothing is stuck half open. */
export async function backAndForwardWithASurfaceOpen(ctx) {
  const problems = [];
  for (const name of ['help', 'vocabulary', 'definition', 'text']) {
    const page = await openApp(ctx);
    await OPEN[name](page);
    await page.settled({ atLeast: 500 });
    await page.evaluate(() => setTimeout(() => history.back(), 0));
    await page.waitFor(() => location.href === 'about:blank', { timeout: 8000, message: 'left the app' }).catch(() => problems.push(`${name}: Back did not leave the app`));
    await page.session.send('Runtime.evaluate', { expression: 'history.forward()' }).catch(() => {});
    await page.settled({ atLeast: 500 });
    try {
      await page.waitFor(() => location.href.includes('/hilight/') && window.__e2e && window.__e2e.words().length > 0 && !window.__e2e.busy(), { timeout: 12_000, message: 'back in the app with the book' });
    } catch (error) {
      problems.push(`${name}: ${error.message}`);
      continue;
    }
    const s = await snap(page);
    if (!s.bookOpen) problems.push(`${name}: the book is not open`);
    if (s.dialog && name !== 'help') problems.push(`${name}: a dialog came back: ${s.dialog}`);
    // Whether the page was restored whole (back-forward cache) or reloaded, a key must still do something sensible.
    await page.key('Escape');
    await page.key('Escape');
    await page.key('Tab');
    const ok = await page.waitFor(() => window.__e2e.popup() !== null, { timeout: 3000 }).catch(() => false);
    if (!ok) problems.push(`${name}: Tab does not start the words after Forward (focus ${await active(page)})`);
  }
  assert.deepEqual(problems, []);
}

/** The app opened on a phone, a book opened, the page reloaded three times in a row: the same book each time and no duplicate reader. */
export async function repeatedReloads(ctx) {
  const page = await openApp(ctx, PHONE);
  // A reload in the few milliseconds before the book is kept would rightly find nothing to reopen.
  await bookKept(page);
  for (let i = 0; i < 3; i++) {
    await page.reload();
    await page.waitFor(() => window.__e2e.words().length > 0 && !window.__e2e.busy(), { timeout: 10_000, message: 'book restored' });
    assert.equal(await page.evaluate(() => document.querySelectorAll('.epub-scroller').length), 1, 'one reader');
  }
  assert.deepEqual(page.errors.filter((e) => !e.includes('Failed to load resource')), []);
}
