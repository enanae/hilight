/**
 * Books made to attack the reader (safety epic, story S10; the books are in
 * hostile-books.mjs). Intended behaviour: no script in a book runs, a book
 * reaches nothing on the web (any request the tests do not answer fails the
 * test, see lib/network.mjs, as does anything the Content Security Policy
 * refuses), no book covers the app's controls, and the app stays usable
 * after each, so that another book opens and its words can be marked.
 */
import assert from 'node:assert/strict';
import { writeHostileBooks } from './hostile-books.mjs';
import { DESKTOP, PHONE, openApp, sleep } from './edge-lib.mjs';

/** These tests were written for the settings that tests started with before 7 Dec 2026 (a tap changes the level; move-on and the bottom toolbar off), not a new reader's: see newPage in run.mjs. */
export const startsWithOldSettings = true;

export const knownDefects = {};

const FILE_INPUT = 'input[type="file"][accept*=".epub"]';

async function books(ctx) {
  return writeHostileBooks(ctx.tempDir());
}

/** Whether a script from the book ran; any value it set says which one. */
const pwned = (page) => page.evaluate(() => window.__pwned ?? null);

/**
 * The app still works: "casa", in every book of the pack, changes level when tapped; once it is Known (after a few
 * books), a tap opens its definition instead (QM3), which then closes.
 */
async function stillUsable(page) {
  const rect = await page.wordRect('casa', 0, { scroll: true });
  assert.ok(rect, 'a span for "casa"');
  const before = await page.evaluate((w) => window.__e2e.levelsOf(w)[0], rect.word);
  await page.click(rect.x, rect.y);
  if (before !== '2') {
    await page.waitFor((w, was) => window.__e2e.levelsOf(w)[0] !== was, { message: 'a tapped word changes level' }, rect.word, before);
    return;
  }
  await page.waitFor(() => window.__e2e.popup() !== null, { message: 'a tapped Known word opens its definition' });
  await page.key('Escape');
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'the definition closes' });
}

/**
 * The policy refusals that reading a hostile book is expected to cause, taken
 * off the page's list so that run.mjs does not fail the test for them. Chrome
 * checks the policy while the book is parsed in detached documents, before the
 * sanitiser removes the markup, so a book's handlers and <base> are refused
 * there. Only those two kinds are expected; anything else stays and fails.
 */
function takeRefusedBookMarkup(page) {
  const expected = (v) => v.startsWith('script-src-attr ') || v.startsWith('base-uri ');
  const refused = page.cspViolations.filter(expected);
  page.cspViolations = page.cspViolations.filter((v) => !expected(v));
  return refused;
}

/** No script hidden in a book runs: script tags, handlers, javascript: links, SVG, frames, plugins, forms, mutation tricks. */
export async function noScriptInABookRuns(ctx) {
  const files = await books(ctx);
  const page = await openApp(ctx, DESKTOP, { book: files['scripts.epub'] });
  await page.settled({ atLeast: 500 });
  assert.equal(await pwned(page), null, 'no script ran on opening');
  const html = await page.evaluate(() => window.__e2e.content().innerHTML);
  for (const banned of ['<script', 'onerror', 'onload', 'onclick', 'onmouseover', 'javascript:', '<iframe', '<object', '<embed', '<form', '<meta', '<base']) {
    assert.ok(!html.includes(banned), `the shown book holds no ${banned}`);
  }
  // Pressing the link and hovering the word that had handlers does nothing either.
  const link = await page.evaluate(() => {
    const word = window.__e2e.words('enlace')[0];
    return word ? window.__e2e.rect(word) : null;
  });
  assert.ok(link, 'the link text is shown');
  await page.click(link.x, link.y);
  await page.settled({ atLeast: 300 });
  assert.equal(await pwned(page), null, 'no script ran after a press on the link');
  assert.ok(new URL(await page.evaluate(() => location.href)).origin === new URL(ctx.appUrl).origin, 'the page stayed on HiLight');
  await stillUsable(page);
  assert.ok(takeRefusedBookMarkup(page).length > 0, 'the policy refused the book\'s handlers too');
}

/** A book reaches nothing on the web: pictures, sound, video, backgrounds, SVG references, stylesheets and fonts from outside. */
export async function aBookLoadsNothingFromTheWeb(ctx) {
  const files = await books(ctx);
  const page = await openApp(ctx, DESKTOP, { book: files['outside.epub'] });
  await page.settled({ atLeast: 1000 });
  const html = await page.evaluate(() => window.__e2e.content().innerHTML);
  assert.ok(!html.includes('evil.example/pixel') && !html.includes('poster') && !html.includes('<video') && !html.includes('<audio'), 'nothing in the shown book points at the web');
  // Requests to evil.example would fail the test by themselves (run.mjs); this says so plainly.
  assert.deepEqual(page.unexpectedRequests, []);
  await stillUsable(page);
}

/** A book's styles cannot cover the app's controls with a box over the whole screen. */
export async function aBookCannotCoverTheControls(ctx) {
  const files = await books(ctx);
  for (const size of [DESKTOP, PHONE]) {
    const page = await openApp(ctx, size, { book: files['cover.epub'] });
    const covered = await page.evaluate(() => {
      const host = window.__e2e.host();
      return [...document.querySelectorAll('button')]
        .filter((b) => !host?.contains(b) && b.offsetParent !== null)
        .filter((b) => {
          const r = b.getBoundingClientRect();
          if (r.width === 0 || r.bottom < 0 || r.top > innerHeight) return false;
          return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === host;
        })
        .map((b) => b.getAttribute('aria-label') || b.textContent.trim());
    });
    assert.deepEqual(covered, [], `no control under the book's box (${size.width} wide)`);
    await page.close();
  }
}

/** Odd paths, deep nesting and a picture that would unpack to 50 MB: each book opens (or is refused) and the app goes on. */
export async function oddBooksLeaveTheAppUsable(ctx) {
  const files = await books(ctx);
  const page = await openApp(ctx, PHONE, { book: files['paths.epub'] });
  await stillUsable(page);
  await page.openBook(files['deep.epub'], { timeout: 30_000 });
  await stillUsable(page);
  // The bomb is refused when opened, with its own message, and the book open before stays.
  await page.setInputFiles(FILE_INPUT, [files['bomb.epub']]);
  const message = await page.waitFor(() => document.querySelector('.error-toast')?.textContent ?? null, { message: 'a message for the bomb' });
  assert.match(message, /damaged or unsafe/);
  assert.equal(await page.evaluate(() => document.querySelector('#book-title')?.textContent), 'Deep', 'the book open before stays');
  await stillUsable(page);
  assert.equal(await pwned(page), null);
}
