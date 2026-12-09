/**
 * Round A (where messages appear): the states the studies page draws, captured in light, sepia and dark for the
 * mockup-vs-live audit (story MA11). Each test also checks the one thing the state is about. Screenshots go to
 * E2E_SHOTS when it names a folder.
 */
import assert from 'node:assert/strict';

/** These tests were written for the settings that tests started with before 7 Dec 2026 (a tap changes the level; move-on and the bottom toolbar off), not a new reader's: see newPage in run.mjs. */
export const startsWithOldSettings = true;

export const knownDefects = {};

const PHONE = {};
const DESKTOP = { width: 1280, height: 800, mobile: false };
const THEMES = ['light', 'sepia', 'dark'];
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const shot = async (page, name) => {
  if (!process.env.E2E_SHOTS) return;
  await sleep(300);
  await page.screenshot(`${process.env.E2E_SHOTS}/${name}.png`);
};

async function openIn(ctx, theme, size = PHONE, book = ctx.books.spanish) {
  const page = await ctx.newPage(size);
  await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: `try { localStorage.setItem('hilight-theme', ${JSON.stringify(theme)}); } catch {}` });
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(book);
  await page.waitFor(() => !window.__e2e.busy() && window.__e2e.words().length > 0, { message: 'the book' });
  return page;
}

const rectIn = (page, selector) =>
  page.evaluate((sel) => {
    const el = window.__e2e.root().querySelector(sel);
    return el ? window.__e2e.rect(el) : null;
  }, selector);

/** SP1: the message line just above the panel after a mark, phone and desktop. */
export async function topRowAfterAMark(ctx) {
  for (const [size, label] of [
    [PHONE, 'phone'],
    [DESKTOP, 'desktop'],
  ]) {
    for (const theme of THEMES) {
      const page = await openIn(ctx, theme, size);
      const word = await page.wordRect('casa', 0, { scroll: true });
      await page.longPress(word.x, word.y);
      await page.waitFor(() => window.__e2e.popup()?.querySelector('.level-band'), { message: 'the panel' });
      await shot(page, `ma1-${label}-${theme}-before`);
      await page.clickButton('Learning', { within: '.hl-popup .level-band', partial: true });
      await page.waitFor(() => window.__e2e.popup()?.querySelector('.panel-message-line .undo-button'), { message: 'Undo in the message line' });
      const row = await page.evaluate(() => window.__e2e.popup().querySelector('.panel-message-line').textContent);
      // The phone's line is one wide Undo naming what it takes back (ergonomics round 3); a laptop's keeps Undo at its end.
      assert.match(row, label === 'phone' ? /^Undo casa: Learning$/ : /^Aacasa: Learning\s*Undo casa$/);
      await shot(page, `ma1-${label}-${theme}-after`);
      await page.close();
    }
  }
}

/** MA4 and MA10: the chapter end after Mark them Known: the card says it, with Undo; This reading session in full. */
export async function chapterEndAfterMarkKnown(ctx) {
  for (const theme of THEMES) {
    const page = await openIn(ctx, theme);
    const end = async () => {
      await page.evaluate(() => {
        const s = window.__e2e.scroller();
        s.scrollTop = s.scrollHeight;
      });
      await page.settled({ atLeast: 300 });
    };
    await end();
    await page.waitFor(() => window.__e2e.root().querySelector('.hl-mark-rest-btn'), { message: 'Mark them Known' });
    await end();
    const button = await rectIn(page, '.hl-mark-rest-btn');
    await page.click(button.x, button.y);
    await page.settled({ atLeast: 500 });
    const yes = await page.waitFor(() => (window.__e2e.root().querySelector('.hl-mark-rest-yes[data-ready]') ? window.__e2e.rect(window.__e2e.root().querySelector('.hl-mark-rest-yes')) : null), { message: 'Mark Known' });
    await page.click(yes.x, yes.y);
    await page.waitFor(() => window.__e2e.root().querySelector('.hl-mark-rest-undo'), { message: 'the card with Undo' });
    await page.settled({ atLeast: 1600 });
    await shot(page, `ma4-chapter-end-${theme}`);
    await page.close();
  }
}

/** MA5: the guessed language as a line in the book. */
export async function guessedLanguageLine(ctx) {
  for (const theme of THEMES) {
    const page = await openIn(ctx, theme, PHONE, ctx.books.messy);
    await page.waitFor(() => window.__e2e.root().querySelector('.hl-chapter-start-row')?.shadowRoot?.querySelector('.hl-assumed-line'), { message: 'the line' });
    await page.evaluate(() => (window.__e2e.scroller().scrollTop = 0));
    await shot(page, `ma5-assumed-${theme}`);
    await page.close();
  }
}

/** MA4: a removed book's row in Your books, with Undo. */
export async function removedBookRow(ctx) {
  for (const theme of THEMES) {
    const page = await ctx.newPage();
    await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: `try { localStorage.setItem('hilight-theme', ${JSON.stringify(theme)}); } catch {}` });
    await page.goto(ctx.appUrl);
    await page.openBook(ctx.books.spanish);
    await page.openBook(ctx.books.arabic);
    await page.moreBooks();
    await page.waitFor(() => document.querySelectorAll('.start-recent-book').length >= 1, { message: 'Your books' });
    const remove = await page.evaluate(() => window.__e2e.rect(document.querySelector('.start-recent-book .start-book-remove')));
    await page.clickButton('Remove El reloj de la montaña from recent books', { within: '.start-books' });
    await page.waitFor(() => document.querySelector('.start-removed-book'), { message: 'the removed row' });
    const undo = await page.evaluate(() => window.__e2e.rect(document.querySelector('.start-removed-undo')));
    assert.ok(Math.abs(undo.right - remove.right) <= 2, `Undo where × was (${undo.right}, ${remove.right})`);
    await page.evaluate(() => document.querySelector('.start-recent').scrollIntoView({ block: 'center' }));
    await shot(page, `ma4-removed-book-${theme}`);
    await page.close();
  }
}
