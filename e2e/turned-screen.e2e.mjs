/**
 * The screen changes shape while the reader has something open: a phone or tablet turned, a folding phone opened or
 * closed, an iPad's split moved (24 Dec 2026, "smooth for readers of less tested device and screen types"). The book
 * keeps its place, and what is open takes the new shape's buttons at once.
 */
import assert from 'node:assert/strict';
import { openFullReader, openPlace } from './lib/full-reader.mjs';

export const timeouts = { contentsOpenTheBookKeepsItsPlaceAsTheScreenIsTurned: 120_000, theWordPanelTakesTheNewShapesButtons: 120_000, verticalTextKeepsItsPlaceAsTheScreenIsTurned: 120_000 };

/** The words a turn may move the first word on screen by: a line, where the lines break elsewhere. */
const A_LINE_OF_WORDS = 20;

async function turnTo(page, width, height) {
  await page.session.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 2, mobile: true });
  await page.waitFor((w) => innerWidth === w, { message: `the window ${width} px wide` }, width);
  await page.settled({ atLeast: 600 });
}

const firstWordAt = (page) => page.evaluate(() => window.__e2e.words().findIndex((word) => window.__e2e.inView(word)));

/** Opens the word panel on an Unknown word in the middle of the screen. */
async function openAWord(page) {
  const at = await page.evaluate(() => {
    const words = window.__e2e.words().filter((word) => window.__e2e.inView(word) && word.textContent.length > 3 && word.dataset.level === '0');
    return window.__e2e.rect(words[Math.floor(words.length / 2)]);
  });
  await page.click(at.x, at.y);
  await page.waitFor(() => window.__e2e.popup() !== null, { message: 'the word panel', timeout: 8000 });
}

/** With Contents beside the book, turning moved it by 250 words on an Android tablet and 1,000 on an iPad and a folding phone. */
export async function contentsOpenTheBookKeepsItsPlaceAsTheScreenIsTurned(ctx) {
  for (const [device, first, second] of [
    ['a folding phone', [344, 800], [690, 760]],
    ['an iPad in split view', [795, 790], [375, 790]],
  ]) {
    const page = await openFullReader(ctx, { width: first[0], height: first[1], mobile: true });
    await openPlace(page, 'Contents', '#toc-panel.open');
    const before = await firstWordAt(page);
    for (const [width, height] of [second, first]) {
      await turnTo(page, width, height);
      const now = await firstWordAt(page);
      assert.ok(Math.abs(now - before) <= A_LINE_OF_WORDS, `${device} at ${width} × ${height}: word ${now} is first on screen, before the turn word ${before}`);
    }
    await page.close();
  }
}

/** An Android phone turned gets its new width first and its new height a moment later: with a word open, that moved the book by 330 words (Android emulator, 24 Dec 2026). */
export async function aWordOpenKeepsThePlaceAsAnAndroidPhoneIsTurned(ctx) {
  const page = await openFullReader(ctx, { width: 393, height: 722, mobile: true });
  await openAWord(page);
  await page.settled({ atLeast: 300 });
  const openWord = await page.evaluate(() => window.__e2e.popup().querySelector('.word-panel-low-word').textContent);
  const before = await firstWordAt(page);
  await turnTo(page, 802, 722);
  await turnTo(page, 802, 289);
  // The low screen has less room than before: it shows the lines around the open word.
  const { shown, first } = await page.evaluate((text) => {
    const words = window.__e2e.words();
    return { shown: words.some((word) => word.textContent === text && window.__e2e.inView(word)), first: words.findIndex((word) => window.__e2e.inView(word)) };
  }, openWord);
  assert.ok(shown && Math.abs(first - before) <= 3 * A_LINE_OF_WORDS, `on its side "${openWord}" is ${shown ? '' : 'not '}on screen and word ${first} is first, before the turn word ${before}`);
  await page.close();
}

/** An Android tablet lays its text out again a moment after the window's new size: the fill around the open word goes with the word. */
export async function theFillStaysOnTheOpenWordAsAnAndroidTabletIsTurned(ctx) {
  const page = await openFullReader(ctx, { width: 1280, height: 648, mobile: true });
  // Far enough into the chapter that paragraphs above the screen are left out of the layout; not with a finger, whose
  // quick swipes can glide on to the chapter's end, where there is no word to open.
  await page.evaluate(() => window.__e2e.scroller().scrollBy(0, 4000));
  await page.settled({ atLeast: 600 });
  await openAWord(page);
  await page.settled({ atLeast: 300 });
  /** How far the middle of the fill is from the word nearest to it before the turn. */
  const offTheWord = () => page.evaluate(() => {
    const middle = (element) => { const box = element.getBoundingClientRect(); return [box.left + box.width / 2, box.top + box.height / 2]; };
    const [x, y] = middle(window.__e2e.root().querySelector('.hl-word-fill:not(.hl-word-trail) svg'));
    const off = (word) => { const [left, top] = middle(word); return Math.hypot(x - left, y - top); };
    window.__filled ??= window.__e2e.words().reduce((nearest, word) => (off(word) < off(nearest) ? word : nearest));
    return Math.round(off(window.__filled));
  });
  assert.ok((await offTheWord()) <= 3, 'the fill is on the word before the turn');
  for (const [width, height] of [[800, 1128], [1280, 648]]) {
    await turnTo(page, width, height);
    const off = await offTheWord();
    assert.ok(off <= 3, `at ${width} × ${height} the fill is ${off} px from the word`);
  }
  await page.close();
}

/** The word stays selected, and Ignore stands where the new shape has it: beside Next word on a sheet, at the end of the levels on a card. */
export async function theWordPanelTakesTheNewShapesButtons(ctx) {
  const page = await openFullReader(ctx, { width: 360, height: 740, mobile: true });
  await openAWord(page);
  const ignoreIsIn = () => page.evaluate(() => (window.__e2e.button('Ignore', '.hl-popup')?.closest('.level-band') ? 'levels' : 'steps'));
  await page.settled({ atLeast: 300 });
  assert.equal(await ignoreIsIn(), 'steps', 'upright: Ignore beside Next word');
  await turnTo(page, 740, 300);
  assert.equal(await ignoreIsIn(), 'levels', 'on its side: Ignore at the end of the levels');
  await turnTo(page, 690, 760);
  assert.equal(await ignoreIsIn(), 'levels', 'a folding phone opened: Ignore at the end of the levels');
  await turnTo(page, 360, 740);
  assert.equal(await ignoreIsIn(), 'steps', 'upright again: Ignore beside Next word');
  await page.close();
}

/** Beside an open place on a tablet the text is too narrow to be justified: lines of three words had wide gaps in them. */
export async function aNarrowColumnBesideContentsIsNotJustified(ctx) {
  const page = await openFullReader(ctx, { width: 768, height: 1024, mobile: true });
  const align = () => page.evaluate(() => getComputedStyle(window.__e2e.firstVisible().closest('p')).textAlign);
  assert.equal(await align(), 'justify', 'the whole page is justified');
  await openPlace(page, 'Contents', '#toc-panel.open');
  assert.equal(await align(), 'start', 'the narrow column is not');
  await page.close();
}

/** The chapter the reader is in stays in view in Contents as a small phone is turned on its side. */
export async function contentsKeepsTheReadersChapterInView(ctx) {
  const page = await openFullReader(ctx, { width: 360, height: 640, mobile: true });
  await openPlace(page, 'Contents', '#toc-panel.open');
  const inView = () =>
    page.evaluate(() => {
      const entry = document.querySelector('#toc-panel [aria-current="true"]').getBoundingClientRect();
      const over = document.elementFromPoint(entry.left + entry.width / 2, entry.top + entry.height / 2);
      return over?.closest('[aria-current="true"]') !== null && over !== null;
    });
  assert.equal(await inView(), true, 'upright');
  await turnTo(page, 568, 232);
  assert.equal(await inView(), true, 'on its side');
  await page.close();
}

/** On the smallest phone on its side the word and its definition line show above the buttons, which share one row. */
export async function theSmallestPhoneShowsTheWordOnItsSide(ctx) {
  const page = await openFullReader(ctx, { width: 568, height: 232, mobile: true });
  await openAWord(page);
  const { word, close, next } = await page.evaluate(() => {
    const popup = document.querySelector('.hl-popup');
    const box = (selector) => popup.querySelector(selector).getBoundingClientRect();
    const onTop = (selector) => {
      const at = box(selector);
      return popup.querySelector(selector).contains(document.elementFromPoint(at.left + at.width / 2, at.top + at.height / 2));
    };
    return { word: onTop('.word-panel-low-word'), close: box('.panel-nav-close').top, next: box('.panel-nav-next').top };
  });
  assert.equal(word, true, 'the word is not covered by the buttons');
  assert.equal(close, next, 'Close is in the row of Next word');
  await page.close();
}

/**
 * Vertical text keeps the reader's page as the screen is turned, and turned back, however often. Before, the number of
 * the page was kept, and a phone turned three times went from a chapter's middle back to its start.
 */
export async function verticalTextKeepsItsPlaceAsTheScreenIsTurned(ctx) {
  for (const [device, first, second] of [
    ['a phone', [375, 700], [700, 320]],
    ['a folding phone', [344, 800], [690, 760]],
  ]) {
    const page = await ctx.newPage({ width: first[0], height: first[1], mobile: true });
    await page.goto(ctx.appUrl);
    await page.evaluate(() => localStorage.setItem('hilight-analysers', JSON.stringify({ zh: 'no' })));
    await page.reload();
    await page.openBook(ctx.books.chineseVertical);
    await page.waitFor(() => window.__e2e.words().length > 100 && !window.__e2e.busy(), { message: 'the words marked', timeout: 30_000 });
    await page.settled({ atLeast: 1200 });
    await page.evaluate(() => window.__e2e.words()[130].scrollIntoView({ inline: 'start' }));
    await page.settled({ atLeast: 1200 });
    const before = await firstWordAt(page);
    assert.ok(before > 50, `${device}: in the middle of the chapter`);
    for (let turn = 1; turn <= 2; turn++) {
      await turnTo(page, ...second);
      assert.ok(await page.evaluate((n) => window.__e2e.inView(window.__e2e.words()[n]), before), `${device}, turn ${turn}: the first word is on the page`);
      await turnTo(page, ...first);
      assert.equal(await firstWordAt(page), before, `${device}, turned back ${turn}: the same page`);
    }
    await page.close();
  }
}
