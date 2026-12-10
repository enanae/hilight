/**
 * Fix stories from the first simulated round of user testing, at phone size with touch:
 *
 * - S4: at the end of a chapter, "Mark unknown words in this chapter as known"
 *   asks once with the number of words, marks them, and offers Undo.
 * - S5: on a phone on its side, a word's card shows its levels and close
 *   button without scrolling, and Contents and Vocabulary show five rows.
 * - After a mark the popup moves on at once (Ane, 3 Dec: the pause S12 had
 *   added read as lag), and a second tap marks the word it moved to.
 * - S13: on a laptop, Enter in the Practice dialog presses Start.
 * - S14: on a phone, Vocabulary has a Close at the bottom (its only way to close, Ane 10 Dec), and a swipe down closes Practice.
 */
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';

/** These tests were written for the settings that tests started with before 7 Dec 2026 (a tap changes the level; move-on and the bottom toolbar off), not a new reader's: see newPage in run.mjs. */
export const startsWithOldSettings = true;

export const knownDefects = {};

async function openBook(ctx, options = {}) {
  const page = await ctx.newPage(options);
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  await page.waitFor(() => !window.__e2e.busy() && window.__e2e.words().length > 0, { message: 'the book' });
  return page;
}

/** Tap a button inside the reader's shadow root, scrolled into view first. */
async function tapInBook(page, selector) {
  const rect = await page.waitFor(
    (sel) => {
      const b = window.__e2e.root().querySelector(sel);
      if (!b || b.closest('[hidden]')) return null;
      b.scrollIntoView({ block: 'center' });
      return window.__e2e.rect(b);
    },
    { message: `the button ${selector}` },
    selector,
  );
  await page.settled({ atLeast: 300 });
  const again = await page.evaluate((sel) => window.__e2e.rect(window.__e2e.root().querySelector(sel)), selector);
  await page.click(again?.x ?? rect.x, again?.y ?? rect.y);
}

export async function markRestAtChapterEnd(ctx) {
  const page = await openBook(ctx);
  const before = await page.evaluate(() => window.__e2e.counts());
  assert.ok(before.unknown > 0, 'the chapter starts with unknown words');
  await tapInBook(page, '.hl-mark-rest-btn');
  const question = await page.waitFor(() => window.__e2e.root().querySelector('.hl-mark-rest-question')?.textContent, { message: 'the question' });
  assert.match(question, /^Mark \d+ words? as Known\?$/);
  const asked = Number(question.match(/\d+/)[0]);
  // Nothing changes before the answer.
  assert.equal((await page.evaluate(() => window.__e2e.counts())).unknown, before.unknown);
  if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/s4-question.png`);
  await tapInBook(page, '.hl-mark-rest-yes[data-ready]');
  // Every word it asked about becomes known; names stay unknown, as the app never marks a name on its own (R20 L6).
  await page.waitFor((n) => window.__e2e.counts().unknown === n, { message: 'the words it asked about known' }, before.unknown - asked);
  const left = await page.evaluate(() => [...new Set(window.__e2e.words().filter((s) => s.dataset.level === '0').map((s) => s.textContent))]);
  assert.ok(left.every((w) => /^\p{Lu}/u.test(w)), `only names are left unknown (${left})`);
  // The card says what it did, with its Undo (round A, MA4).
  const said = await page.waitFor(() => window.__e2e.root().querySelector('.hl-mark-rest.placed-message')?.textContent, { message: 'the card says it' });
  // Its Undo names what it takes back (SP1, SP5).
  assert.match(said, /^Marked \d+ words? Known.*Undo \d+ words?$/);
  if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/s4-done.png`);
  // Undo puts them back.
  await tapInBook(page, '.hl-mark-rest-undo');
  await page.waitFor((n) => window.__e2e.counts().unknown === n, { message: 'the words back at unknown' }, before.unknown);
}

const LANDSCAPES = [
  { name: 'iPhone SE', width: 667, height: 375 },
  { name: 'iPhone Pro Max', width: 932, height: 430 },
];

/** Whether the element is wholly inside the window and not cut off by a scrolling ancestor. */
function wholeShown(selector) {
  const el = document.querySelector(selector);
  if (!el) return false;
  const r = el.getBoundingClientRect();
  if (r.width === 0 || r.top < 0 || r.bottom > innerHeight || r.left < 0 || r.right > innerWidth) return false;
  for (let p = el.parentElement; p; p = p.parentElement) {
    if (getComputedStyle(p).overflowY === 'visible') continue;
    const b = p.getBoundingClientRect();
    if (r.top < b.top - 1 || r.bottom > b.bottom + 1) return false;
  }
  return true;
}

export async function landscapeShowsLevelsAndRows(ctx) {
  for (const size of LANDSCAPES) {
    const page = await openBook(ctx, { width: size.width, height: size.height, mobile: true });
    // A word in the middle of the screen: the room above and below it is short.
    const rect = await page.evaluate(() => {
      const mid = innerHeight / 2;
      const word = window.__e2e.words().find((w) => {
        const r = w.getBoundingClientRect();
        return r.top > mid - 30 && r.bottom < mid + 30 && r.left > innerWidth * 0.3 && r.right < innerWidth * 0.7;
      });
      return word ? window.__e2e.rect(word) : null;
    });
    assert.ok(rect, `${size.name}: a word in the middle of the screen`);
    await page.longPress(rect.x, rect.y);
    await page.waitFor(() => document.querySelector('.hl-popup .hl-popup-controls .segmented, .hl-popup .hl-popup-controls button'), { message: 'the card with its levels' });
    await page.settled({ atLeast: 500 });
    if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/s5-card-${size.width}.png`);
    const shown = await page.evaluate((fn) => {
      const whole = new Function(`return (${fn})`)();
      // No level is named on the low panel, as a card beside the text either: the level row shows it (Ane, 10 Dec).
      const named = [...document.querySelectorAll('.hl-popup .level-band-chosen')].some((el) => el.getClientRects().length > 0);
      return { levels: whole('.hl-popup .hl-popup-controls'), close: whole('.hl-popup .panel-nav-close'), word: whole('.hl-popup .word-panel-low-word'), named };
    }, wholeShown.toString());
    assert.deepEqual(shown, { levels: true, close: true, word: true, named: false }, `${size.name}: the word, its levels and the close button show without scrolling, and no level name`);
    // As tall as what it holds (10 Dec): no empty band between the buttons under the word's line and the levels.
    const band = await page.evaluate(() => {
      const p = window.__e2e.popup();
      return Math.round(p.querySelector('.hl-popup-controls').getBoundingClientRect().top - p.querySelector('.word-panel-low-actions').getBoundingClientRect().bottom);
    });
    assert.ok(band <= 16, `${size.name}: the levels follow the buttons above them (${band} px between)`);
    await page.clickButton('Close');

    await page.openPlace('Contents');
    await page.waitFor(() => document.querySelector('#toc-panel.open'), { message: 'contents' });
    await page.settled({ atLeast: 500 });
    // Contents is a low sheet as tall as what it holds (guidelines Group 2, PR 416): a short book's chapters all show
    // whole; a long book's list has room for at least five rows.
    const toc = await page.evaluate(() => {
      const list = document.querySelector('#toc-panel .toc-list').getBoundingClientRect();
      const rows = [...document.querySelectorAll('#toc-panel .toc-link')].map((r) => r.getBoundingClientRect());
      const bottom = Math.min(list.bottom, innerHeight);
      return { all: rows.length, whole: rows.filter((r) => r.top >= list.top - 1 && r.bottom <= bottom + 1).length };
    });
    assert.ok(toc.whole >= Math.min(5, toc.all), `${size.name}: Contents shows ${toc.whole} of ${toc.all} rows whole`);
    await page.clickButton('Close', { within: '#footline' });

    await page.openPlace('Vocabulary');
    // A new reader's words are all not marked yet: listed behind the underlined "Aa" of the level row (R19 Q2, GV1).
    await page.waitFor(() => document.querySelector('.vocab-panel.open .vt-none-marked'), { message: 'the list with no word marked yet' });
    await page.clickButton('Unknown', { within: '#vocab-panel .vt-level-row', partial: true });
    await page.waitFor(() => document.querySelectorAll('.vocab-panel.open .vb-row').length >= 5, { message: 'the word list' });
    await page.settled({ atLeast: 500 });
    const vocabRows = await page.evaluate(() => {
      const items = [...document.querySelectorAll('.vocab-panel.open .vb-row')];
      const list = document.querySelector('.vocab-panel.open .vocab-scroll').getBoundingClientRect();
      const bottom = Math.min(list.bottom, innerHeight);
      return items.filter((i) => {
        const r = i.getBoundingClientRect();
        return r.top >= list.top - 1 && r.bottom <= bottom + 1;
      }).length;
    });
    assert.ok(vocabRows >= 5, `${size.name}: the word list shows ${vocabRows} whole rows`);
    await page.close?.();
  }
}

export async function enterStartsPractice(ctx) {
  const page = await openBook(ctx, { width: 1280, height: 800, mobile: false });
  // A click on a word changes its level on a laptop: one word to Learning.
  const rect = await page.wordRect('casa', 0, { scroll: true });
  await page.click(rect.x, rect.y);
  await page.waitFor(() => window.__e2e.levelsOf('casa')[0] === '1', { message: 'casa at Learning' });
  await page.openPlace('Practice');
  await page.waitFor(() => document.querySelector('.practice-content:is([open], .practice-column) .practice-start'), { message: 'the practice dialog' });
  await page.settled({ atLeast: 200 });
  await page.key('Enter');
  await page.waitFor(() => document.querySelector('.practice-card'), { message: 'the first card after Enter' });
  assert.ok(await page.evaluate(() => document.querySelector('.practice-content:is([open], .practice-column)') !== null), 'the dialog is still open');
}

export async function aMarkMovesOnAtOnce(ctx) {
  const page = await ctx.newPage({ newReaderDefaults: true });
  await page.goto(ctx.appUrl);
  await page.evaluate(() => localStorage.setItem('hilight-fetch-ahead', 'off'));
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  await page.waitFor(() => !window.__e2e.busy() && window.__e2e.words().length > 0, { message: 'the book' });
  const rect = await page.wordRect('vivía', 0, { scroll: true });
  await page.click(rect.x, rect.y);
  await page.waitFor(() => window.__e2e.labelOf(window.__e2e.popup()) === 'Definition of vivía', { message: 'the popup on vivía' });
  // Time from the click on Learning to the first frame drawn with the popup on another word.
  await page.evaluate(() => {
    const timing = (window.__markTiming = { clicked: 0, moved: 0 });
    window.addEventListener('click', () => {
      timing.clicked = performance.now();
      const look = () => {
        if (window.__e2e.labelOf(window.__e2e.popup()) !== 'Definition of vivía') timing.moved = performance.now();
        else requestAnimationFrame(look);
      };
      requestAnimationFrame(look);
    }, { capture: true, once: true });
  });
  const learning = await page.evaluate(() => window.__e2e.rect(window.__e2e.button('Learning', '.hl-popup')));
  await page.click(learning.x, learning.y);
  await page.waitFor(() => window.__markTiming.moved > 0, { message: 'moved on' });
  const lag = await page.evaluate(() => window.__markTiming.moved - window.__markTiming.clicked);
  assert.ok(lag < 100, `the popup moves on in the next frame or so, not after a pause: ${Math.round(lag)} ms`);
  await page.waitFor(() => window.__e2e.levelsOf('vivía')[0] === '1', { message: 'vivía at Learning' });
  // A second tap marks the word now shown.
  const next = await page.evaluate(() => window.__e2e.labelOf(window.__e2e.popup()).replace('Definition of ', ''));
  await page.click(learning.x, learning.y);
  await page.waitFor((w) => window.__e2e.levelsOf(w)[0] === '1', { message: `${next} at Learning` }, next);
}

/**
 * The word card itself never wears the focus ring (Ane, 3 Dec): marking a word with a level button or a number key
 * moves on and focus may land on the card, but only its controls show a ring, and only from the keyboard.
 */
export async function theWordCardWearsNoFocusRing(ctx) {
  const page = await ctx.newPage({ width: 1280, height: 800, mobile: false });
  await page.goto(ctx.appUrl);
  await page.evaluate(() => {
    localStorage.setItem('hilight-fetch-ahead', 'off');
    localStorage.setItem('hilight-word-mode-move-on', 'on');
  });
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  await page.waitFor(() => !window.__e2e.busy() && window.__e2e.words().length > 0, { message: 'the book' });
  await page.startStepping();
  await page.waitFor(() => window.__e2e.popup() && !window.__e2e.popup().classList.contains('hl-popup-sheet'), { message: 'the card' });
  const first = await page.evaluate(() => window.__e2e.labelOf(window.__e2e.popup()));
  const ring = () =>
    page.evaluate(() => {
      const card = window.__e2e.popup();
      const style = getComputedStyle(card);
      return { label: window.__e2e.labelOf(card), outline: style.outlineStyle === 'none' || style.outlineWidth === '0px' ? 'none' : `${style.outlineWidth} ${style.outlineStyle}` };
    });
  const learning = await page.evaluate(() => window.__e2e.rect(window.__e2e.button('Learning', '.hl-popup')));
  await page.click(learning.x, learning.y);
  await page.waitFor((l) => window.__e2e.labelOf(window.__e2e.popup()) !== l, { message: 'moved on after Learning' }, first);
  await page.settled({ atLeast: 300 });
  const afterClick = await ring();
  assert.equal(afterClick.outline, 'none', `no ring around the card after a click on Learning (on ${afterClick.label})`);
  await page.key('2');
  await page.waitFor((l) => window.__e2e.labelOf(window.__e2e.popup()) !== l, { message: 'moved on after the key 2' }, afterClick.label);
  await page.settled({ atLeast: 300 });
  const afterKey = await ring();
  assert.equal(afterKey.outline, 'none', `no ring around the card after the key 2 (on ${afterKey.label})`);
}

/** A finger's swipe from one point to another, a frame at a time. */
async function swipe(page, from, to, steps = 10) {
  await page.touch('touchStart', [from]);
  for (let i = 1; i <= steps; i += 1) {
    await sleep(16);
    await page.touch('touchMove', [{ x: from.x + ((to.x - from.x) * i) / steps, y: from.y + ((to.y - from.y) * i) / steps }]);
  }
  await page.touch('touchEnd', []);
  await sleep(100);
}

/** S14: on a phone, Vocabulary has a Close within a thumb's reach (the footline's, DD2), its only way to close; a swipe down closes Practice. */
export async function closeWithOneThumb(ctx) {
  const page = await openBook(ctx, { width: 390, height: 844, mobile: true });
  await page.openPlace('Vocabulary');
  await page.waitFor(() => document.querySelector('#vocab-panel.open'), { message: 'the vocabulary panel' });
  await page.settled({ atLeast: 400 });
  // With a book open the one Close is the footline's, where ⋯ was (story DD2): the panel has no Close of its own.
  const bottomClose = await page.evaluate(() => {
    const b = document.querySelector('#btn-desk');
    const r = b?.getBoundingClientRect();
    return r && r.height > 0 ? { x: r.right - 30, y: r.top + r.height / 2, top: r.top, label: b.getAttribute('aria-label') } : null;
  });
  assert.equal(await page.evaluate(() => document.querySelectorAll('#vocab-panel .vocab-close-bottom, #vocab-panel .vocab-close-btn').length), 0, 'no second Close in the panel');
  assert.ok(bottomClose && bottomClose.label === 'Close' && bottomClose.top > 844 * 0.75, `the footline's Close is in the lower quarter of the screen (${JSON.stringify(bottomClose)})`);
  await page.click(bottomClose.x, bottomClose.y);
  await page.waitFor(() => !document.querySelector('#vocab-panel.open'), { message: 'the panel closed by the bottom Close' });

  await page.openPlace('Vocabulary');
  await page.waitFor(() => document.querySelector('#vocab-panel.open'), { message: 'the vocabulary panel again' });
  await page.settled({ atLeast: 400 });
  // Only Close closes Vocabulary: a swipe down is taken for a scroll up (Ane, 10 Dec).
  const header = await page.evaluate(() => window.__e2e.rect(document.querySelector('#vocab-panel .vocab-header')));
  await swipe(page, { x: header.x, y: header.y }, { x: header.x + 5, y: header.y + 200 });
  await page.settled({ atLeast: 400 });
  assert.ok(await page.evaluate(() => document.querySelector('#vocab-panel.open') !== null), 'a swipe down leaves Vocabulary open');
  await page.click(bottomClose.x, bottomClose.y);
  await page.waitFor(() => !document.querySelector('#vocab-panel.open'), { message: 'closed by Close again' });

  await page.openPlace('Practice');
  await page.waitFor(() => document.querySelector('.practice-content:is([open], .practice-column)'), { message: 'the practice dialog' });
  await page.settled({ atLeast: 400 });
  const title = await page.evaluate(() => window.__e2e.rect(document.querySelector('.modal[open] .modal-header')));
  // Practice is a whole place too, closed only with its own Close (PR 754, Ane 10 Dec): a swipe down leaves it open.
  await swipe(page, { x: title.x, y: title.y }, { x: title.x, y: title.y + 200 });
  await page.settled({ atLeast: 400 });
  assert.ok(await page.evaluate(() => document.querySelector('.modal[open]') !== null), 'a swipe down leaves Practice open');
  await page.clickButton('Close', { within: '.modal[open]' });
  await page.waitFor(() => !document.querySelector('.modal[open]'), { message: 'practice closed by its Close' });
}
