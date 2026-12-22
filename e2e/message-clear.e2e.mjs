/**
 * A mark shows no message (Ane, 9 Dec: "why do i still get notifs of the mark i put on a word"). Ane, 7 Dec: pressing
 * Learning gave a message that covered the word being read; with no message after a mark, nothing stands between the
 * open word and the panel. A message for something bigger (many words marked at once) still gives way as the reader
 * reads on.
 */
import assert from 'node:assert/strict';
import { openFullReader } from './lib/full-reader.mjs';

export const knownDefects = {};

const settle = (page, ms = 400) => page.settled({ atLeast: ms });

/** The open word (its selection), the message line and the panel, as boxes; null for what is not there. */
const boxes = (page) =>
  page.evaluate(() => {
    const popup = window.__e2e.popup();
    const word = window.__e2e.root()?.querySelector('.hl-pressed');
    const line = popup?.querySelector('.panel-message-line');
    const rect = (el) => (el ? window.__e2e.rect(el) : null);
    return { word: rect(word), text: word?.textContent ?? null, line: rect(line), panel: rect(popup) };
  });

/** A phone with the Spanish book and a word's panel open. */
async function openAWord(ctx, { moveOn }) {
  const page = await ctx.newPage();
  // A reader who switched "Go to the next word after marking" off: the word stays open after the mark.
  if (!moveOn) await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: `localStorage.setItem('hilight-word-mode-move-on', 'off')` });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await settle(page, 300);
  const word = await page.wordRect('casa', 0, { scroll: true });
  await page.longPress(word.x, word.y);
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.level-band'), { message: 'the word panel' });
  await settle(page);
  return page;
}

/** Open instead a word whose line sits just above the panel, where the message line will stand. */
async function bringTheWordDownToThePanel(page) {
  const target = await page.evaluate(() => {
    const top = window.__e2e.popup().getBoundingClientRect().top;
    const word = window.__e2e.words().find((s) => {
      const r = s.getBoundingClientRect();
      return /^\p{L}{3,}$/u.test(s.textContent) && r.bottom <= top - 2 && r.bottom > top - 44;
    });
    return word ? window.__e2e.rect(word) : null;
  });
  assert.ok(target, 'a word on the line just above the panel');
  await page.longPress(target.x, target.y);
  await settle(page);
  const before = await boxes(page);
  assert.ok(before.word && before.panel, 'the word is open');
  assert.ok(before.word.bottom <= before.panel.top && before.word.bottom > before.panel.top - 44, `the word sits just above the panel (word ${before.word.bottom}, panel ${before.panel.top})`);
  return before;
}

/** Press Learning; the word takes it, and no message line comes, over the panel or on the page. */
async function markLearning(page) {
  const word = await page.evaluate(() => window.__e2e.root()?.querySelector('.hl-pressed')?.dataset.word);
  await page.clickButton('Learning', { within: '.hl-popup .level-band', partial: true });
  await page.waitFor((w) => window.__e2e.levelsOf(w).includes('1'), { message: 'the word is Learning' }, word);
  await settle(page, 600);
  assert.equal(await page.evaluate(() => [...document.querySelectorAll('.message-line')].filter((el) => window.__e2e.visible(el)).length), 0, 'no message after a mark');
}

/** Ane's screenshot: after a mark the panel moves on to the next word, and the message line covered it. */
export async function theNextWordIsNotUnderTheMessageLine(ctx) {
  const page = await openAWord(ctx, { moveOn: true });
  await bringTheWordDownToThePanel(page);
  await markLearning(page);
  const after = await boxes(page);
  assert.ok(after.word, 'a word is open after the mark');
  if (process.env.MESSAGE_SHOTS) await page.screenshot(`${process.env.MESSAGE_SHOTS}/phone-move-on.png`);
  assert.ok(after.word.bottom <= after.panel.top, `"${after.text}" (bottom ${after.word.bottom}) shows above the panel (top ${after.panel.top})`);
  assert.ok(after.word.top >= 0, 'and not above the screen');
  await page.close();
}

/** With move-on off, the marked word itself stays open and must stay in sight above the message line. */
export async function theMarkedWordIsNotUnderTheMessageLine(ctx) {
  const page = await openAWord(ctx, { moveOn: false });
  const before = await bringTheWordDownToThePanel(page);
  await markLearning(page);
  const after = await boxes(page);
  if (process.env.MESSAGE_SHOTS) await page.screenshot(`${process.env.MESSAGE_SHOTS}/phone-stay.png`);
  assert.equal(after.text, before.text, 'the same word stays open');
  assert.ok(after.word.bottom <= after.panel.top, `"${after.text}" (bottom ${after.word.bottom}) shows above the panel (top ${after.panel.top})`);
  // With no message to make room for, the text does not move.
  assert.ok(Math.abs(before.word.top - after.word.top) <= 2, `the text stayed put (moved ${before.word.top - after.word.top} px)`);
  await page.close();
}

/** On a laptop the message line stands over the card or column it is about: the open word stays clear of it too. */
export async function onALaptopTheWordIsNotUnderTheMessageLine(ctx) {
  const page = await ctx.newPage({ width: 1280, height: 800, mobile: false });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await settle(page, 300);
  const word = await page.wordRect('casa', 0, { scroll: true });
  // A right click opens the panel on a laptop (a plain click marks the word).
  await page.rightClick(word.x, word.y);
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.level-band'), { message: 'the word panel' });
  await settle(page);
  await markLearning(page);
  const after = await boxes(page);
  if (process.env.MESSAGE_SHOTS) await page.screenshot(`${process.env.MESSAGE_SHOTS}/laptop.png`);
  const overlaps = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
  assert.ok(!overlaps(after.word, after.panel), `"${after.text}" is not under the panel`);
  await page.close();
}

/**
 * A level set on one word shows no message (Ane, 9 Dec): the level button shows it chosen and the word wears its
 * mark; another level changes it.
 */
export async function phoneAMarkShowsNoMessage(ctx) {
  const page = await openAWord(ctx, { moveOn: false });
  await markLearning(page);
  const chosen = await page.evaluate(() => window.__e2e.popup()?.querySelector('.level-band button[aria-pressed="true"]')?.getAttribute('aria-label'));
  assert.equal(chosen, 'Learning', 'the panel shows Learning chosen');
  await page.close();
}

/**
 * Motion round 9 (edge cases of PR 515): a message on the page's line gives way once the reader reads on by half a
 * screen, so on a phone held sideways it does not cover the lines being read until the next press, and an offer
 * waiting behind it gets the line.
 */
export async function sidewaysPhoneMessageGivesWayWhenTheReaderReadsOn(ctx) {
  const page = await ctx.newPage({ width: 740, height: 360 });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await settle(page, 300);
  // Mark known (the K key) says "… and N more: Known" on the page's line.
  await page.key('k');
  await page.waitFor(() => document.querySelector('.slip-area')?.children.length > 0, { message: 'a message on the line' });
  // The reader's own wheel: a move the app makes is not reading on (11 Dec).
  const mid = await page.evaluate(() => window.__e2e.rect(document.querySelector('.epub-scroller')));
  const wheel = (dy) => page.session.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: mid.x, y: mid.y, deltaX: 0, deltaY: dy });
  await wheel(20);
  await settle(page, 200);
  assert.ok(await page.evaluate(() => document.querySelector('.slip-area').children.length > 0), 'a small scroll is reading: the message stays');
  for (let i = 0; i < 4; i++) {
    await wheel(80);
    await settle(page, 60);
  }
  await page.waitFor(() => document.querySelector('.slip-area').children.length === 0, { message: 'reading on by half a screen puts the message away' });
  await page.close();
}

/**
 * A move the app makes itself is not reading on (11 Dec): word by word back into the previous chapter, the book jumps
 * to that chapter's last word, and the "Moved to …" notice went within a quarter second. It stays now.
 */
export async function aStepIntoThePreviousChapterKeepsItsNotice(ctx) {
  // The full-size book: the chapter before is long, so the jump to its last word is many screens.
  const page = await openFullReader(ctx, { width: 375, height: 812, mobile: true });
  await page.setReducedMotion(false);
  await page.evaluate(() => (window.__e2e.scroller().scrollTop = 0));
  await settle(page, 500);
  // The chapter's first word, then word by word back over the chapter's start.
  const first = await page.evaluate(async () => {
    const span = window.__e2e.words().find((w) => w.dataset.name === undefined && w.dataset.grammar === undefined);
    await window.__e2e.reach(span);
    span.scrollIntoView({ block: 'center' });
    return { text: span.textContent, nth: window.__e2e.words(span.textContent).indexOf(span) };
  });
  await settle(page, 300);
  const at = await page.wordRect(first.text, first.nth);
  await page.longPress(at.x, at.y);
  await page.waitFor(() => window.__e2e.popup(), { message: 'the first word open' });
  // At once, as a reader does: the long press just ended, and a press is not scrolling (11 Dec, second report: within
  // the moment after a finger left the screen, the app's jump still counted as the reader's).
  await page.key('p');
  await page.key('p');
  await page.waitFor(() => /Moved to/.test(document.querySelector('.notice-toast')?.textContent ?? ''), { timeout: 5000, message: 'the "Moved to" notice' });
  // Sampled through the jump and the scroll that brings the word into view after it.
  for (let i = 0; i < 10; i++) {
    await page.evaluate(() => new Promise((r) => setTimeout(r, 150)));
    assert.match(await page.evaluate(() => document.querySelector('.notice-toast')?.textContent ?? '(gone)'), /Moved to/, `the notice is still there ${(i + 1) * 150} ms after it came`);
  }
  await page.close();
}
