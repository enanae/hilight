/**
 * Continue reading opens the book the reader had open last, whichever way they left it. Ane, 25 Dec 2026: a Finnish
 * book closed with Home, and Continue reading opened a Chinese one. Each test reads on in a book in one language, opens
 * a book in another at its first page, leaves it there in one way, and goes on from the start page.
 */
import assert from 'node:assert/strict';

export const knownDefects = {};

const READ_BEFORE = 'الخريطة القديمة';
const READ_LAST = 'El reloj de la montaña';
const DAYS_LATER_MS = 5 * 24 * 60 * 60 * 1000;

const startPage = (page) => page.waitFor(() => document.querySelector('#upload-area:not(.hidden) .start-current') !== null, { message: 'the start page with Continue reading' });

async function readSome(page) {
  await page.evaluate(() => {
    const scroller = window.__e2e.scroller();
    scroller.scrollTop = scroller.scrollHeight / 3;
  });
  await page.waitForPlaceKept();
}

/** A reader who has read in the Arabic book and has just opened the Spanish one, still at its first page. */
async function readerOfTwoBooks(ctx, options) {
  const page = await ctx.newPage(options);
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.arabic);
  await page.waitForBookKept();
  await readSome(page);
  await page.moreBooks();
  await startPage(page);
  await page.openBook(ctx.books.spanish);
  await page.waitForBookKept();
  return page;
}

const bookOpen = (page) => page.evaluate(() => document.querySelector('#book-title')?.textContent.trim());

async function continueOpens(page, title, when) {
  await startPage(page);
  // The book Continue reading opens is the first of Recent books just above it.
  await page.waitFor((t) => document.querySelector('.start-recent-list .start-book-title')?.textContent.trim() === t, { message: `${title} first in Recent books ${when}` }, title);
  await page.clickButton('Continue reading', { within: '.start-current' });
  await page.waitForBook();
  assert.equal(await bookOpen(page), title, `Continue reading ${when}`);
}

export async function afterHomeInTheListOfBooks(ctx) {
  const page = await readerOfTwoBooks(ctx);
  await page.moreBooks();
  await continueOpens(page, READ_LAST, 'after Home in the list of books');
  await page.close();
}

export async function afterHomeInTheMenu(ctx) {
  const page = await readerOfTwoBooks(ctx);
  await page.openDesk();
  await page.clickButton('Home', { within: '#desk' });
  await continueOpens(page, READ_LAST, 'after Home in the menu');
  await page.close();
}

export async function afterTheKeysThatCloseABook(ctx) {
  const page = await readerOfTwoBooks(ctx, { width: 1280, height: 800 });
  for (const key of ['h', 'w']) {
    await page.key(key);
    await continueOpens(page, READ_LAST, `after the key ${key.toUpperCase()}`);
  }
  await page.close();
}

/** A chapter that takes a while to load, as a long one does on a phone, and Home pressed meanwhile. */
export async function inTheChapterChosenJustBeforeHome(ctx) {
  const page = await readerOfTwoBooks(ctx);
  await page.openPlace('Contents');
  await page.waitFor(() => document.querySelectorAll('#toc-panel.open .toc-link').length > 2, { message: 'the chapters in Contents' });
  await page.session.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const leftWhileLoading = await page.evaluate(async () => {
    const nextTask = () => new Promise((done) => {
      const { port1, port2 } = new MessageChannel();
      port1.onmessage = done;
      port2.postMessage(null);
    });
    document.querySelectorAll('#toc-panel .toc-link')[2].click();
    for (const deadline = performance.now() + 5000; !window.__e2e.busy() && performance.now() < deadline; ) await nextTask();
    const loading = window.__e2e.busy();
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'h', code: 'KeyH', bubbles: true }));
    return loading;
  });
  await page.session.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  assert.ok(leftWhileLoading, 'the chapter was still loading when Home was pressed');
  await continueOpens(page, READ_LAST, 'after a chapter was chosen');
  await page.openPlace('Contents');
  const at = await page.waitFor(() => document.querySelector('#toc-panel.open [aria-current="true"] .toc-name')?.textContent.trim(), { message: 'the chapter marked in Contents' });
  assert.equal(at, 'La montaña', 'the chapter chosen is the one gone on with');
  await page.close();
}

export async function afterAReload(ctx) {
  const page = await readerOfTwoBooks(ctx);
  await page.reload();
  await page.waitForBook();
  assert.equal(await bookOpen(page), READ_LAST, 'the book open is opened again');
  await page.moreBooks();
  await page.reload();
  await continueOpens(page, READ_LAST, 'after Home and a reload');
  await page.close();
}

export async function daysLater(ctx) {
  const page = await readerOfTwoBooks(ctx);
  await page.session.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `{ const now = Date.now.bind(Date); Date.now = () => now() + ${DAYS_LATER_MS}; }`,
  });
  await page.reload();
  await page.waitForBook();
  await page.moreBooks();
  await continueOpens(page, READ_LAST, 'days later');
  await page.close();
}

export async function afterAnotherBookWasReadInAnotherTab(ctx) {
  // Its tab first: a new tab clears the app's storage (run.mjs).
  const other = await ctx.newPage();
  const page = await readerOfTwoBooks(ctx);
  // The other tab's first page clears localStorage, which the two share: put back before the app opens there.
  const kept = await page.evaluate(() => JSON.stringify({ ...localStorage }));
  await other.goto(`${ctx.appUrl}favicon-16.png`);
  await other.evaluate((k) => {
    for (const [key, value] of Object.entries(JSON.parse(k))) localStorage.setItem(key, value);
  }, kept);
  await other.session.send('Page.bringToFront');
  await other.goto(ctx.appUrl);
  await other.waitForBook();
  await other.moreBooks();
  await startPage(other);
  await other.clickButton(READ_BEFORE, { within: '.start-recent-list', partial: true });
  await other.waitForBook();
  await other.moreBooks();
  await startPage(other);
  // Back in the first tab, where the Spanish book is still open.
  await page.session.send('Page.bringToFront');
  await page.moreBooks();
  await continueOpens(page, READ_LAST, 'in the tab the book was closed in');
  await page.close();
  await other.close();
}

/** Home pressed while the book just opened is still being kept on the device: it stays closed, and Continue reading opens it. */
export async function afterHomeBeforeTheBookIsKept(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.arabic);
  await page.waitForBookKept();
  await readSome(page);
  await page.moreBooks();
  await startPage(page);
  // The file is read slowly, as a large one is on a phone.
  await page.evaluate(() => {
    const read = Blob.prototype.arrayBuffer;
    Blob.prototype.arrayBuffer = async function () {
      const bytes = await read.call(this);
      if (window.__e2e.words().length > 0) await new Promise((done) => setTimeout(done, 1500));
      return bytes;
    };
  });
  await page.openBook(ctx.books.spanish);
  await page.moreBooks();
  await startPage(page);
  await page.waitFor((t) => document.querySelector('.start-recent-list .start-book-title')?.textContent.trim() === t, { message: 'the book kept after all' }, READ_LAST);
  await page.reload();
  await page.settled({ atLeast: 500 });
  assert.equal(await page.evaluate(() => window.__e2e.words().length), 0, 'a book closed before it was kept is not opened again by a reload');
  await continueOpens(page, READ_LAST, 'after Home before the book was kept');
  await page.close();
}

/** A language picked under "I am learning" after the book was closed is newer than the book: its own last book is opened (R22 hana-3). */
export async function afterPickingTheOtherLanguage(ctx) {
  const page = await readerOfTwoBooks(ctx);
  // Read in, so that the page is about Spanish and Arabic is a change.
  await readSome(page);
  await page.moreBooks();
  await startPage(page);
  await page.waitFor(() => document.querySelector('#upload-area [aria-label^="Language you are learning: Spanish"]') !== null, { message: 'the page about Spanish' });
  await page.choose('Language you are learning', 'ar', { within: '#upload-area' });
  await page.settled();
  await page.clickButton('Continue reading', { within: '.start-current' });
  await page.waitForBook();
  assert.equal(await bookOpen(page), READ_BEFORE, 'the last book in the language picked');
  await page.close();
}

/**
 * How long the app may take to count a chapter as read. Scrolled to its end before the page had settled after the jump
 * there, it counts once there was time to read the last screen: 8 seconds for the last story (reading-tracker.ts).
 */
const COUNTED_AS_READ = { timeout: 20_000 };

/** In the page: whether the end of the book is shown, or that of a collection's last story while others are unread. Each has a main button of its own. */
const storiesEndHere = () => window.__e2e.root().querySelector('.hl-chapter-end .hl-end-band .hl-end-primary') !== null;

/** Reads to the end of the open book, chapter by chapter, with the buttons at the chapters' ends. */
async function readToTheEnd(page) {
  const LONGEST_TEST_BOOK = 12;
  for (let chapter = 0; chapter < LONGEST_TEST_BOOK; chapter += 1) {
    await page.evaluate(() => {
      const scroller = window.__e2e.scroller();
      scroller.scrollTop = scroller.scrollHeight;
    });
    await page.settled({ atLeast: 300 });
    // A chapter's end is drawn once its words are counted. Before that, the button to the next page is there already, and
    // pressing it went past the end of the book. A page outside the story has no such end, and is gone on from.
    await page.waitFor(() => window.__e2e.root().querySelector('.hl-chapter-end'), { message: 'the end of the chapter' }).catch(() => null);
    if (await page.evaluate(storiesEndHere)) break;
    await page.evaluate(() => window.__e2e.root().querySelector('.hl-banner-row-end:not([hidden]) .hl-end-banner:not([hidden])')?.click());
    await page.settled({ atLeast: 300 });
    await page.waitFor(() => !window.__e2e.busy(), { message: 'the next chapter' });
    // Its start is on screen for a second, as for a reader: a chapter counts as read from what was on screen once the
    // page had settled after the jump (reading-tracker.ts), and a scroll to its end before that is a jump too.
    await page.settled({ atLeast: 1000 });
  }
  await page.waitFor(storiesEndHere, { message: 'the end of the book' });
  await page.waitForPlaceKept();
}

/** After a finished book the start page offers the next one: not the finished book again, nor an unfinished one in another language. */
export async function afterTheBookIsFinished(ctx) {
  const page = await readerOfTwoBooks(ctx);
  await readToTheEnd(page);
  const isFinished = () => Object.values(JSON.parse(localStorage.getItem('hilight-book-reading') ?? '{}')).some((book) => book.finished);
  await page.waitFor(isFinished, { message: 'the book kept as finished', ...COUNTED_AS_READ });
  await page.moreBooks();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden) .start-band')?.textContent.trim() === 'Open a book', { message: 'Open a book as the main button' });
  const recent = await page.evaluate(() => [...document.querySelectorAll('.start-recent-list .start-book-title')].map((title) => title.textContent.trim()));
  assert.deepEqual(recent, [READ_LAST, READ_BEFORE], 'both books still in Recent books');
  assert.equal(await page.evaluate(() => document.querySelectorAll('.start-recent-list .upload-browse').length), 0, 'Open a book is offered once');
  await page.close();
}

/** The last story of the free book, opened from Contents by a new reader. */
async function openTheLastStory(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('.start-language .ink-pill'), { message: 'the language question' });
  await page.choose('Language you are learning', 'nl', { within: '.start-language' });
  await page.clickButton('Start with a free book', { within: '#upload-area' });
  await page.waitForBook();
  await page.openPlace('Contents');
  const last = await page.waitFor(() => [...document.querySelectorAll('#toc-panel .toc-name')].at(-2)?.textContent.trim(), { message: 'the last story in Contents' });
  await page.evaluate((title) => [...document.querySelectorAll('#toc-panel .toc-name')].find((name) => name.textContent.trim() === title).scrollIntoView({ block: 'center' }), last);
  await page.settled();
  await page.goToChapter(last);
  // Where the stories end, before the page about the book, is found a moment after the book is opened.
  await page.waitFor(storiesEndHere, { message: 'the end of the last story', timeout: 10_000 });
  return page;
}

/** A look at the last story of the free book does not finish the book (simulated reader, 25 Dec 2026). */
export async function afterALookAtTheLastStory(ctx) {
  const page = await openTheLastStory(ctx);
  // Past the time a page takes to settle after a jump, in which nothing counts as read.
  await page.settled({ atLeast: 1000 });
  await readToTheEnd(page);
  await page.waitFor(() => Object.values(JSON.parse(localStorage.getItem('hilight-book-reading') ?? '{}')).some((book) => book.read.length === 1), { message: 'the last story kept as read', ...COUNTED_AS_READ });
  await page.moreBooks();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden) .start-band')?.textContent.trim().startsWith('Continue reading'), { message: 'Continue reading as the main button' });
  await page.close();
}

/**
 * The first story of the free book fits on a laptop's screen: it counts as read once there was time to read it, with
 * its end and the buttons under it not scrolled to (nine of eleven readers saw "0 of 29 stories read", 26 Dec 2026).
 */
export async function aStoryThatFitsOnTheScreenCountsAsRead(ctx) {
  const page = await ctx.newPage({ width: 1280, height: 800 });
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('.start-language .ink-pill'), { message: 'the language question' });
  await page.choose('Language you are learning', 'es', { within: '.start-language' });
  await page.clickButton('Start with a free book', { within: '#upload-area' });
  await page.waitForBook();
  const storiesRead = () => Object.values(JSON.parse(localStorage.getItem('hilight-book-reading') ?? '{}')).flatMap((book) => book.read).length;
  await page.settled({ atLeast: 2000 });
  assert.equal(await page.evaluate(storiesRead), 0, 'a look at the story does not count');
  await page.waitFor(`(${storiesRead})() === 1`, { message: 'the story read without scrolling', timeout: 20_000 });
  assert.equal(await page.evaluate(() => window.__e2e.scroller().scrollTop), 0, 'nothing was scrolled');
  await page.moreBooks();
  await page.waitFor(() => /1 of \d+ stories read/.test(document.querySelector('#upload-area')?.textContent ?? ''), { message: '1 story read on the start page' });
  await page.close();
}

/** The free book's stories end before its "About" page: one black button there, and the way on under it on the same tone (six readers, 26 Dec 2026). */
export async function theEndOfTheFreeBookHasOneMainButton(ctx) {
  const page = await openTheLastStory(ctx);
  // As kept for a reader who has finished the stories: only then is the last story's end the book's.
  await page.evaluate(() => {
    const kept = JSON.parse(localStorage.getItem('hilight-book-reading'));
    for (const book of Object.values(kept)) book.finished = true;
    localStorage.setItem('hilight-book-reading', JSON.stringify(kept));
  });
  await page.reload();
  await page.waitFor(() => window.__e2e.root()?.querySelector('.hl-book-end .hl-end-next-book') && window.__e2e.root().querySelector('.hl-banner-row-end:not([hidden]) .hl-end-banner:not([hidden])'), { message: 'the end of the book, with a page after it' });
  await page.evaluate(() => {
    const scroller = window.__e2e.scroller();
    scroller.scrollTop = scroller.scrollHeight;
  });
  await page.settled({ atLeast: 500 });
  const end = await page.evaluate(() => {
    const root = window.__e2e.root();
    const fill = (selector) => getComputedStyle(root.querySelector(selector)).backgroundColor;
    const area = root.querySelector('.hl-book-end-area').getBoundingClientRect();
    const row = root.querySelector('.hl-banner-row-end').getBoundingClientRect();
    return { next: fill('.hl-end-next-book'), goOn: fill('.hl-end-banner'), area: fill('.hl-book-end-area'), row: fill('.hl-banner-row-end'), gap: row.top - area.bottom, sides: [row.left - area.left, area.right - row.right] };
  });
  assert.notEqual(end.goOn, end.next, 'only Choose your next book is black');
  assert.equal(end.row, end.area, 'the row under the end has its tone');
  assert.ok(Math.abs(end.gap) <= 1, `no strip of the page between them (${end.gap} px)`);
  assert.ok(end.sides.every((d) => Math.abs(d) <= 1), `as wide as the end (${end.sides})`);
  await page.close();
}
