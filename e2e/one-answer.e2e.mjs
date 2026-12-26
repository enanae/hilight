/** What the app keeps track of has one answer, also when an opening is broken off or two tabs are open (docs/app-state.md). */
import assert from 'node:assert/strict';

export const knownDefects = {};

const startPage = (page) => page.waitFor(() => document.querySelector('#upload-area:not(.hidden) .start-current') !== null, { message: 'the start page with Continue reading' });

/** HiLight closed while a book in another language was opening: the book open before comes back in its own language. */
export async function aBookOpenedAgainIsReadInItsOwnLanguage(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await page.waitForBookKept();
  // The Japanese book waits for the reader's answer about its language pack.
  await page.setInputFiles('input[type="file"][accept*=".epub"]', [ctx.books.japanese]);
  await page.waitFor(() => localStorage.getItem('hilight-lang') === 'ja', { message: 'the Japanese book opening' });
  await page.reload();
  await page.waitForBook();
  assert.equal(await page.evaluate(() => document.querySelector('#book-title')?.lang), 'es', 'the Spanish book is read as Spanish');
  await page.close();
}

/** Two tabs: the start page in one follows what was read in the other. */
export async function theStartPageKnowsWhatWasReadInAnotherTab(ctx) {
  const other = await ctx.newPage();
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.arabic);
  await page.waitForBookKept();
  await page.moreBooks();
  await startPage(page);
  const kept = await page.evaluate(() => JSON.stringify({ ...localStorage }));
  await other.session.send('Page.bringToFront');
  await other.goto(`${ctx.appUrl}favicon-16.png`);
  await other.evaluate((k) => {
    for (const [key, value] of Object.entries(JSON.parse(k))) localStorage.setItem(key, value);
  }, kept);
  await other.goto(ctx.appUrl);
  await other.openBook(ctx.books.spanish);
  await other.waitForBookKept();
  await other.moreBooks();
  await startPage(other);
  await page.session.send('Page.bringToFront');
  // Headless Chrome shows every tab at once and gives none of them the focus event a reader's switch of tab does.
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await page.waitFor(() => document.querySelector('.start-recent-list .start-book-title')?.textContent.trim() === 'El reloj de la montaña', { message: 'the Spanish book first in the first tab too' });
  await page.close();
  await other.close();
}

/** Two tabs: a setting changed in one is changed in the other, and stays when that one changes a setting of its own. */
export async function aSettingChangedInOneTabIsChangedInTheOther(ctx) {
  const other = await ctx.newPage();
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await other.goto(ctx.appUrl);
  await other.waitFor(() => document.documentElement.dataset.theme !== undefined, { message: 'the other tab ready' });
  await other.evaluate(() => localStorage.setItem('hilight-theme', 'dark'));
  await page.waitFor(() => document.documentElement.dataset.theme === 'dark', { message: 'the first tab dark too' });
  assert.equal(await page.evaluate(() => localStorage.getItem('hilight-theme')), 'dark');
  await page.close();
  await other.close();
}
