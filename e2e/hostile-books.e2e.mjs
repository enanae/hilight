/**
 * Books made to attack the reader (safety epic, story S10; the books are in
 * hostile-books.mjs). Intended behaviour: no script in a book runs, a book
 * reaches nothing on the web (any request the tests do not answer fails the
 * test, see lib/network.mjs, as does anything the Content Security Policy
 * refuses), no book covers the app's controls, and the app stays usable
 * after each, so that another book opens and its words can be marked.
 */
import assert from 'node:assert/strict';
import { STRANGE_WORDS, writeHostileBooks } from './hostile-books.mjs';
import { DESKTOP, PHONE, openApp, sleep } from './edge-lib.mjs';

export const knownDefects = {};

const FILE_INPUT = 'input[type="file"][accept*=".epub"]';

async function books(ctx) {
  return writeHostileBooks(ctx.tempDir());
}

/** Whether a script from the book ran; any value it set says which one. */
const pwned = (page) => page.evaluate(() => window.__pwned ?? null);

/**
 * The app still works: "casa", in every book of the pack, opens its word panel when tapped, changes level when one is
 * pressed there, and the panel then closes.
 */
async function stillUsable(page) {
  const rect = await page.wordRect('casa', 0, { scroll: true });
  assert.ok(rect, 'a span for "casa"');
  const before = await page.evaluate((w) => window.__e2e.levelsOf(w)[0], rect.word);
  await page.markWord('casa', before === '2' ? 'Learning' : 'Known');
  await page.waitFor((w, was) => window.__e2e.levelsOf(w)[0] !== was, { message: 'a marked word changes level' }, rect.word, before);
  await page.key('Escape');
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'the panel closes' });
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

/**
 * Strange text (red-team crash list, 21 Dec 2026): one "word" of 40,000 letters, zero-width spaces, a letter under 500
 * accents, 2,000 emoji families, direction marks and a number of 50,000 digits. The book opens quickly, each strange
 * word that is a word opens its panel and takes a level, Next word steps over all of them, and Vocabulary opens with
 * them in it.
 */
export async function strangeTextLeavesTheAppUsable(ctx) {
  const files = await books(ctx);
  const opened = Date.now();
  const page = await openApp(ctx, PHONE, { book: files['strange.epub'] });
  const openMs = Date.now() - opened;
  const problems = [];
  if (openMs > 15_000) problems.push(`the book took ${openMs} ms to open`);
  // The spans the strange words became: those whose text is part of one of them, longest first.
  const spans = await page.evaluate((words) => {
    const parts = window.__e2e.words().map((s, i) => ({ i, text: s.textContent })).filter(({ text }) => Object.values(words).some((w) => text.length > 2 && w.includes(text) && w !== text.repeat(1)) || text.length > 100);
    return parts.sort((a, b) => b.text.length - a.text.length).slice(0, 6).map(({ i, text }) => ({ i, length: text.length }));
  }, STRANGE_WORDS);
  for (const { i, length } of spans) {
    const rect = await page.evaluate(async (n) => {
      const span = window.__e2e.words()[n];
      await window.__e2e.reach(span);
      // A word of many lines is tapped on its first line, brought to the middle of the screen.
      const first = () => span.getClientRects()[0];
      const scroller = window.__e2e.scroller();
      scroller.scrollTop += first().top - scroller.clientHeight / 2;
      const r = first();
      return r ? { x: r.left + Math.min(r.width, 40) / 2, y: r.top + r.height / 2 } : null;
    }, i);
    if (!rect) continue;
    await page.settled({ atLeast: 300 });
    const tapped = Date.now();
    await page.click(rect.x, rect.y);
    const shown = await page.waitFor(() => window.__e2e.popup(), { message: `a panel for a word of ${length} characters`, timeout: 10_000 }).catch(() => null);
    if (!shown) {
      problems.push(`a word of ${length} characters opened no panel`);
      continue;
    }
    if (Date.now() - tapped > 3000) problems.push(`a word of ${length} characters took ${Date.now() - tapped} ms to open its panel`);
    await page.clickButton('Known', { within: '.hl-popup .level-band', partial: true });
    await page.key('Escape');
    await page.waitFor(() => window.__e2e.popup() === null, { message: 'the panel closes' });
  }
  // Next word from the top, over every strange paragraph.
  await page.evaluate(() => { window.__e2e.scroller().scrollTop = 0; });
  await page.startStepping();
  for (let step = 0; step < 60; step++) await page.key('ArrowRight');
  await page.waitFor(() => window.__e2e.popup(), { message: 'Next word still steps', timeout: 10_000 }).catch(() => problems.push('Next word stopped'));
  await page.key('Escape');
  await page.openPlace('Vocabulary');
  await page.waitFor(() => document.querySelector('#vocab-panel.open .vt-word, #vocab-panel.open [class*="row"]'), { message: 'Vocabulary open with words', timeout: 15_000 }).catch(() => problems.push('Vocabulary did not open'));
  await page.key('Escape');
  await page.settled({ atLeast: 300 });
  assert.deepEqual(problems, [], 'strange text leaves the app usable');
  assert.ok(spans.length >= 3, `the strange words became words (${JSON.stringify(spans)})`);
  assert.equal(await pwned(page), null);
}
