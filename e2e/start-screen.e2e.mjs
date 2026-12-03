/** The start screen (plan D1, D6): recent books, each reopened where it was left, and a starter book that opens at once. */
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

const STARTER_ES = fileURLToPath(new URL('../public/starters/es.epub', import.meta.url));

export const knownDefects = {};

async function closeBook(page) {
  await page.openDesk();
  await page.waitFor(() => document.querySelector('#desk'), { message: 'the More menu open' });
  await page.clickButton('Other books', { within: '#desk' });
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden) .start-book'), { message: 'the start screen with its recent books' });
}

const recentTitles = (page) => page.evaluate(() => [...document.querySelectorAll('.start-book-title')].map((t) => t.textContent));

export async function closedBooksStayOnTheListMostRecentFirst(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await page.openBook(ctx.books.arabic);
  await closeBook(page);
  assert.deepEqual(await recentTitles(page), ['الخريطة القديمة', 'El reloj de la montaña']);

  // A reload keeps the list and, with no book open when the page was left, stays on the start screen.
  await page.reload();
  await page.waitFor(() => document.querySelectorAll('.start-book').length === 2, { message: 'two recent books after a reload' });
  assert.equal(await page.evaluate(() => window.__e2e.words().length), 0, 'no book is reopened');
}

export async function recentBookReopensWhereItWasLeft(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await page.openPlace('Contents');
  await page.clickButton('El puente', { within: '#toc-panel' });
  await page.waitFor(() => window.__e2e.root().querySelector('#cap2') && !window.__e2e.busy(), { message: 'chapter 2 shown' });
  await closeBook(page);

  // The book read last is the large one, gone on with by Continue.
  await page.clickButton('Continue', { within: '.start-current' });
  await page.waitForBook();
  assert.ok(await page.evaluate(() => window.__e2e.root().querySelector('#cap2') !== null), 'the book opens at chapter 2, where it was left');
}

export async function recentBookCanBeRemoved(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await page.openBook(ctx.books.arabic);
  await closeBook(page);
  await page.clickButton('Remove El reloj de la montaña from recent books', { within: '.start-books' });
  await page.waitFor(() => document.querySelectorAll('.start-book').length === 1, { message: 'one recent book left' });
  await page.reload();
  await page.waitFor(() => document.querySelectorAll('.start-book').length === 1, { message: 'still one after a reload' });
  assert.deepEqual(await recentTitles(page), ['الخريطة القديمة']);
}

export async function starterBookOpensAtOnce(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#start-language-select'), { message: 'the language question' });
  await page.evaluate(() => {
    const select = document.querySelector('#start-language-select');
    select.value = 'es';
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await page.clickButton('Start with this book', { within: '#upload-area' });
  await page.waitFor(() => document.querySelector('.reader-area.open') && document.querySelector('#upload-area.hidden') && !window.__e2e.busy(), {
    timeout: 30_000,
    message: 'the starter book open',
  });
  // It opens past Gutenberg's notice and the title pages, on the first sentence of the book's own text.
  await page.waitFor(() => window.__e2e.firstVisible()?.textContent === 'Hace', { timeout: 10_000, message: 'the book open on its first sentence' });
  // Gutenberg's notice, still in the book above it, has no marked words.
  assert.equal(await page.evaluate(() => window.__e2e.root().querySelectorAll('#pg-header .hl-word, #pg-footer .hl-word, .pg-boilerplate .hl-word').length), 0);
  // It is on the shelf like any book.
  await closeBook(page);
  const [title] = await recentTitles(page);
  assert.match(title, /^Ratón Pérez/);
}

export async function starterBookOpensInTheCatalogueLanguage(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#start-language-select'), { message: 'the language question' });
  // The French reader's file is labelled English, the language of its preface.
  await page.evaluate(() => {
    const select = document.querySelector('#start-language-select');
    select.value = 'fr';
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await page.clickButton('Start with this book', { within: '#upload-area' });
  await page.waitFor(() => document.querySelector('#upload-area.hidden') && !window.__e2e.busy(), { timeout: 30_000, message: 'the starter book open' });
  // Past the English notes for the teacher, on the first sentence of the first story.
  await page.waitFor(() => window.__e2e.firstVisible()?.textContent === 'Il', { timeout: 10_000, message: 'the book open on "Il y avait une fois"' });
  await closeBook(page);
  await page.waitFor(() => document.querySelector('.start-book-meta')?.textContent.includes('French'), { message: 'the book listed as French' });
}

export async function koreanStarterBookOpensWithItsWordsMarked(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#start-language-select'), { message: 'the language question' });
  await page.evaluate(() => {
    const select = document.querySelector('#start-language-select');
    select.value = 'ko';
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await page.clickButton('Start with this book', { within: '#upload-area' });
  await page.waitFor(() => document.querySelector('#upload-area.hidden') && !window.__e2e.busy(), { timeout: 30_000, message: 'the Korean starter book open' });
  // It opens on its title page; the first tale is next.
  await page.waitFor(() => window.__e2e.words().some((word) => word.textContent === '방정환'), { timeout: 30_000, message: 'the title page with its words marked' });
  await page.evaluate(() => window.__e2e.root().querySelector('.hl-start-next').click());
  await page.waitFor(() => !window.__e2e.busy() && document.querySelector('#footline .footline-chapter')?.textContent === '금도끼', { timeout: 30_000, message: 'the first tale' });
  await page.waitFor(() => window.__e2e.words().length > 50, { timeout: 30_000, message: 'the first tale with its words marked' });
  // Korean asks once whether to download better word data; the words are marked either way.
  await page.waitFor(() => window.__e2e.button('No thanks'), { timeout: 10_000, message: 'the question about Korean word data' });
  await page.clickButton('No thanks');
  await closeBook(page);
  await page.waitFor(() => document.querySelector('.start-book-meta')?.textContent.includes('Korean'), { message: 'the book listed as Korean' });
}

/** Continue from the start page, again and again, comes back to the same first word: the place does not creep up a line each time. */
export async function continueKeepsTheSameFirstWord(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  // The Spanish starter book: its pictures float beside the text, as in the walk-through where the place crept up.
  await page.openBook(STARTER_ES);
  // Safari draws a word's box further below its letters than Chrome does: the line above a place put at the top
  // showed a sliver of its boxes, and each Continue moved the place up a line (walk-through, 3 Dec). Taller word
  // boxes give Chrome the same sliver.
  const tallWordBoxes = () =>
    page.evaluate(() => {
      const root = window.__e2e.root();
      if (root.querySelector('style[data-e2e-tall]')) return;
      const style = document.createElement('style');
      style.dataset.e2eTall = '';
      style.textContent = '.hl-word { padding-block-end: 0.35em !important; }';
      root.append(style);
    });
  await tallWordBoxes();
  const firstWord = () =>
    page.evaluate(() => {
      // The first word at least half on screen: a sliver of the line above is not where the reader is.
      const top = window.__e2e.scroller().getBoundingClientRect().top;
      const words = window.__e2e.words();
      const index = words.findIndex((w) => {
        const r = w.getBoundingClientRect();
        return r.height > 0 && r.top + r.height / 2 > top;
      });
      return { index, text: words[index]?.textContent };
    });
  // Partly above the top of the page, as a place usually is.
  // In the middle of a paragraph, so that the line above the place is text, not a picture.
  await page.evaluate(() => {
    const s = window.__e2e.scroller();
    const words = window.__e2e.words();
    const lineTop = (w) => w.getBoundingClientRect().top;
    let i = Math.floor(words.length * 0.3);
    while (i < words.length - 1 && !(lineTop(words[i]) > lineTop(words[i - 1]) && lineTop(words[i]) - lineTop(words[i - 1]) < 60 && words[i].closest('p') === words[i - 12]?.closest('p'))) i++;
    s.scrollTop += lineTop(words[i]) - s.getBoundingClientRect().top + 7;
  });
  await new Promise((done) => setTimeout(done, 600));
  const before = await firstWord(page);
  for (const time of ['first', 'second', 'third']) {
    await closeBook(page);
    await page.clickButton('Continue', { within: '.start-current' });
    await page.waitForBook();
    await tallWordBoxes();
    await new Promise((done) => setTimeout(done, 800));
    const after = await firstWord(page);
    assert.equal(after.index, before.index, `after Continue a ${time} time, the first word on screen is "${before.text}" (#${before.index}), not "${after.text}" (#${after.index})`);
  }
}
