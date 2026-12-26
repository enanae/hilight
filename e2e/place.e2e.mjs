/**
 * The reading place (story S3 of the user-testing epic): the first word on
 * screen stays on screen when the text size or line spacing changes, and a
 * reopened book shows the same first word as when it was left. Each test
 * runs with the browser's scroll anchoring as Chrome and Firefox have it,
 * and turned off as in Safari, which has none.
 */
import assert from 'node:assert/strict';

export const knownDefects = {};


/** A phone-size tab with the app loaded; without anchoring, the page behaves as Safari's does. */
async function newPage(ctx, anchoring) {
  const page = await ctx.newPage();
  if (!anchoring) {
    await page.session.send('Page.addScriptToEvaluateOnNewDocument', {
      source: `document.addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = '.epub-scroller { overflow-anchor: none !important }'; document.head.append(s); });`,
    });
  }
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  return page;
}

async function chooseChapter(page, label) {
  await page.openPlace('Contents');
  await page.waitFor(() => document.querySelector('#toc-panel.open'), { message: 'the contents panel open' });
  await page.clickButton(label, { within: '#toc-panel' });
  await page.waitFor(() => !document.querySelector('#toc-panel.open') && !window.__e2e.busy(), { timeout: 30_000, message: 'the contents panel closed' });
}

/** The long chapter of the large book, scrolled to `fraction` of the way through, its words all marked. */
async function deepInTheLargeBook(ctx, anchoring, fraction = 0.4) {
  const page = await newPage(ctx, anchoring);
  await page.openBook(ctx.books.large);
  await chooseChapter(page, 'La parte larga');
  await page.waitFor(() => window.__e2e.words().length > 25_000, { timeout: 30_000, message: 'the long chapter marked' });
  await page.evaluate((f) => {
    const s = window.__e2e.scroller();
    s.scrollTop = f * (s.scrollHeight - s.clientHeight);
  }, fraction);
  await page.settled({ atLeast: 400 });
  return page;
}

/**
 * The first word on screen: its place among the section's words, its text, and how far its top is from the top of the
 * page, in lines. As the app counts it: the first word at least half visible. A word's box reaches below its letters
 * (the room for its mark), so the line above a place put at the top shows a sliver of empty box, not of text.
 */
function firstWord(page) {
  return page.evaluate(() => {
    const words = window.__e2e.words();
    const box = window.__e2e.scroller().getBoundingClientRect();
    const word = words.find((s) => {
      const r = s.getBoundingClientRect();
      return r.height > 0 && r.top + r.height / 2 > box.top && r.top < box.bottom;
    });
    const line = parseFloat(getComputedStyle(word).lineHeight) || word.getBoundingClientRect().height;
    return { index: words.indexOf(word), text: word.textContent, linesDown: (word.getBoundingClientRect().top - box.top) / line };
  });
}

/** Where the word that was at `index` is now, in lines from the top of the page (negative: above it). */
function linesDownOf(page, index) {
  return page.evaluate((i) => {
    const word = window.__e2e.words()[i];
    const box = window.__e2e.scroller().getBoundingClientRect();
    const line = parseFloat(getComputedStyle(word).lineHeight) || word.getBoundingClientRect().height;
    return (word.getBoundingClientRect().top - box.top) / line;
  }, index);
}

/** Choose a line spacing (Tight, Normal, Loose) in the open text sheet. */
function chooseSpacing(page, value) {
  return page.evaluate((v) => [...document.querySelectorAll(`.spacing-choice input[aria-label="${v}"]`)].at(-1).click(), value);
}

async function textSizeKeepsTheFirstWord(ctx, anchoring) {
  const page = await deepInTheLargeBook(ctx, anchoring);
  await page.openPlace('Text');
  await page.waitFor(() => window.__e2e.button('Larger text'), { message: 'the text sheet' });
  const changes = [
    ['Larger text', () => page.clickButton('Larger text')],
    ['Larger text', () => page.clickButton('Larger text')],
    ['Smaller text', () => page.clickButton('Smaller text')],
    ['Loose spacing', () => chooseSpacing(page, 'Loose')],
    ['Tight spacing', () => chooseSpacing(page, 'Tight')],
  ];
  for (const [what, change] of changes) {
    // The first word on screen before each change, as the reader sees it: the word held is the first of its line, and a
    // later word of that line can be rewrapped onto the next one, so a word taken once at the start can end a line down.
    const before = await firstWord(page);
    await change();
    await page.settled({ atLeast: 500 });
    const at = await linesDownOf(page, before.index);
    assert.ok(at > -1 && at < 1, `after ${what}, "${before.text}" is within a line of the top of the page (${at.toFixed(2)} lines down)`);
  }
}

export async function textSizeKeepsTheFirstWordOnScreen(ctx) {
  await textSizeKeepsTheFirstWord(ctx, true);
}
export async function textSizeKeepsTheFirstWordOnScreenWithoutScrollAnchoring(ctx) {
  await textSizeKeepsTheFirstWord(ctx, false);
}

async function reopenShowsTheSameFirstWord(ctx, anchoring) {
  const page = await deepInTheLargeBook(ctx, anchoring);
  // Partly above the top of the page, as a place usually is.
  await page.evaluate(() => window.__e2e.scroller().scrollBy(0, 9));
  await page.settled({ atLeast: 1500 });
  const before = await firstWord(page);
  for (const time of ['first', 'second']) {
    await page.reload();
    await page.waitForBook({ timeout: 30_000 });
    await page.settled({ atLeast: 800 });
    const after = await firstWord(page);
    assert.equal(after.index, before.index, `reopened a ${time} time, the first word on screen is "${before.text}" (#${before.index}), not "${after.text}" (#${after.index})`);
  }
  // With another text size the same word comes back too: the place is the word, not the share of the chapter scrolled.
  await page.openPlace('Text');
  await page.waitFor(() => window.__e2e.button('Larger text'), { message: 'the text sheet' });
  await page.clickButton('Larger text');
  await page.clickButton('Larger text');
  await page.settled({ atLeast: 1500 });
  const larger = await firstWord(page);
  await page.reload();
  await page.waitForBook({ timeout: 30_000 });
  await page.settled({ atLeast: 800 });
  assert.equal((await firstWord(page)).index, larger.index, 'reopened after a change of text size, the same first word');
}

export async function reopenedBookShowsTheSameFirstWord(ctx) {
  await reopenShowsTheSameFirstWord(ctx, true);
}
export async function reopenedBookShowsTheSameFirstWordWithoutScrollAnchoring(ctx) {
  await reopenShowsTheSameFirstWord(ctx, false);
}

/** In a section that holds two chapters, the bottom bar names the one on screen, also after the text size changes. */
/**
 * Holds back the app's work in slices (browserYield in src/browser-turns.ts) from the moment the book is at its place
 * with words highlighted on screen, until `window.__letWorkGoOn()`. So the reader's scroll or tap surely comes while
 * words above are still to be highlighted, on a fast machine and on a slow one.
 */
const HOLD_WORK = `(() => {
  const goOn = scheduler.yield.bind(scheduler);
  const waiting = [];
  let holding = false;
  let released = false;
  const atItsPlace = () => {
    const e2e = window.__e2e;
    return e2e?.scroller()?.scrollTop > 0 && e2e.words().some((word) => e2e.inView(word));
  };
  scheduler.yield = () => {
    holding ||= !released && atItsPlace();
    return holding ? new Promise((resolve) => waiting.push(resolve)) : goOn();
  };
  window.__workIsHeld = () => holding;
  window.__letWorkGoOn = () => {
    released = true;
    holding = false;
    for (const resolve of waiting.splice(0)) resolve();
  };
})()`;

/**
 * The words above the screen are marked last, and a line of theirs can then wrap otherwise. The text the reader has
 * scrolled to stays where it is meanwhile, also in Safari, which has no scroll anchoring (25 Dec 2026).
 */
async function theTextStaysStillAfter(ctx, act) {
  const page = await deepInTheLargeBook(ctx, false);
  await page.openPlace('Text');
  await page.waitFor(() => window.__e2e.button('Larger text'), { message: 'the text sheet' });
  await page.clickButton('Larger text');
  await page.clickButton('Larger text');
  await page.settled({ atLeast: 1500 });
  await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: HOLD_WORK });
  await page.reload();
  await page.waitFor(() => window.__workIsHeld(), { timeout: 30_000, message: 'the words on screen marked, and the rest held back' });
  await act(page);
  await page.settled({ atLeast: 600 });
  const moved = await page.evaluate(async () => {
    const top = window.__e2e.scroller().getBoundingClientRect().top;
    const words = () => window.__e2e.words();
    const watched = words().find((word) => word.getBoundingClientRect().top > top);
    // Where the word is drawn in the next frame: measured between frames, it can have moved and not been put back yet.
    const drawnAt = () =>
      new Promise((resolve) => {
        requestAnimationFrame(() => {
          const observer = new IntersectionObserver(([entry]) => {
            observer.disconnect();
            resolve(entry.boundingClientRect.top);
          });
          observer.observe(watched);
        });
      });
    const from = await drawnAt();
    const count = words().length;
    let most = 0;
    window.__letWorkGoOn();
    // Until the reader says that every word is marked, and one look after that.
    for (let marking = true; marking; ) {
      marking = window.__e2e.busy();
      most = Math.max(most, Math.abs((await drawnAt()) - from));
    }
    return { most, wereLeft: words().length - count };
  });
  assert.ok(moved.wereLeft > 5000, `words were still being marked once the page was scrolled (${moved.wereLeft})`);
  assert.ok(moved.most < 2, `the text on screen stayed still while they were marked (${moved.most} px)`);
}

export async function theTextStaysStillWhileTheWordsAboveAScrolledPageAreMarkedWithoutScrollAnchoring(ctx) {
  await theTextStaysStillAfter(ctx, async (page) => {
    const { x, y } = await page.evaluate(() => window.__e2e.rect(window.__e2e.scroller()));
    await page.session.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY: 200 });
  });
}

export async function theTextStaysStillWhileTheWordsAboveATappedWordAreMarkedWithoutScrollAnchoring(ctx) {
  await theTextStaysStillAfter(ctx, async (page) => {
    const { x, y } = await page.evaluate(() => window.__e2e.rect(window.__e2e.words().filter((word) => window.__e2e.inView(word) && word.textContent.length > 3)[5]));
    await page.click(x, y);
  });
}

async function chapterNameFollowsTheText(ctx, anchoring) {
  const page = await newPage(ctx, anchoring);
  await page.openBook(ctx.books.spanish);
  await chooseChapter(page, 'La montaña');
  const label = () => page.evaluate(() => document.querySelector('#footline .footline-chapter')?.textContent ?? null);
  const firstIsInChapterThree = () =>
    page.evaluate(() => {
      const cap3 = window.__e2e.root().querySelector('#cap3');
      const word = window.__e2e.firstVisible();
      return Boolean(cap3.compareDocumentPosition(word) & (Node.DOCUMENT_POSITION_FOLLOWING | Node.DOCUMENT_POSITION_CONTAINED_BY));
    });
  await page.waitFor(() => document.querySelector('#footline .footline-chapter')?.textContent === 'La montaña', { message: 'the footline names La montaña' });
  await page.openPlace('Text');
  await page.waitFor(() => window.__e2e.button('Larger text'), { message: 'the text sheet' });
  for (let i = 0; i < 3; i++) {
    await page.clickButton('Larger text');
    await page.settled({ atLeast: 500 });
    assert.ok(await firstIsInChapterThree(), 'the text on screen is still chapter three');
    assert.equal(await label(), 'La montaña', 'the bottom bar still names chapter three');
  }
}

export async function chapterNameFollowsTheTextOnScreen(ctx) {
  await chapterNameFollowsTheText(ctx, true);
}
export async function chapterNameFollowsTheTextOnScreenWithoutScrollAnchoring(ctx) {
  await chapterNameFollowsTheText(ctx, false);
}

/**
 * Motion round 3 done wide: a reopened book shows its place at once with a short ribbon under the start of the line of
 * its first word, hanging into the margin on the text's start side; it stays while the place settles, and goes once
 * the reader scrolls on.
 */
export async function aReopenedBookMarksItsPlaceWithARibbonUntilTheReaderScrolls(ctx) {
  const page = await newPage(ctx, true);
  await page.openBook(ctx.books.spanish);
  await chooseChapter(page, 'La montaña');
  await page.evaluate(() => window.__e2e.scroller().scrollBy(0, 300));
  await page.settled({ atLeast: 800 });
  await page.reload();
  await page.waitForBook({ timeout: 30_000 });
  await page.settled({ atLeast: 800 });
  const mark = await page.evaluate(() => {
    const bar = window.__e2e.root().querySelector('.hl-place-mark > span');
    if (!bar) return null;
    const b = bar.getBoundingClientRect();
    const box = window.__e2e.scroller().getBoundingClientRect();
    const word = window.__e2e.words().find((s) => {
      const r = s.getBoundingClientRect();
      return r.height > 0 && r.top + r.height / 2 > box.top && r.top < box.bottom;
    });
    const w = word.getBoundingClientRect();
    const text = word.closest('p').getBoundingClientRect();
    return { underTheLine: b.top >= w.bottom - 3 && b.top <= w.bottom + 4, hangsIntoTheMargin: b.left < text.left && b.right > text.left, aRibbon: b.height <= 7 && b.width > 20 };
  });
  assert.deepEqual(mark, { underTheLine: true, hangsIntoTheMargin: true, aRibbon: true }, `a ribbon under the start of the first line on screen`);
  const at = await page.evaluate(() => window.__e2e.rect(window.__e2e.scroller()));
  await page.mouse('mouseWheel', at.x, at.y, { deltaX: 0, deltaY: 200 });
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-place-mark') === null, { message: 'the ribbon goes once the reader scrolls on' });
}

/**
 * A page at a chapter's start stays at its start when the text size changes, and opens there next time with the
 * chapter's title and the row above the text (surprise probe, 10 Dec): holding the first word let the rewrap move the
 * page by a pixel, the place was saved as that word, and the reopened book showed it at the top, the title gone.
 */
async function aChapterStartStaysAtItsStart(ctx, anchoring) {
  const page = await ctx.newPage({ width: 1440, height: 900, mobile: false });
  if (!anchoring) {
    await page.session.send('Page.addScriptToEvaluateOnNewDocument', {
      source: `document.addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = '.epub-scroller { overflow-anchor: none !important }'; document.head.append(s); });`,
    });
  }
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.large);
  await page.goToChapter('La parte larga');
  await page.settled({ atLeast: 800 });
  const top = () => page.evaluate(() => window.__e2e.scroller().scrollTop);
  assert.equal(await top(), 0, 'the chapter opens at its start');
  await page.openPlace('Text');
  await page.waitFor(() => window.__e2e.button('Larger text'), { message: 'the text sheet' });
  for (const name of ['Larger text', 'Larger text', 'Smaller text', 'Smaller text']) {
    await page.clickButton(name);
    await page.settled({ atLeast: 400 });
    assert.equal(await top(), 0, `after ${name}, the page is at the chapter's start`);
  }
  await page.settled({ atLeast: 1500 });
  await page.reload();
  await page.waitForBook({ timeout: 30_000 });
  await page.settled({ atLeast: 800 });
  assert.equal(await top(), 0, "reopened, the page is at the chapter's start, title and all");
}

export async function aChapterStartStaysAtItsStartAfterTextSizeAndReopening(ctx) {
  await aChapterStartStaysAtItsStart(ctx, true);
}
export async function aChapterStartStaysAtItsStartAfterTextSizeAndReopeningWithoutScrollAnchoring(ctx) {
  await aChapterStartStaysAtItsStart(ctx, false);
}
