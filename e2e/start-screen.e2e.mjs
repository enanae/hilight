/** The start screen (plan D1, D6): recent books, each reopened where it was left, and a starter book that opens at once. */
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

/** The Spanish starter book until December 2026 (Gutenberg's Ratón Pérez), kept for its floated pictures. */
const RATON_PEREZ = fileURLToPath(new URL('../tests/fixtures/raton-perez.epub', import.meta.url));

export const knownDefects = {};

async function closeBook(page) {
  await page.moreBooks();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden) .start-book'), { message: 'the start screen with its recent books' });
}

const recentTitles = (page) => page.evaluate(() => [...document.querySelectorAll('.start-recent-list .start-book-title')].map((t) => t.textContent));

export async function closedBooksStayOnTheListMostRecentFirst(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await page.openBook(ctx.books.arabic);
  await closeBook(page);
  assert.deepEqual(await recentTitles(page), ['الخريطة القديمة', 'El reloj de la montaña']);

  // A reload keeps the list and, with no book open when the page was left, stays on the start screen.
  await page.reload();
  await page.waitFor(() => document.querySelectorAll('.start-recent-list .start-book').length === 2, { message: 'two recent books after a reload' });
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
  await page.clickButton('Continue reading', { within: '.start-current' });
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
  await page.waitFor(() => document.querySelectorAll('.start-book:not(.start-removed-book)').length === 1, { message: 'one recent book left' });
  // The × takes it off at once (R17); its row stays where it was, saying "Removed" with Undo (round A, MA4), no toast.
  const removed = await page.evaluate(() => document.querySelector('.start-removed-book')?.textContent);
  assert.match(removed ?? '', /El reloj de la montaña.*Removed.*Undo/);
  assert.equal(await page.evaluate(() => document.querySelector('.undo-toast')), null, 'no toast');
  await page.clickButton('Undo', { within: '.start-removed-book', partial: true });
  await page.waitFor(() => document.querySelectorAll('.start-book').length === 2 && !document.querySelector('.start-removed-book'), { message: 'the book back after Undo' });
  await page.clickButton('Remove El reloj de la montaña from recent books', { within: '.start-books' });
  await page.waitFor(() => document.querySelectorAll('.start-book:not(.start-removed-book)').length === 1, { message: 'one recent book left again' });
  await page.reload();
  await page.waitFor(() => document.querySelectorAll('.start-book').length === 1, { message: 'still one after a reload' });
  assert.deepEqual(await recentTitles(page), ['الخريطة القديمة']);
}

export async function starterBookOpensAtOnce(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('.start-language .ink-pill'), { message: 'the language question' });
  await page.choose('Language you are learning', 'es', { within: '.start-language' });
  await page.clickButton('Start with a free book', { within: '#upload-area' });
  await page.waitFor(() => document.querySelector('.reader-area.open') && document.querySelector('#upload-area.hidden') && !window.__e2e.busy(), {
    timeout: 30_000,
    message: 'the starter book open',
  });
  // It opens past its title page, at the easiest story.
  await page.waitFor(() => window.__e2e.firstVisible()?.textContent === 'Me', { timeout: 10_000, message: 'the book open on "¡Me gusta leer!"' });
  // It is on the shelf like any book.
  await closeBook(page);
  const [title] = await recentTitles(page);
  assert.match(title, /^Cuentos de Global Storybooks/);
}

/** A language picked while the reading app is still on its way: the page and the free book are in that language at once. */
export async function theFreeBookIsInTheLanguagePickedOnASlowConnection(ctx) {
  const page = await ctx.newPage();
  const letGo = page.holdRequests('/book-language-');
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('.start-language .ink-pill'), { message: 'the language question' });
  assert.notEqual(await page.evaluate(() => document.querySelector('.start-book-name')?.lang), 'da', 'not Danish before the pick');
  await page.choose('Language you are learning', 'da', { within: '.start-language' });
  assert.equal(await page.evaluate(() => document.querySelector('.start-book-name')?.lang), 'da', 'the free book offered');
  await page.clickButton('Start with a free book', { within: '#upload-area' });
  await letGo();
  await page.waitFor(() => document.querySelector('.reader-area.open') && !window.__e2e.busy(), { timeout: 30_000, message: 'the starter book open' });
  await page.waitFor(() => window.__e2e.content().textContent.includes('Jeg kan lide at læse'), { message: 'the Danish book open' });
}

/** The first Tab on the start page goes to its one main button, which is last on the page (red team 21 Dec, L8). */
export async function laptopTheFirstTabGoesToTheMainButton(ctx) {
  const page = await ctx.newPage({ width: 1280, height: 800 });
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('.start-language .ink-pill'), { message: 'the language question' });
  await page.choose('Language you are learning', 'es', { within: '.start-language' });
  await page.evaluate(() => document.activeElement?.blur());
  await page.key('Tab');
  assert.equal(await page.evaluate(() => document.activeElement?.textContent.trim()), 'Start with a free book');
  await page.key('Enter');
  await page.waitFor(() => document.querySelector('.reader-area.open') && document.querySelector('#upload-area.hidden'), { timeout: 30_000, message: 'the starter book open' });
}

export async function starterBookOpensInTheCatalogueLanguage(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('.start-language .ink-pill'), { message: 'the language question' });
  await page.choose('Language you are learning', 'fr', { within: '.start-language' });
  await page.clickButton('Start with a free book', { within: '#upload-area' });
  await page.waitFor(() => document.querySelector('#upload-area.hidden') && !window.__e2e.busy(), { timeout: 30_000, message: 'the starter book open' });
  // Past the title page, on the first sentence of the easiest story.
  await page.waitFor(() => window.__e2e.firstVisible()?.textContent === 'aime', { timeout: 10_000, message: 'the book open on "J’aime lire"' });
  await closeBook(page);
  await page.waitFor(() => document.querySelector('.start-recent-list .start-book-title')?.lang === 'fr', { message: 'the book listed as French' });
}

export async function arabicStarterBookOpensRightToLeft(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('.start-language .ink-pill'), { message: 'the language question' });
  await page.choose('Language you are learning', 'ar', { within: '.start-language' });
  await page.waitFor(() => document.querySelector('#upload-area')?.textContent.includes('قصص من أفريقيا'), { message: 'the Arabic starter book offered' });
  await page.clickButton('Start with a free book', { within: '#upload-area' });
  await page.waitFor(() => document.querySelector('#upload-area.hidden') && !window.__e2e.busy(), { timeout: 30_000, message: 'the Arabic starter book open' });
  // Past its title page, at the easiest story, read from right to left.
  await page.waitFor(() => window.__e2e.firstVisible()?.textContent.normalize('NFC') === 'أُحِبُّ'.normalize('NFC'), { timeout: 10_000, message: 'the book open on "أُحِبُّ أَنْ أَقْرَأَ!"' });
  const [first, second] = await page.evaluate(() => window.__e2e.words().slice(0, 2).map((word) => word.getBoundingClientRect().left));
  assert.ok(second < first, 'the second word to the left of the first');
}

export async function koreanStarterBookOpensWithItsWordsMarked(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('.start-language .ink-pill'), { message: 'the language question' });
  await page.choose('Language you are learning', 'ko', { within: '.start-language' });
  await page.clickButton('Start with a free book', { within: '#upload-area' });
  // Korean asks once, before the first page, whether to download its word list; the words are marked either way (story O3).
  await page.waitFor(() => document.querySelector('.word-list-question h2')?.textContent === 'This book is in Korean.', { timeout: 30_000, message: 'the question about the Korean word list' });
  await page.clickButton('Start without it', { within: '.word-list-question' });
  await page.waitFor(() => document.querySelector('#upload-area.hidden') && !window.__e2e.busy(), { timeout: 30_000, message: 'the Korean starter book open' });
  // It opens past its title page, at the easiest story (story O2).
  await page.waitFor(() => !window.__e2e.busy() && document.querySelector('#footline .footline-chapter')?.textContent === '나는 책 읽기를 좋아해요!', { timeout: 30_000, message: 'the first story' });
  await page.waitFor(() => window.__e2e.words().length > 20, { timeout: 30_000, message: 'the first story with its words marked' });
  await closeBook(page);
  await page.waitFor(() => document.querySelector('.start-recent-list .start-book-title')?.lang === 'ko', { message: 'the book listed as Korean' });
}

/**
 * With the starter book already opened and no free library to point to (Korean has few books on Gutenberg), there is
 * nothing to start: no "Start another book" card, which would be a heading alone that looks like a button.
 */
export async function noEmptyStartAnotherBookCard(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('.start-language .ink-pill'), { message: 'the language question' });
  await page.choose('Language you are learning', 'ko', { within: '.start-language' });
  await page.clickButton('Start with a free book', { within: '#upload-area' });
  await page.waitFor(() => document.querySelector('.word-list-question h2'), { timeout: 30_000, message: 'the question about the Korean word list' });
  await page.clickButton('Start without it', { within: '.word-list-question' });
  await page.waitFor(() => document.querySelector('#upload-area.hidden') && !window.__e2e.busy(), { timeout: 30_000, message: 'the Korean starter book open' });
  await closeBook(page);
  assert.equal(await page.evaluate(() => document.querySelector('.start-another')), null, 'no card with nothing in it');
}

/** Continue from the start page, again and again, comes back to the same first word: the place does not creep up a line each time. */
export async function continueKeepsTheSameFirstWord(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  // Gutenberg's Ratón Pérez: its pictures float beside the text, as in the walk-through where the place crept up.
  await page.openBook(RATON_PEREZ);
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
  await page.settled();
  const before = await firstWord(page);
  for (const time of ['first', 'second', 'third']) {
    await closeBook(page);
    await page.clickButton('Continue reading', { within: '.start-current' });
    await page.waitForBook();
    await tallWordBoxes();
    await page.settled();
    const after = await firstWord(page);
    assert.equal(after.index, before.index, `after Continue a ${time} time, the first word on screen is "${before.text}" (#${before.index}), not "${after.text}" (#${after.index})`);
  }
}

/**
 * The list of books opened right after Continue pushes the page down while the text still settles: the text stays where
 * it is on the page, and the place saved is the one the reader left (23 Dec: seven lines further on, now and then).
 */
export async function listOfBooksOpenedRightAfterContinueKeepsThePlace(ctx) {
  const page = await ctx.newPage();
  // As in Safari, which has no scroll anchoring: there the place is held for its whole three seconds.
  await page.session.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `document.addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = '.epub-scroller { overflow-anchor: none !important }'; document.head.append(s); });`,
  });
  await page.goto(ctx.appUrl);
  await page.openBook(RATON_PEREZ);
  await page.evaluate(() => {
    const scroller = window.__e2e.scroller();
    scroller.scrollTop = scroller.scrollHeight * 0.35;
  });
  await page.waitForPlaceKept();
  await closeBook(page);
  await page.clickButton('Continue reading', { within: '.start-current' });
  await page.waitForBook();
  const pageTop = () => page.evaluate(() => window.__e2e.scroller().getBoundingClientRect().top);
  const offset = () => page.evaluate(() => window.__e2e.scroller().scrollTop);
  const [topBefore, offsetBefore] = [await pageTop(), await offset()];
  const title = await page.evaluate(() => window.__e2e.rect(document.querySelector('#btn-shelf')));
  await page.click(title.x, title.y);
  await page.waitFor((top) => window.__e2e.scroller().getBoundingClientRect().top > top + 100, { message: 'the page pushed down by the list of books' }, topBefore);
  // A late change of the text's height, as when its last paragraphs are laid out.
  await page.evaluate(async () => {
    const late = document.createElement('p');
    late.textContent = 'Un párrafo que llega tarde.';
    window.__e2e.root().querySelector('.book-content').append(late);
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
  });
  assert.ok(Math.abs((await offset()) - offsetBefore) < 2, `the text stays where it was on the page: scrolled to ${await offset()}, was ${offsetBefore}`);
}

export async function openingABookInAnotherLanguageKeepsTheLanguageBeingLearned(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.choose('Language you are learning', 'it', { within: '.start-language' });
  // The three steps show words of the language being learned, not Spanish ones (R16 T1). Read once the pick has been
  // drawn: read at once after the click, a cold first run could still see the English words drawn before it.
  await page.waitFor(() => document.querySelector('.start-step-word')?.lang === 'it', { message: 'the steps drawn again in Italian' });
  assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.start-step-word')].map((p) => [p.lang, p.textContent])), [
    ['it', 'volpe'],
    ['it', 'cane'],
  ]);
  // A Spanish book is read as Spanish, but the reader is still learning Italian (R16 T6, R17 F4).
  await page.openBook(ctx.books.spanish);
  assert.equal(await page.evaluate(() => document.documentElement.querySelector('#upload-area.hidden') !== null), true, 'the book is open');
  await closeBook(page);
  await page.waitFor(() => document.querySelector('.start-language')?.textContent?.includes('Italian'), { message: 'the start screen says Italian again' });
}

/**
 * After the browser's data was wiped, HiLight opens on the welcome page, and the reader who lost their words looks for
 * the way back first (R22 priya): Restore from backup is in sight without scrolling on a small phone, a phone and an
 * iPad, above the bottom band. The free book's title is still in sight for a new reader where the screen has room.
 */
export async function restoreFromBackupIsInSightOnAFirstVisit(ctx) {
  for (const [width, height, bookInSight] of [
    [320, 568, false],
    [375, 812, true],
    [820, 1180, true],
  ]) {
    const page = await ctx.newPage({ width, height, firstVisit: true });
    await page.goto(ctx.appUrl);
    await page.waitFor(() => document.querySelector('.app-header .start-back-button'), { message: `the welcome page at ${width}x${height}` });
    await page.waitFor(() => document.querySelector('.start-book-name'), { message: 'the free book offered' });
    const at = await page.evaluate(() => {
      const box = (el) => el && el.getBoundingClientRect().toJSON();
      const button = [...document.querySelectorAll('.app-header button')].find((b) => b.textContent.trim() === 'Restore from backup');
      return {
        scrollTop: document.querySelector('#upload-area').scrollTop,
        button: box(button),
        header: box(document.querySelector('.app-header')),
        band: box(document.querySelector('.start-band')),
        book: box(document.querySelector('.start-book-name')),
        view: { width: innerWidth, height: innerHeight },
      };
    });
    const where = `at ${width}x${height}`;
    assert.equal(at.scrollTop, 0, `the page opens at its top ${where}`);
    assert.ok(at.button, `Restore from backup is in the header ${where}`);
    assert.ok(at.button.left >= 0 && at.button.right <= at.view.width, `Restore from backup fits across the screen ${where}: ${JSON.stringify(at.button)}`);
    assert.ok(at.button.top >= at.header.top && at.button.bottom <= at.header.bottom, `Restore from backup fits in the header ${where}: ${JSON.stringify(at)}`);
    if (bookInSight) assert.ok(at.book.bottom <= (at.band?.top ?? at.view.height), `the free book's title is in sight above the band ${where}: ${JSON.stringify(at)}`);
  }
}

/**
 * Must 4.3 (15 Dec, thread "Guarantee readers never lose their words"): a new reader opened the starter book, marked a
 * word on its first page and reloaded, and the book came back at the end of "¡Me gusta leer!", its chapter end card on
 * screen, instead of at the top where it was left.
 */
export async function starterBookReloadedAfterAMarkStaysAtItsFirstPage(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('.start-language .ink-pill'), { message: 'the language question' });
  await page.choose('Language you are learning', 'es', { within: '.start-language' });
  await page.clickButton('Start with a free book', { within: '#upload-area' });
  await page.waitFor(() => document.querySelector('.reader-area.open') && !window.__e2e.busy(), { timeout: 30_000, message: 'the starter book open' });
  await page.waitFor(() => window.__e2e.firstVisible()?.textContent === 'Me', { timeout: 10_000, message: 'the book open on "¡Me gusta leer!"' });
  await page.markWord('gusta');
  await page.settled({ atLeast: 500 });
  await page.reload();
  await page.waitForBook({ timeout: 30_000 });
  await page.settled({ atLeast: 1500 });
  const after = await page.evaluate(() => ({ first: window.__e2e.firstVisible()?.textContent ?? null, top: Math.round(window.__e2e.scroller().scrollTop) }));
  assert.deepEqual(after, { first: 'Me', top: 0 }, 'the book reopens at the top of the page that was read');
  await page.close();
}

/** One place at a time (Ane, 15 Dec): on a laptop, Practice opened from the start page took Vocabulary's place rather
 * than lying over it, and Vocabulary takes Practice's. */
export async function aPlaceOpenedFromTheStartPageTakesTheOpenOnesPlace(ctx) {
  const page = await ctx.newPage({ width: 1280, height: 800 });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await closeBook(page);
  const row = (name) =>
    page.evaluate((name) => [...document.querySelectorAll('.start-row')].find((b) => b.querySelector('.start-row-label')?.textContent.trim() === name)?.click(), name);
  const open = () =>
    page.evaluate(() => ({
      vocabulary: document.querySelector('#vocab-panel')?.classList.contains('open') ?? false,
      practice: document.querySelector('dialog.practice-content')?.open ?? false,
    }));
  await row('Vocabulary');
  await page.waitFor(() => document.querySelector('#vocab-panel.open'), { message: 'Vocabulary open' });
  await row('Practice');
  await page.waitFor(() => document.querySelector('dialog.practice-content')?.open, { message: 'Practice open' });
  assert.deepEqual(await open(), { vocabulary: false, practice: true }, 'Practice in Vocabulary’s place');
  await row('Vocabulary');
  await page.waitFor(() => document.querySelector('#vocab-panel.open'), { message: 'Vocabulary open again' });
  await page.waitFor(() => !document.querySelector('dialog.practice-content')?.open, { message: 'Practice closed' });
  assert.deepEqual(await open(), { vocabulary: true, practice: false }, 'Vocabulary in Practice’s place');
}

/**
 * Walks of 21 Dec 2026: a reader coming back found no invitation to practise, and Practice's All was greyed out beside
 * "There are only 11 words and phrases to practise". Settled by interviews: the start page offers one round under
 * Practice (never the size of the whole pile), and it starts at once.
 */
export async function phoneTheStartPageOffersOneRoundOfPractice(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await page.markWord('ventana');
  await page.markWord('casa');
  await page.key('Escape');
  await page.moreBooks();
  const round = await page.waitFor(() => document.querySelector('#upload-area:not(.hidden) .start-round')?.textContent.trim() ?? null, { message: 'the round under Practice' });
  assert.equal(round, 'Review the 2 new words from your reading');
  if (process.env.SHOTS) await page.screenshot(`${process.env.SHOTS}/start-page-round.png`);
  await page.clickButton(round, { within: '#upload-area' });
  const word = await page.waitFor(() => document.querySelector('.practice-card .practice-word')?.textContent ?? null, { message: 'a card of the round, at once' });
  assert.ok(['ventana', 'casa'].includes(word), `the round asks one of the words marked, not ${word}`);
}
