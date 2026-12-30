/**
 * A long chapter's paragraphs far from the screen are left out of the layout (src/reader/far-text.ts), each run of them
 * replaced by an empty block of the same height. The reader must never see it: the text on screen does not move when
 * they are left out or brought back, the chapter keeps its length, a fast scroll or a jump never lands on an empty
 * screen, and a change of text size keeps the first word at the top. Each runs as Chrome does, and without scroll
 * anchoring, as Safari does.
 */
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { PHONE, openFullReader } from './lib/full-reader.mjs';
import { epub, paragraphs } from './fixtures/books.mjs';
import { longChapters } from './fixtures/long-books.mjs';
import { SAFARI, jumpsScrollingUp } from './lib/late-layout.mjs';

export const knownDefects = {};
export const timeouts = { fastScrollsAndJumpsNeverLandOnAnEmptyScreen: 180_000, fastScrollsAndJumpsNeverLandOnAnEmptyScreenInSafari: 180_000, textSizeInLongVerticalTextKeepsThePageAndEveryWord: 180_000 };

/** The most a word on screen may move: rounding. */
const MOST_PX = 2;

/** A phone-size tab in the long chapter of the large book, 40% of the way in, its words marked. */
async function inTheLongChapter(ctx, safari) {
  const page = await ctx.newPage();
  if (safari) await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: SAFARI });
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.large);
  await page.openPlace('Contents');
  await page.waitFor(() => document.querySelector('#toc-panel.open'), { message: 'the contents panel open' });
  await page.clickButton('La parte larga', { within: '#toc-panel' });
  await page.waitFor(() => !document.querySelector('#toc-panel.open') && !window.__e2e.busy(), { timeout: 30_000, message: 'the long chapter shown' });
  await page.evaluate(() => {
    const s = window.__e2e.scroller();
    s.scrollTop = 0.4 * (s.scrollHeight - s.clientHeight);
  });
  return page;
}

/** How many blocks are left out of the layout now. */
const leftOut = (page) => page.evaluate(() => window.__e2e.root().querySelectorAll('[data-hl-far]').length);

async function waitUntilLeftOut(page, atLeast = 100) {
  await page.waitFor((n) => window.__e2e.root().querySelectorAll('[data-hl-far]').length > n || null, { timeout: 30_000, message: 'far paragraphs left out of the layout' }, atLeast);
}

/**
 * Keep the page as it lies in the last frame before anything is left out, as window.__whole: the word in the middle of the
 * screen, where its top is, and how long the chapter's text is. The length changes until then, as each paragraph gets its
 * real height a slice at a time. That takes moments on a fast machine and seconds on a busy one, so a look at a fixed time
 * came too late on the one and too soon on the other (25 Dec 2026). Without the chapter's end, which has a height of its
 * own and changed it while the test looked, on a busy machine (30 Dec 2026).
 */
const keepThePageAsItIsWhole = (page) =>
  page.evaluate(() => {
    window.__textLength = () => window.__e2e.scroller().scrollHeight - (window.__e2e.root().querySelector('.hl-chapter-end-row')?.getBoundingClientRect().height ?? 0);
    const look = () => {
      const root = window.__e2e.root();
      if (root.querySelector('[data-hl-far]')) return;
      const scroller = window.__e2e.scroller();
      const box = scroller.getBoundingClientRect();
      const hit = root.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
      const word = hit?.closest('.hl-word') ?? hit;
      window.__whole = { word, top: word?.getBoundingClientRect().top, height: window.__textLength() };
      requestAnimationFrame(look);
    };
    look();
  });

async function leavingOutMovesNothing(ctx, safari) {
  const page = await inTheLongChapter(ctx, safari);
  await keepThePageAsItIsWhole(page);
  await waitUntilLeftOut(page);
  await page.settled({ atLeast: 300 });
  const { before, after } = await page.evaluate(() => {
    const { word, top, height } = window.__whole ?? {};
    return { before: word && { top, height }, after: word && { top: word.getBoundingClientRect().top, height: window.__textLength() } };
  });
  assert.ok(before, 'a word in the middle of the screen was seen before anything was left out');
  assert.ok(Math.abs(after.top - before.top) <= MOST_PX, `the text on screen moved ${Math.round(after.top - before.top)} px as far paragraphs were left out`);
  assert.ok(Math.abs(after.height - before.height) <= MOST_PX, `the chapter's text was ${before.height} px long and is ${after.height} px with far paragraphs left out`);
  await page.close();
}

export async function leavingOutFarParagraphsMovesNothing(ctx) {
  await leavingOutMovesNothing(ctx, false);
}
export async function leavingOutFarParagraphsMovesNothingInSafari(ctx) {
  await leavingOutMovesNothing(ctx, true);
}

/** Puts window.__hasText in the page: whether something of the book's text is drawn at a few points down the middle of the screen. */
const watchForText = (page) =>
  page.evaluate(() => {
    window.__hasText = () => {
      const box = window.__e2e.scroller().getBoundingClientRect();
      const root = window.__e2e.root();
      return [0.25, 0.5, 0.75].some((share) => {
        const hit = root.elementFromPoint(box.left + box.width / 2, box.top + box.height * share);
        return hit && !hit.hasAttribute('data-hl-far-space') && (hit.closest('p, h1, h2, h3, li, blockquote') || (hit.textContent ?? '').trim());
      });
    };
  });

async function fastScrollsAndJumps(ctx, safari) {
  const page = await inTheLongChapter(ctx, safari);
  await waitUntilLeftOut(page);
  await watchForText(page);
  // A fling: a screen a frame, down 40 screens and up again.
  const fling = await page.evaluate(async () => {
    const frame = () => new Promise((r) => requestAnimationFrame(() => r()));
    const scroller = window.__e2e.scroller();
    let empty = 0;
    for (const dir of [1, -1]) {
      for (let i = 0; i < 40; i++) {
        scroller.scrollTop += dir * scroller.clientHeight;
        await frame();
        await frame();
        if (!window.__hasText()) empty++;
      }
    }
    return empty;
  });
  assert.equal(fling, 0, `${fling} of 80 frames of a fast scroll showed no text`);
  // The scroll bar dragged far: the text is there a frame or two later.
  for (const share of [0.95, 0.05, 0.7]) {
    const shown = await page.evaluate(async (s) => {
      const frame = () => new Promise((r) => requestAnimationFrame(() => r()));
      const scroller = window.__e2e.scroller();
      scroller.scrollTop = s * (scroller.scrollHeight - scroller.clientHeight);
      await frame();
      await frame();
      await frame();
      return window.__hasText();
    }, share);
    assert.ok(shown, `a jump to ${share * 100}% of the chapter shows its text`);
    await page.settled({ atLeast: 400 });
  }
  // Scrolling back up from there, nothing above the screen grows into it.
  const jumps = await jumpsScrollingUp(page, 30);
  assert.ok(jumps.worstJump <= MOST_PX, `scrolling back up, the text jumped ${jumps.jumps} times, at most ${jumps.worstJump} px (${jumps.all})`);
  assert.ok((await leftOut(page)) > 100, 'far paragraphs are still left out after the scrolling');
  await page.close();
}

export async function fastScrollsAndJumpsNeverLandOnAnEmptyScreen(ctx) {
  await fastScrollsAndJumps(ctx, false);
}
export async function fastScrollsAndJumpsNeverLandOnAnEmptyScreenInSafari(ctx) {
  await fastScrollsAndJumps(ctx, true);
}

/** The first word on screen: its place among the chapter's words, and how many lines below the top it is. */
const firstWord = (page) =>
  page.evaluate(() => {
    const words = window.__e2e.words();
    const box = window.__e2e.scroller().getBoundingClientRect();
    const index = words.findIndex((s) => {
      const r = s.getBoundingClientRect();
      return r.height > 0 && r.top + r.height / 2 > box.top && r.top < box.bottom;
    });
    const word = words[index];
    const line = parseFloat(getComputedStyle(word).lineHeight) || word.getBoundingClientRect().height;
    return { index, text: word.textContent, lines: (word.getBoundingClientRect().top - box.top) / line };
  });

async function textSizeKeepsTheFirstWord(ctx, safari) {
  const page = await inTheLongChapter(ctx, safari);
  await waitUntilLeftOut(page);
  await page.openPlace('Text');
  await page.waitFor(() => window.__e2e.button('Larger text'), { message: 'the text sheet' });
  for (const what of ['Larger text', 'Larger text', 'Smaller text']) {
    const before = await firstWord(page);
    const out = await leftOut(page);
    await page.clickButton(what);
    // Brought back, they were all laid out before the change was seen: 4.8 s a press at phone speed (24 Dec 2026).
    const still = await leftOut(page);
    assert.ok(still >= out * 0.8, `far paragraphs stay left out when the text changes size (${out} before, ${still} after)`);
    await page.settled({ atLeast: 500 });
    const lines = await page.evaluate((i) => {
      const word = window.__e2e.words()[i];
      const box = window.__e2e.scroller().getBoundingClientRect();
      const line = parseFloat(getComputedStyle(word).lineHeight) || word.getBoundingClientRect().height;
      return (word.getBoundingClientRect().top - box.top) / line;
    }, before.index);
    assert.ok(lines > -1 && lines < 1.5, `after ${what}, "${before.text}" is ${lines.toFixed(2)} lines down from the top of the page`);
  }
  await page.key('Escape');
  await page.waitFor(() => !document.querySelector('#text-sheet.open'), { message: 'the text sheet closed' });
  // Their heights were worked out, not measured: brought back on the way up, they move nothing on screen.
  const jumps = await jumpsScrollingUp(page, 20);
  assert.ok(jumps.worstJump <= MOST_PX, `scrolling back up, the text jumped ${jumps.jumps} times, at most ${jumps.worstJump} px (${jumps.all})`);
  await page.close();
}

export async function textSizeKeepsTheFirstWordWithFarParagraphsLeftOut(ctx) {
  await textSizeKeepsTheFirstWord(ctx, false);
}
export async function textSizeKeepsTheFirstWordWithFarParagraphsLeftOutInSafari(ctx) {
  await textSizeKeepsTheFirstWord(ctx, true);
}

/**
 * Something placed on its own (position: absolute) in a reopened book's text was once taken for a block of the text. It
 * sized the empty block before it wrongly: the chapter shrank by 3,900 px, every paragraph was brought back, measured
 * again and left out again, over and over, each time costing a press its whole layout (speed budget, 22 Dec 2026).
 * Once left out, far paragraphs stay left out while the reader taps and reads.
 */
export async function aReopenedBookKeepsItsFarParagraphsLeftOut(ctx) {
  const page = await openFullReader(ctx, PHONE);
  await page.reload({ timeout: 60_000 });
  await page.waitForBook({ timeout: 60_000 });
  await waitUntilLeftOut(page, 0);
  // The chapter's end is drawn below the text soon after: the paragraphs are brought back and measured again once.
  await new Promise((r) => setTimeout(r, 4000));
  await waitUntilLeftOut(page, 0);
  const samples = await page.evaluate(async () => {
    const counts = [];
    for (let i = 0; i < 12; i++) {
      counts.push(window.__e2e.root().querySelectorAll('[data-hl-far]').length);
      await new Promise((r) => setTimeout(r, 500));
    }
    return counts;
  });
  assert.ok(samples.every((n) => n > 0), `far paragraphs left out every half second for six seconds (${samples.join(' ')})`);
  await page.close();
}

/**
 * A block on screen that changes size (the chapter's end drawn below the text, a picture that arrives, a block the app
 * puts in) moves the text after it, and none left out: the far paragraphs stay left out, the chapter grows by as much,
 * and the paragraphs brought back later still lie where they belong (22 Dec 2026: each such change brought every
 * paragraph back, a whole layout, right after a book was reopened).
 */
export async function aBlockThatChangesSizeLeavesTheFarParagraphsOut(ctx) {
  const page = await inTheLongChapter(ctx, true);
  await waitUntilLeftOut(page);
  await page.settled({ atLeast: 300 });
  const before = await page.evaluate(() => ({ far: window.__e2e.root().querySelectorAll('[data-hl-far]').length, height: window.__e2e.scroller().scrollHeight }));
  await page.evaluate(() => {
    const box = window.__e2e.scroller().getBoundingClientRect();
    const hit = window.__e2e.root().elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    hit.closest('p').style.paddingBottom = '200px';
  });
  await page.settled({ atLeast: 500 });
  const after = await page.evaluate(() => ({ far: window.__e2e.root().querySelectorAll('[data-hl-far]').length, height: window.__e2e.scroller().scrollHeight }));
  assert.equal(after.far, before.far, 'the far paragraphs stay left out');
  assert.ok(Math.abs(after.height - before.height - 200) <= MOST_PX, `the chapter grew by ${after.height - before.height} px, the 200 px the block grew`);
  // Far down and back up: paragraphs brought back lie where they belong, so nothing jumps.
  await page.evaluate(() => {
    const s = window.__e2e.scroller();
    s.scrollTop = 0.9 * (s.scrollHeight - s.clientHeight);
  });
  await page.settled({ atLeast: 500 });
  const jumps = await jumpsScrollingUp(page, 20);
  assert.ok(jumps.worstJump <= MOST_PX, `scrolling back up, the text jumped ${jumps.jumps} times, at most ${jumps.worstJump} px (${jumps.all})`);
  const end = await page.evaluate(() => window.__e2e.scroller().scrollHeight);
  assert.ok(Math.abs(end - after.height) <= MOST_PX, `the chapter is ${end} px long after scrolling, ${after.height} px before`);
  await page.close();
}

/**
 * The text's width changes (a column opened beside it on a laptop): the far paragraphs stay left out, each run's empty
 * block resized as the paragraphs laid out changed, and scrolling back up to them, they come back with nothing jumping
 * (23 Dec 2026: every paragraph was brought back and the whole chapter laid out twice, 0.38 s of the 1.2 s it took to
 * open Vocabulary beside a long Finnish chapter at phone speed).
 */
async function aNarrowerTextLeavesTheFarParagraphsOut(ctx, safari) {
  const page = await inTheLongChapter(ctx, safari);
  await waitUntilLeftOut(page);
  await page.settled({ atLeast: 300 });
  const before = await leftOut(page);
  await page.evaluate(() => (window.__e2e.scroller().style.paddingRight = '90px'));
  await page.settled({ atLeast: 500 });
  const after = await leftOut(page);
  assert.ok(after >= before * 0.8, `far paragraphs stay left out when the text is narrower (${before} before, ${after} after)`);
  // Far down and back up: the paragraphs brought back take their place with nothing on screen jumping.
  await page.evaluate(() => {
    const s = window.__e2e.scroller();
    s.scrollTop = 0.9 * (s.scrollHeight - s.clientHeight);
  });
  await page.settled({ atLeast: 500 });
  const jumps = await jumpsScrollingUp(page, 20);
  assert.ok(jumps.worstJump <= MOST_PX, `scrolling back up, the text jumped ${jumps.jumps} times, at most ${jumps.worstJump} px (${jumps.all})`);
  await page.close();
}

export async function aNarrowerTextKeepsTheFarParagraphsLeftOut(ctx) {
  await aNarrowerTextLeavesTheFarParagraphsOut(ctx, false);
}
export async function aNarrowerTextKeepsTheFarParagraphsLeftOutInSafari(ctx) {
  await aNarrowerTextLeavesTheFarParagraphsOut(ctx, true);
}

/** A Japanese book set top to bottom, of one chapter of about 40,000 characters. */
function longVerticalBook() {
  const text = [];
  for (let left = 40_000, all = longChapters('ja').flat(), i = 0; left > 0 && i < all.length; i++) {
    text.push(all[i].replace(/[<>&]/g, ' '));
    left -= all[i].length;
  }
  const body = `<h2>一</h2>\n${paragraphs(text)}`;
  return epub({ id: 'long-vertical', title: '長い章', author: 'x', lang: 'ja', spineDir: 'rtl', css: 'html { writing-mode: vertical-rl; }', toc: [{ label: '一', href: 'c0.xhtml' }], sections: [{ file: 'c0.xhtml', title: '一', body }] });
}

/**
 * The first and last word whole on the vertical page shown, as places in the chapter, and how many are cut by its edges.
 * The scroller stands on whole px and the columns do not, so the page moves by up to a px as text comes back before it: a
 * word shows, or is cut, from more than MOST_PX on.
 */
const pageWords = (page) =>
  page.evaluate((slack) => {
    const s = window.__e2e.scroller();
    const box = s.getBoundingClientRect();
    const from = box.left + (parseFloat(s.style.getPropertyValue('--hl-page-hide-left')) || 0);
    const to = box.right - (parseFloat(s.style.getPropertyValue('--hl-page-hide-right')) || 0);
    let first = null;
    let last = null;
    let cut = 0;
    window.__e2e.words().forEach((word, i) => {
      for (const r of word.getClientRects()) {
        if (r.width === 0 || r.right <= from + slack || r.left >= to - slack) continue;
        if (r.left < from - slack || r.right > to + slack) cut++;
        first ??= i;
        last = i;
      }
    });
    return { first, last, cut };
  }, MOST_PX);

/** The page once it is cut for the new size: that takes a moment after the press, and longer on a busy machine. */
async function pageCutAnew(page) {
  await page.settled({ atLeast: 400 });
  for (const end = Date.now() + 10_000; Date.now() < end; await page.settled({ atLeast: 100 })) {
    const words = await pageWords(page);
    if (words.cut === 0) return words;
  }
  return pageWords(page);
}

/**
 * In a long chapter of vertical text, a change of text size changes only the pages around the reader at once and the rest
 * a few paragraphs at a time (24 Dec 2026: 2 to 3 s a press on a slow phone in 60,000 characters). The page the reader is
 * on stays as it is meanwhile, and pages turned then or later follow on from each other with no word cut or left out.
 */
export async function textSizeInLongVerticalTextKeepsThePageAndEveryWord(ctx) {
  const path = join(ctx.tempDir('vertical'), 'long-vertical.epub');
  writeFileSync(path, longVerticalBook());
  const page = await ctx.newPage(PHONE);
  await page.goto(ctx.appUrl);
  await page.evaluate(() => localStorage.setItem('hilight-analysers', JSON.stringify({ ja: 'no' })));
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(path, { timeout: 60_000 });
  await page.waitFor(() => 'pages' in window.__e2e.scroller().dataset && !window.__e2e.busy(), { timeout: 30_000, message: 'the page turns whole pages' });
  await page.settled({ atLeast: 3000 });
  await page.evaluate(() => {
    const s = window.__e2e.scroller();
    s.scrollLeft = -0.4 * s.scrollWidth;
  });
  await page.settled({ atLeast: 1000 });

  const turn = async (forward) => {
    const [x0, x1] = forward ? [80, 300] : [300, 80];
    await page.touch('touchStart', [{ x: x0, y: 250 }]);
    for (let k = 1; k <= 6; k++) await page.touch('touchMove', [{ x: x0 + ((x1 - x0) * k) / 6, y: 250 }]);
    await page.touch('touchEnd', []);
    await page.settled({ atLeast: 250 });
  };
  const follows = (before, after, what) => {
    assert.equal(after.cut, 0, `no word cut ${what} (${JSON.stringify(after)})`);
    // A word that runs on into the next column is on both pages.
    assert.ok(after.first === before.last + 1 || after.first === before.last, `the page ${what} goes on from the one before (${JSON.stringify([before, after])})`);
  };

  await page.openPlace('Text');
  await page.waitFor(() => window.__e2e.button('Larger text'), { message: 'the text sheet' });
  for (const what of ['Larger text', 'Larger text', 'Smaller text']) {
    const before = await pageWords(page);
    await page.clickButton(what);
    assert.ok((await leftOut(page)) > 100, 'the far paragraphs do not change size at once');
    const early = await pageCutAnew(page);
    // The column that holds the word is whole on the page, so that it may start with a few words before it.
    assert.equal(early.cut, 0, `${what} cuts no word (${JSON.stringify(early)})`);
    assert.ok(early.first <= before.first && before.first - early.first < 20, `${what} keeps the first word (${JSON.stringify([before, early])})`);
    await page.waitFor(() => window.__e2e.root().querySelectorAll('[data-hl-far], [data-hl-far-space]').length === 0, { timeout: 60_000, message: 'all the text laid out again' });
    await page.settled({ atLeast: 400 });
    assert.deepEqual(await pageWords(page), early, 'the page stays as it is as the rest comes back');
  }

  // Pages turned while the rest is still coming back.
  await page.clickButton('Larger text');
  await page.key('Escape');
  await page.waitFor(() => !document.querySelector('#text-sheet.open'), { message: 'the text sheet closed' });
  await page.settled({ atLeast: 200 });
  let at = await pageWords(page);
  for (let i = 0; i < 8; i++) {
    await turn(true);
    const next = await pageWords(page);
    follows(at, next, `forward ${i + 1}`);
    at = next;
  }
  await page.waitFor(() => window.__e2e.root().querySelectorAll('[data-hl-far]').length === 0, { timeout: 60_000, message: 'all the text laid out again' });
  await page.settled({ atLeast: 400 });
  assert.deepEqual(await pageWords(page), at, 'the page turned to stays as it is');
  for (let i = 0; i < 12; i++) {
    await turn(false);
    const previous = await pageWords(page);
    follows(previous, at, `back ${i + 1}`);
    assert.equal(previous.cut, 0, `no word cut going back ${i + 1}`);
    at = previous;
  }
  await page.close();
}

/** A real book with its notes in the same file as its one story: Contents has a place in the middle of the long section. */
const STORY_AND_NOTES = new URL('../tests/fixtures/raton-perez.epub', import.meta.url).pathname;

/** The pages the bottom bar says are left in the chapter. */
const pagesLeft = (page) => page.evaluate(() => Number(/(\d+) pages? left/.exec(document.querySelector('#footline .footline-how')?.textContent ?? '')?.[1] ?? NaN));

/**
 * The pages left in a chapter fall by about one a page. Where the next chapter begins among far paragraphs, the count
 * went to the start of the empty block in their place: 36, then 12, then 6 page after page (27 Dec 2026).
 */
export async function pagesLeftFallAsTheChapterIsRead(ctx) {
  const page = await ctx.newPage(PHONE);
  await page.goto(ctx.appUrl);
  await page.openBook(STORY_AND_NOTES);
  await page.settled({ atLeast: 300 });
  const counts = [await pagesLeft(page)];
  for (let i = 0; i < 12; i++) {
    await page.evaluate(() => window.__e2e.scroller().scrollBy(0, window.__e2e.scroller().clientHeight));
    await page.settled({ atLeast: 200 });
    counts.push(await pagesLeft(page));
  }
  assert.ok((await leftOut(page)) > 0, 'far paragraphs are left out');
  const falls = counts.slice(1).map((count, i) => counts[i] - count);
  assert.ok(falls.every((fall) => fall >= 0 && fall <= 2), `the pages left fall by about one a page: ${counts.join(', ')}`);
  assert.ok(Math.abs(counts[0] - counts.at(-1) - 12) <= 2, `12 pages read take 12 off the pages left: ${counts.join(', ')}`);
}
