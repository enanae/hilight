/**
 * Vocabulary's top part folds away while the list scrolls, on a computer as on a phone (VT17, Ane 8 Dec 2026): the
 * title row stays at the top, and the search, the share line, Sort and the order row scroll away with the list, so the
 * list gets almost the whole panel. In a window too short for that (under 500 px) the top part sits beside the list
 * instead (S5), and the list has the whole height. On a phone held upright the search, ⋯ and Words / Phrases are at the
 * bottom above the level row, in the thumb's reach (ergonomics round 3, 9 Dec): only the order row scrolls away there.
 */
import assert from 'node:assert/strict';
import { reachOf } from '../tools/thumb-model.mjs';

const LAPTOP = { width: 1280, height: 800, mobile: false };
const SHORT_LAPTOP = { width: 1280, height: 480, mobile: false };
const PHONE = {};

export const knownDefects = {};

async function vocabularyWithALongList(ctx, size) {
  const page = await ctx.newPage(size);
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  await page.waitFor(() => !window.__e2e.busy(), { message: 'the book' });
  await page.openPlace('Vocabulary');
  await page.waitFor(() => document.querySelector('#vocab-panel.open'), { message: 'Vocabulary opens' });
  // Most frequent lists the book's unknown words, marked or not: a list longer than the panel.
  await page.clickButton('Most frequent', { within: '#vocab-panel' });
  await page.waitFor(
    () => {
      const scroller = document.querySelector('#vocab-panel .vocab-scroll');
      return scroller && document.querySelectorAll('#vocab-panel .vb-row').length > 20 && scroller.scrollHeight > scroller.clientHeight * 2;
    },
    { message: 'a list longer than the panel' },
  );
  await page.settled({ atLeast: 300 });
  return page;
}

/** Scrolls the list to its end and measures how much of the panel shows rows. */
const scrolledDown = (page) =>
  page.evaluate(async () => {
    const panel = document.querySelector('#vocab-panel');
    const scroller = panel.querySelector('.vocab-scroll');
    scroller.scrollTop = scroller.scrollHeight;
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    const view = scroller.getBoundingClientRect();
    const search = panel.querySelector('.vocab-search').getBoundingClientRect();
    return {
      panelHeight: panel.getBoundingClientRect().height,
      listHeight: view.height,
      searchGone: search.bottom <= view.top,
      titleShown: document.querySelector('#vocab-panel-title').getBoundingClientRect().bottom > 0,
      side: (() => {
        const field = panel.querySelector('.vocab-search').getBoundingClientRect();
        return field.right <= view.left + 1;
      })(),
    };
  });

async function foldsAway(ctx, size, where) {
  const page = await vocabularyWithALongList(ctx, size);
  const state = await scrolledDown(page);
  assert.ok(state.searchGone, `${where}: the search field has scrolled away with the list`);
  assert.ok(state.titleShown, `${where}: the title row stays`);
  assert.ok(state.listHeight >= state.panelHeight * 0.7, `${where}: the list shows in most of the panel (${Math.round(state.listHeight)} of ${Math.round(state.panelHeight)} px)`);
  await page.close();
}

export async function theTopPartFoldsAwayOnAComputer(ctx) {
  await foldsAway(ctx, LAPTOP, 'computer');
}

export async function onAPhoneSearchAndWordsPhrasesStayInTheThumbsReach(ctx) {
  const page = await vocabularyWithALongList(ctx, PHONE);
  const state = await scrolledDown(page);
  assert.ok(state.titleShown, 'the title row stays');
  assert.ok(state.listHeight >= state.panelHeight * 0.5, `the list shows in half the panel or more (${Math.round(state.listHeight)} of ${Math.round(state.panelHeight)} px)`);
  const found = await page.evaluate(() => {
    const box = (el) => {
      const r = el.getBoundingClientRect();
      return { x: r.x, y: r.y, width: r.width, height: r.height };
    };
    const band = document.querySelector('#vocab-panel > .vt-bottom');
    const levels = band.querySelector('.vt-level-row').getBoundingClientRect();
    const parts = [band.querySelector('.vocab-search'), ...document.querySelectorAll('#vocab-panel > .frame-last .vt-kind > button')];
    return {
      viewport: { width: innerWidth, height: innerHeight },
      parts: parts.map((el) => ({ name: el.getAttribute('placeholder') ?? el.textContent.trim(), box: box(el), aboveLevels: el.getBoundingClientRect().bottom <= levels.top + 1, inLastRow: el.closest('.frame-last') !== null })),
      orderInList: !!document.querySelector('#vocab-panel .vocab-scroll .vt-orders'),
    };
  });
  assert.equal(found.parts.length, 3, 'the search field is in the bottom band, Words and Phrases before Close');
  assert.ok(found.orderInList, 'the order row stays at the top of the list');
  for (const part of found.parts) {
    assert.ok(part.inLastRow || part.aboveLevels, `${part.name}: before Close or above the level row`);
    // A thumb's base is 34-68 mm away from what it presses easily (tools/thumb-model.mjs); the field is wide, so its
    // middle is checked, and each of Words and Phrases is easy for at least the hand on its side.
    const zones = ['right', 'left'].map((hand) => reachOf(part.box, found.viewport, hand).zone);
    assert.ok(zones.includes('easy') && !zones.includes('stretch'), `${part.name}: in a thumb's easy reach (${zones.join(', ')})`);
  }
  await page.close();
}

export async function aShortWindowKeepsTheTopPartBesideTheList(ctx) {
  const page = await vocabularyWithALongList(ctx, SHORT_LAPTOP);
  const state = await scrolledDown(page);
  assert.ok(state.side, 'the search sits beside the list, not above it');
  assert.ok(state.listHeight >= state.panelHeight * 0.9, `the list has the whole height (${Math.round(state.listHeight)} of ${Math.round(state.panelHeight)} px)`);
  await page.close();
}

export async function theListStillFoldsWithAWordOpenBesideIt(ctx) {
  const page = await vocabularyWithALongList(ctx, { width: 1440, height: 900, mobile: false });
  const row = await page.evaluate(() => window.__e2e.rect(document.querySelector('#vocab-panel .vb-row .vb-row-btn')));
  await page.click(row.x, row.y);
  await page.waitFor(() => document.querySelector('#vocab-panel.side-by-side'), { message: 'the word beside the list' });
  await page.settled({ atLeast: 300 });
  const state = await scrolledDown(page);
  assert.ok(state.searchGone, 'the search field has scrolled away with the list');
  assert.ok(state.listHeight >= state.panelHeight * 0.7, `the list shows in most of the panel (${Math.round(state.listHeight)} of ${Math.round(state.panelHeight)} px)`);
  const word = await page.evaluate(() => {
    const pane = document.querySelector('#vocab-panel > .vt-word').getBoundingClientRect();
    const list = document.querySelector('#vocab-panel .vocab-scroll').getBoundingClientRect();
    // The word's card lies over the list card's edge like the next card of a deck (laptop-layers.css), by 12 px at most.
    return { overlap: pane.left < list.right - 13, height: pane.height };
  });
  assert.equal(word.overlap, false, 'the word covers no more than the edge of the list');
  await page.close();
}

const panelWidth = (page) => page.evaluate(() => Math.round(document.querySelector('#vocab-panel').getBoundingClientRect().width));

/** Press the mouse on the panel's edge, move it by dx in steps, and let go. */
async function dragEdge(page, dx) {
  const { x, y } = await page.evaluate(() => window.__e2e.rect(document.querySelector('#vocab-panel .panel-resizer')));
  await page.mouse('mouseMoved', x, y);
  await page.mouse('mousePressed', x, y, { button: 'left', buttons: 1, clickCount: 1 });
  for (let i = 1; i <= 8; i++) await page.mouse('mouseMoved', x + (dx * i) / 8, y, { button: 'left', buttons: 1 });
  await page.mouse('mouseReleased', x + dx, y, { button: 'left', buttons: 0, clickCount: 1 });
  await page.settled({ atLeast: 300 });
}

/** The title row's parts do not run into each other. */
const titleRowFits = (page) =>
  page.evaluate(() => {
    const title = document.querySelector('#vocab-panel-title');
    const range = document.createRange();
    range.selectNodeContents(title);
    const words = range.getBoundingClientRect();
    const tabs = document.querySelector('#vocab-panel .vt-kind').getBoundingClientRect();
    return words.right <= tabs.left && Math.abs(words.top - tabs.top) < 30;
  });

export async function theTitleAndWordsPhrasesShareOneRowOnAComputer(ctx) {
  const page = await vocabularyWithALongList(ctx, LAPTOP);
  assert.ok(await titleRowFits(page), 'Vocabulary and Words / Phrases sit side by side in one row, apart');
  await page.close();
}

/** Closed with its list scrolled down, Vocabulary leaves as it is: the title does not come back on top of Search and ⋯, which took its place. */
export async function closedScrolledDownTheTitleRowStaysAsItIs(ctx) {
  const page = await vocabularyWithALongList(ctx, LAPTOP);
  await scrolledDown(page);
  const shown = () =>
    page.evaluate(() => ['.frame-title', '.vt-shortcuts'].map((part) => getComputedStyle(document.querySelector(`#vocab-panel .vocab-header ${part}`)).opacity));
  assert.deepEqual(await shown(), ['0', '1'], 'Search and ⋯ stand in the title\'s place');
  await page.clickButton('Close', { within: '#footline' });
  await page.waitFor(() => !document.querySelector('#vocab-panel.open'), { message: 'Vocabulary closed' });
  assert.deepEqual(await shown(), ['0', '1'], 'the same as it leaves');
  await page.close();
}

/** A scroll bar that always shows began beside the title and cut the title row short (Ane, 30 Dec 2026: "no weird empty corners"). */
export async function theScrollBarBeginsUnderTheTitleRow(ctx) {
  const page = await vocabularyWithALongList(ctx, LAPTOP);
  const { panel, titleRow, list } = await page.evaluate(() => {
    const box = (selector) => window.__e2e.rect(document.querySelector(selector));
    return { panel: box('#vocab-panel'), titleRow: box('#vocab-panel .vocab-header'), list: box('#vocab-panel .vocab-scroll') };
  });
  assert.ok(titleRow.width >= panel.width - 2, `the title row is as wide as the panel (${titleRow.width} of ${panel.width} px)`);
  assert.ok(list.top >= titleRow.bottom - 1, `the list begins under the title row (${list.top}, the row ends at ${titleRow.bottom})`);
  await page.close();
}

/**
 * With a word open beside the list (VT10) the panel opens at 48rem, not 60rem (Ane 8 Dec: "uncomfortably wide"), and
 * its edge drags narrower and wider, a width kept apart from the list's alone. The book is never covered. At its
 * narrowest, 42.1875rem (panel-width.ts), the list keeps a phone's width (--phone-width, one width for every column
 * since 14 Dec) and the word's page 18.75rem; at 40rem the word's page was narrower than any phone's.
 */
export async function withAWordOpenThePanelDragsNarrowerAndWider(ctx) {
  const page = await vocabularyWithALongList(ctx, { width: 1440, height: 900, mobile: false });
  const listOnly = await panelWidth(page);
  const row = await page.evaluate(() => window.__e2e.rect(document.querySelector('#vocab-panel .vb-row .vb-row-btn')));
  await page.click(row.x, row.y);
  await page.waitFor(() => document.querySelector('#vocab-panel.side-by-side'), { message: 'the word beside the list' });
  await page.settled({ atLeast: 500 });
  assert.equal(await panelWidth(page), 768, 'the panel opens at 48rem with a word beside the list');
  await dragEdge(page, 200);
  assert.equal(await panelWidth(page), 675, 'the edge drags narrower, down to 42.1875rem');
  assert.ok(await titleRowFits(page), 'the title row still fits at the narrowest');
  const book = await page.waitFor(
    () => {
      const text = window.__e2e.words().filter((w) => window.__e2e.inView(w));
      const panel = document.querySelector('#vocab-panel').getBoundingClientRect();
      const right = Math.max(...text.map((w) => w.getBoundingClientRect().right));
      return right <= panel.left ? { right, left: panel.left } : null;
    },
    { message: 'the book\'s text left of the panel' },
  );
  assert.ok(book.right <= book.left, 'the book is not covered');
  await dragEdge(page, -265);
  assert.equal(await panelWidth(page), 940, 'and wider again');
  // Closing the word gives the list its own width back; opening one again, the width dragged to.
  await page.key('Escape');
  await page.waitFor(() => !document.querySelector('#vocab-panel.side-by-side'), { message: 'the word closed' });
  await page.settled({ atLeast: 300 });
  assert.equal(await panelWidth(page), listOnly, 'the list alone keeps its own width');
  const again = await page.evaluate(() => window.__e2e.rect(document.querySelector('#vocab-panel .vb-row .vb-row-btn')));
  await page.click(again.x, again.y);
  await page.waitFor(() => document.querySelector('#vocab-panel.side-by-side'), { message: 'the word beside the list again' });
  await page.settled({ atLeast: 500 });
  assert.equal(await panelWidth(page), 940, 'the width dragged to with a word open is kept');
  await page.close();
}

/**
 * On a phone held upright the bottom bars slide away while the list scrolls down and come back on a scroll up, as
 * Safari's address bar does (Ane, 9 Dec); the level row and Close never move.
 */
export async function onAPhoneTheBottomBarsFoldWhileScrollingDown(ctx) {
  const page = await vocabularyWithALongList(ctx, PHONE);
  const measure = () =>
    page.evaluate(() => {
      const bars = document.querySelector('#vocab-panel .vt-thumb-bars');
      return { bars: bars.getBoundingClientRect().height, levels: document.querySelector('#vocab-panel .vt-level-row').getBoundingClientRect().top, inert: bars.inert };
    });
  const scrollTo = async (top) => {
    await page.evaluate((t) => {
      const scroller = document.querySelector('#vocab-panel .vocab-scroll');
      scroller.scrollTop = t;
    }, top);
    await page.settled({ atLeast: 500 });
  };
  const shown = await measure();
  assert.ok(shown.bars >= 44, `the search shows at the top of the list (${shown.bars} px)`);
  await scrollTo(400);
  await scrollTo(800);
  const folded = await measure();
  assert.ok(folded.bars < 2, `scrolling down folds them (${folded.bars} px)`);
  assert.ok(folded.inert, 'folded, they cannot be pressed');
  assert.ok(Math.abs(folded.levels - shown.levels) < 1, 'the level row stays put');
  await scrollTo(700);
  const back = await measure();
  assert.ok(Math.abs(back.bars - shown.bars) < 1 && !back.inert, `a scroll up brings them back (${back.bars} px)`);
  await page.close();
}
