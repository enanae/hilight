/**
 * A button just pressed, if it is still on screen, stays exactly under the
 * finger or the pointer, so that it can be pressed again without moving
 * (Ane's rule, 2026-12-02): the chapter buttons above and below the text, and
 * the word-by-word card's Previous and Next on a wider screen. Each test
 * presses a button again and again and compares where it is before and after
 * every press. Phone size and desktop size.
 */
import assert from 'node:assert/strict';

const PHONE = {};
const DESKTOP = { width: 1280, height: 800, mobile: false };

export const knownDefects = {};

const settle = (ms = 300) => new Promise((resolve) => setTimeout(resolve, ms));

async function openBook(ctx, path, size) {
  const page = await ctx.newPage(size);
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(path);
  await page.waitFor(() => !window.__e2e.busy() && window.__e2e.root()?.querySelector('.hl-banner:not([hidden])'), { message: 'the chapter buttons' });
  return page;
}

/** The chapter heading on screen's number ("Capítulo 3" → 3). */
const chapterShown = (page) => page.evaluate(() => Number(window.__e2e.root().querySelector('h2')?.textContent.match(/\d+/)?.[0]));

/** Where a chapter button is on screen (rounded to whole pixels), or null when it is hidden. */
const bannerAt = (page, selector) =>
  page.evaluate((sel) => {
    const b = window.__e2e.root().querySelector(`${sel}:not([hidden])`);
    if (!b) return null;
    const r = b.getBoundingClientRect();
    return { x: Math.round(r.left), y: Math.round(r.top), width: Math.round(r.width), height: Math.round(r.height) };
  }, selector);

/**
 * Press the chapter button `times` times without moving: each press goes to
 * chapter `step` further on, and the button is where it was. Returns the
 * chapters reached.
 */
async function pressChapterButton(page, selector, times, step) {
  const reached = [];
  for (let i = 0; i < times; i++) {
    const before = await bannerAt(page, selector);
    assert.ok(before, `${selector} is on screen before press ${i + 1}`);
    const from = await chapterShown(page);
    await page.click(before.x + before.width / 2, before.y + before.height / 2);
    await page.waitFor((n) => !window.__e2e.busy() && Number(window.__e2e.root().querySelector('h2')?.textContent.match(/\d+/)?.[0]) === n, { message: `chapter ${from + step}` }, from + step);
    // Past the reader's hold of a restored place and any late layout.
    await settle();
    reached.push(await chapterShown(page));
    const after = await bannerAt(page, selector);
    // Previous is hidden in the first chapter and Next in the last; their room is kept, so the other button stays.
    if (!after) break;
    assert.ok(Math.abs(after.x - before.x) <= 1 && Math.abs(after.y - before.y) <= 1, `${selector} stays under the finger after press ${i + 1} (${from} → ${from + step}): moved ${after.x - before.x}, ${after.y - before.y}`);
  }
  return reached;
}

async function scrollToEnd(page) {
  await page.evaluate(() => {
    const s = window.__e2e.scroller();
    s.scrollTop = s.scrollHeight;
  });
  await settle();
}

async function chapterButtons(ctx, size) {
  const page = await openBook(ctx, ctx.books.chapters, size);
  assert.equal(await chapterShown(page), 1, 'the book opens at chapter 1');
  // Above the text: Next to the last chapter, through short and long ones; then Previous back to the first.
  assert.deepEqual(await pressChapterButton(page, '.hl-start-next', 5, 1), [2, 3, 4, 5, 6]);
  assert.deepEqual(await pressChapterButton(page, '.hl-start-banner', 5, -1), [5, 4, 3, 2, 1]);
  assert.equal(await page.evaluate(() => window.__e2e.scroller().scrollTop), 0, 'Previous above the text keeps the top of the chapter on screen');
  // Below the text, at the end of the last chapter: Previous back to the first, each time at the chapter's end.
  await pressChapterButton(page, '.hl-start-next', 5, 1);
  await scrollToEnd(page);
  assert.deepEqual(await pressChapterButton(page, '.hl-end-previous', 5, -1), [5, 4, 3, 2, 1]);
  const end = await page.evaluate(() => {
    const s = window.__e2e.scroller();
    return s.scrollHeight - s.clientHeight - s.scrollTop;
  });
  assert.ok(end < 1, `Previous below the text lands at the end of the chapter (${end} px short)`);
}

export async function chapterButtonsStayUnderTheFingerOnAPhone(ctx) {
  await chapterButtons(ctx, PHONE);
}

export async function chapterButtonsStayUnderThePointerOnADesktop(ctx) {
  await chapterButtons(ctx, DESKTOP);
}

/**
 * Next below the text opens the next chapter at its start, to be read from
 * there: the button is then off screen, except under a chapter shorter than
 * the screen, where the row stands at the screen's bottom edge, where it was.
 */
export async function nextBelowTheTextOpensAtTheStartAndKeepsTheRowUnderAShortChapter(ctx) {
  const page = await openBook(ctx, ctx.books.chapters, PHONE);
  await scrollToEnd(page);
  const before = await bannerAt(page, '.hl-end-banner');
  await page.click(before.x + before.width / 2, before.y + before.height / 2);
  await page.waitFor(() => !window.__e2e.busy() && window.__e2e.root().querySelector('h2')?.textContent.includes('2'), { message: 'chapter 2' });
  await settle();
  assert.equal(await page.evaluate(() => window.__e2e.scroller().scrollTop), 0, 'chapter 2 opens at its start');
  const range = await page.evaluate(() => window.__e2e.scroller().scrollHeight - window.__e2e.scroller().clientHeight);
  assert.equal(range, 0, 'chapter 2 is shorter than the screen (the fixture)');
  const after = await bannerAt(page, '.hl-end-banner');
  assert.ok(Math.abs(after.y - before.y) <= 1, `the row below a short chapter stays at the screen's bottom edge: moved ${after.y - before.y}`);
}

/** The word in focus and the card: whether the card covers the word, and whether the word is on screen. */
const cardAndWord = (page) =>
  page.evaluate(() => {
    const span = window.__e2e.root().querySelector('.hl-word.hl-pressed');
    const card = window.__e2e.popup()?.getBoundingClientRect();
    const box = window.__e2e.scroller().getBoundingClientRect();
    const word = span?.getBoundingClientRect();
    if (!word || !card) return null;
    return {
      index: window.__e2e.words().indexOf(span),
      covered: word.left < card.right && card.left < word.right && word.top < card.bottom && card.top < word.bottom,
      onScreen: word.top >= box.top && word.bottom <= box.bottom,
    };
  });

/**
 * On a wider screen the word-by-word card keeps its place when its Previous,
 * Next or a level that moves on is pressed: the page scrolls the next word
 * onto the line of the last one instead, never under the card.
 */
export async function wordByWordCardKeepsItsButtonsUnderThePointer(ctx) {
  const page = await openBook(ctx, ctx.books.spanish, { width: 1000, height: 640, mobile: false });
  await page.clickButton('Word by word', { within: '.reader-toolbar' });
  await page.waitFor(() => window.__e2e.popup() && !window.__e2e.popup().classList.contains('hl-popup-sheet'), { message: 'the card' });
  await settle(500);
  const press = async (name, within) => {
    const before = await page.buttonCenter(name, { within, partial: true });
    assert.ok(before, `${name} in the card`);
    const from = await cardAndWord(page);
    await page.click(before.x, before.y);
    await page.waitFor((i) => {
      const span = window.__e2e.root().querySelector('.hl-word.hl-pressed');
      return span && window.__e2e.words().indexOf(span) !== i && window.__e2e.popup();
    }, { message: `${name} moved on from word ${from.index}` }, from.index);
    await settle(400);
    const after = await page.buttonCenter(name, { within, partial: true });
    const now = await cardAndWord(page);
    return { moved: { x: after.x - before.x, y: after.y - before.y }, now };
  };
  const problems = [];
  for (let i = 0; i < 25; i++) {
    const { moved, now } = await press('Next', '.hl-popup-moves');
    if (moved.x !== 0 || moved.y !== 0) problems.push(`Next ${i + 1} moved ${moved.x}, ${moved.y}`);
    if (now.covered || !now.onScreen) problems.push(`Next ${i + 1}: word ${now.index} ${now.covered ? 'under the card' : 'off screen'}`);
  }
  for (let i = 0; i < 10; i++) {
    const { moved, now } = await press('Previous', '.hl-popup-moves');
    if (moved.x !== 0 || moved.y !== 0) problems.push(`Previous ${i + 1} moved ${moved.x}, ${moved.y}`);
    if (now.covered || !now.onScreen) problems.push(`Previous ${i + 1}: word ${now.index} ${now.covered ? 'under the card' : 'off screen'}`);
  }
  assert.deepEqual(problems, [], 'Previous and Next stay under the pointer, and the word stays clear of the card');
}

/**
 * Wider than a phone, Contents and Vocab open their panel below the toolbar,
 * which keeps its place: a second press, without moving, closes the panel.
 * Beside the text (from 1100 px) and over it (600 to 1100 px).
 */
async function panelTogglesStay(ctx, size) {
  const page = await openBook(ctx, ctx.books.spanish, size);
  for (const [name, panel] of [['Contents', '#toc-panel'], ['Vocab', '#vocab-panel']]) {
    const before = await page.buttonCenter(name, { within: '.reader-toolbar' });
    assert.ok(before, `${name} in the toolbar`);
    await page.click(before.x, before.y);
    await page.waitFor((sel) => document.querySelector(`${sel}.open`), { message: `${name} opens its panel` }, panel);
    await settle(500);
    const after = await page.buttonCenter(name, { within: '.reader-toolbar' });
    assert.deepEqual(after && { x: Math.round(after.x), y: Math.round(after.y) }, { x: Math.round(before.x), y: Math.round(before.y) }, `${name} stays under the pointer with its panel open`);
    const hit = await page.evaluate((x, y, n) => document.elementFromPoint(x, y)?.closest('button') === window.__e2e.button(n, document.querySelector('.reader-toolbar')), before.x, before.y, name);
    assert.ok(hit, `the panel leaves ${name} uncovered`);
    await page.click(before.x, before.y);
    await page.waitFor((sel) => !document.querySelector(`${sel}.open`), { message: `a second press of ${name} closes its panel` }, panel);
    await settle(500);
  }
}

export async function panelTogglesStayUnderThePointerBesideTheText(ctx) {
  await panelTogglesStay(ctx, DESKTOP);
}

export async function panelTogglesStayUnderThePointerOverTheText(ctx) {
  await panelTogglesStay(ctx, { width: 900, height: 700, mobile: false });
}
