/**
 * Real use with a full-size book (Ane, 8 Dec 2026: "these are bugs you should have found"). The other tests open
 * short books with a handful of saved words, so a list never grows past its screen, and a laptop only ever got
 * screenshots. Here a reader with months of use (4,000 saved words, phrases, notes, two months of reading) opens a
 * 17-chapter novel (fixtures/full-book.mjs) at a phone's size and a laptop's, and uses every place the menu opens:
 *
 * - Scroll it, with a finger on a phone and the wheel on a laptop, to its end and back. The part that scrolls must
 *   get most of the height once the reader scrolls (a header that stays put leaves a list half the screen), its last
 *   item must come into view uncovered, and the top must come back on the way up.
 * - Nothing in it is cut short, with a long book's long names and big numbers in it.
 * - Drag every edge that can be dragged, both ways.
 * - Close it, and the book is where it was.
 *
 * What the full-reader-*.e2e.mjs files share. The same checks run nightly on the Mac with the rest of the suite (tools/nightly.mjs).
 */
import assert from 'node:assert/strict';
import { closeAll, cutShort, lastItemHidden, mainScroller, openFullReader, openPlace, PLACES, scrollBy, scrollerState, settle } from './full-reader.mjs';

/** A list or page holds more than this many screens: then the reader scrolls it, and it must use the height it has. */
const LONG = 2;
/** The share of a place's height the scrolling part must have once the reader has scrolled down a long list. */
const MOST = 0.6;

/**
 * Open a place, scroll it to its end and back, and say what went wrong: the list kept a small share of the height,
 * the end could not be reached or was covered, the top did not come back, something was cut short.
 */
export async function placeProblems(page, [name, selector], shot = async () => {}) {
  await openPlace(page, name, selector);
  await shot('open');
  const problems = (await cutShort(page, selector)).map((p) => `on opening: ${p}`);
  let start = await mainScroller(page, selector);
  /**
   * Where the scroller is after a gesture. A sheet pulled up to a full page draws its scroller again: it is found
   * again. Null when the place closed.
   */
  const stateAfter = async (way) => {
    if (await page.evaluate((s) => document.querySelector(s) === null, selector)) {
      problems.push(`closed while scrolling ${way}`);
      return null;
    }
    const state = await scrollerState(page);
    if (state) return state;
    start = (await mainScroller(page, selector)) ?? start;
    return scrollerState(page);
  };
  if (start) {
    const long = start.scrollHeight > LONG * start.clientHeight;
    // Down to the end, a screen at a time, as far as 60 screens (a list of thousands of words is not walked whole).
    let state = await scrollerState(page);
    for (let i = 0; i < 60 && state && !state.atEnd; i++) {
      await scrollBy(page, start, start.clientHeight * 0.9);
      const after = await stateAfter('down');
      if (after && after.scrollTop === state.scrollTop) {
        problems.push(`stopped scrolling at ${after.scrollTop} px of ${start.scrollHeight} px (${start.name})`);
        break;
      }
      state = after;
    }
    if (state) {
      // Most of the height, once scrolled.
      if (long && state.height < MOST * start.placeHeight)
        problems.push(
          `after scrolling, the part that scrolls (${start.name}) has ${state.height} px of the ${start.placeHeight} px the place has (${Math.round((100 * state.height) / start.placeHeight)}%; at least ${MOST * 100}% expected)`,
        );
      if (state.atEnd) {
        const hidden = await lastItemHidden(page);
        if (hidden) problems.push(`at the end: ${hidden}`);
      }
      await shot('scrolled');
      for (const p of await cutShort(page, selector)) problems.push(`after scrolling: ${p}`);
      // And back up to the top, not much further: a long pull down at the top of a sheet closes it, as on an iPhone.
      // A finger moves at least 40 px: a shorter drag is not a scroll.
      for (let i = 0; i < 80 && state && state.scrollTop > 0; i++) {
        await scrollBy(page, start, -Math.max(40, Math.min(state.scrollTop, start.clientHeight * 3)));
        state = await stateAfter('up');
      }
      if (state && state.scrollTop > 0) problems.push(`did not scroll back to the top (${state.scrollTop} px down)`);
      const back = state && (await mainScroller(page, selector));
      if (back && Math.abs(back.height - start.height) > 2)
        problems.push(`back at the top the part that scrolls is ${back.height} px high; it opened ${start.height} px high`);
    }
  }
  await closeAll(page);
  const closed = await page.evaluate((s) => document.querySelector(s) === null, selector);
  if (!closed) problems.push('did not close');
  return problems;
}

/** The place of this name in the menu, scrolled at this size by a reader with a full-size book. */
export async function scrollsWell(ctx, size, name) {
  const page = await openFullReader(ctx, size);
  assert.deepEqual(await placeProblems(page, PLACES.find(([place]) => place === name)), [], `${name} at ${size.width} × ${size.height}`);
}

/** Open the first word of the list on its own page (a click beside the word, not on it, which changes its level). */
export async function openFirstWordPage(page) {
  await page.waitFor(() => document.querySelector('#vocab-panel .vb-row'), { message: 'the list' });
  const row = await page.evaluate(() => {
    const r = document.querySelector('#vocab-panel .vb-row .vb-row-btn').getBoundingClientRect();
    return { x: r.right - 12, y: r.top + r.height / 2 };
  });
  await page.click(row.x, row.y);
  await page.waitFor(() => document.querySelector('#vocab-panel.showing-entry'), { message: "the word's page" });
  await settle(page, 600);
}

/** A saved word's own page, scrolled to its end. */
export async function wordPageScrolls(ctx, size) {
  const page = await openFullReader(ctx, size);
  await openPlace(page, 'Vocabulary', '#vocab-panel.open');
  // The most frequent word: the longest page, with hundreds of sentences in many chapters.
  await page.clickButton('Most frequent', { within: '#vocab-panel' });
  await settle(page, 600);
  await openFirstWordPage(page);
  // A word's page opens on Define (PR 722, 10 Dec); its long part, the sentences in every chapter, is on Context.
  await page.clickButton('Context', { within: '#vocab-panel .vt-tabs' });
  await settle(page, 600);
  // The word's page: beside the list on a laptop, in its place on a phone. Its part of the panel is marked to be found.
  await page.evaluate(() => {
    let pane = document.querySelector('#vocab-panel .vt-word-head');
    while (pane.parentElement && pane.parentElement.id !== 'vocab-panel') pane = pane.parentElement;
    pane.dataset.e2eWordPage = '1';
  });
  const problems = (await cutShort(page, '#vocab-panel.open')).map((p) => `on opening: ${p}`);
  const start = await mainScroller(page, '[data-e2e-word-page]');
  if (!start) problems.push("the most frequent word's page has nothing to scroll: is it the word's page?");
  else {
    let state = await scrollerState(page);
    for (let i = 0; i < 20 && !state.atEnd; i++) {
      await scrollBy(page, start, start.clientHeight * 0.9);
      const after = await scrollerState(page);
      if (after.scrollTop === state.scrollTop) break;
      state = after;
    }
    if (!state.atEnd) problems.push(`the word's page did not reach its end: ${state.scrollTop} px down of ${start.scrollHeight} px (${start.name})`);
    else {
      const hidden = await lastItemHidden(page);
      if (hidden) problems.push(`at the end: ${hidden}`);
    }
    for (const p of await cutShort(page, '#vocab-panel.open')) problems.push(`after scrolling: ${p}`);
  }
  assert.deepEqual(problems, [], `a word's page at ${size.width} × ${size.height}`);
}

/** The first word at the top of the page and the bottom bar's chapter: where the reader is. */
const place = (page) =>
  page.evaluate(() => {
    const top = window.__e2e.scroller().getBoundingClientRect().top;
    const words = window.__e2e.words();
    const index = words.findIndex((w) => {
      const r = w.getBoundingClientRect();
      return r.height > 0 && r.top + r.height / 2 > top;
    });
    return { index, word: words[index]?.textContent, chapter: document.querySelector('#footline .footline-place')?.textContent.split('·')[0].trim() };
  });

export async function placesKeepTheBookWhereItWas(ctx, size) {
  const page = await openFullReader(ctx, size);
  const before = await place(page);
  const problems = [];
  for (const [name, selector] of PLACES) {
    await openPlace(page, name, selector);
    await closeAll(page);
    const after = await place(page);
    if (after.chapter !== before.chapter || Math.abs(after.index - before.index) > 2)
      problems.push(`after ${name}: the book shows "${after.word}" (word ${after.index}) in ${after.chapter}; before, "${before.word}" (word ${before.index}) in ${before.chapter}`);
  }
  assert.deepEqual(problems, [], 'opening and closing each place leaves the book where it was');
}
