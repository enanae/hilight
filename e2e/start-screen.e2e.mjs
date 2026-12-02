/** The start screen (plan D1, D6): recent books, each reopened where it was left, and a starter book that opens at once. */
import assert from 'node:assert/strict';

export const knownDefects = {};

async function closeBook(page) {
  await page.clickButton('More', { within: '.reader-toolbar' });
  await page.waitFor(() => document.querySelector('#overflow-menu.open'), { message: 'the More menu open' });
  await page.clickButton('Close book', { within: '#overflow-menu', partial: true });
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
  await page.clickButton('Contents', { within: '.reader-toolbar' });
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
  // It opens on the tale's first line, in Spanish: no cover, licence or title page first, and its drop cap reads as a letter.
  const first = await page.evaluate(() => window.__e2e.words().slice(0, 4).map((span) => span.textContent).join(' '));
  assert.equal(first, 'Entre la muerte del');
  // It is on the shelf like any book.
  await closeBook(page);
  const [title] = await recentTitles(page);
  assert.match(title, /^Ratón Pérez/);
}

export async function starterBookOpensInTheCatalogueLanguage(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#start-language-select'), { message: 'the language question' });
  await page.evaluate(() => {
    const select = document.querySelector('#start-language-select');
    select.value = 'fr';
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await page.clickButton('Start with this book', { within: '#upload-area' });
  await page.waitFor(() => document.querySelector('#upload-area.hidden') && !window.__e2e.busy(), { timeout: 30_000, message: 'the starter book open' });
  // On the first tale, and Next chapter goes to the second one.
  const opening = () => page.evaluate(() => window.__e2e.words().slice(0, 3).map((span) => span.textContent).join(' '));
  assert.equal(await opening(), 'LES TROIS OURS');
  await page.evaluate(() => window.__e2e.root().querySelector('.hl-start-next:not([hidden])').click());
  await page.waitFor(() => window.__e2e.words()[0]?.textContent === 'LES' && window.__e2e.words()[1]?.textContent === 'QUATRE' && !window.__e2e.busy(), {
    message: 'the second tale',
  });
  await closeBook(page);
  await page.waitFor(() => document.querySelector('.start-book-meta')?.textContent.includes('French'), { message: 'the book listed as French' });
}
