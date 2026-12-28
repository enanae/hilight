/**
 * R19 Q4: "Words I read past become Known", off by default. With it on, a page turn marks the words that went off the
 * top of the screen (never given a level, not opened) Known, with one Undo; with it off nothing changes.
 */
import assert from 'node:assert/strict';
import { scrollBy, scrollerShown } from './lib/full-reader.mjs';
import { openSettingsAt } from './lib/settings.mjs';


async function readerWith(ctx, on) {
  const page = await ctx.newPage({ width: 1000, height: 700, mobile: false });
  await page.goto(ctx.appUrl);
  if (on) {
    await page.evaluate(() => localStorage.setItem('hilight-read-past-known', 'on'));
    await page.reload();
  }
  await page.openBook(ctx.books.spanish);
  await page.settled({ atLeast: 900 });
  return page;
}

/** The unknown words fully on the first screen, then a page turn; their levels after it settles. */
async function turnOnce(page) {
  const first = await page.evaluate(() => {
    const h = window.__e2e;
    const box = h.scroller().getBoundingClientRect();
    return h
      .words()
      .filter((s) => { const r = s.getBoundingClientRect(); return r.top >= box.top && r.bottom <= box.top + box.height * 0.6; })
      .filter((s) => (s.dataset.level ?? '0') === '0' && s.dataset.name === undefined && s.dataset.grammar === undefined && s.dataset.skip === undefined)
      // A word with a capital may be a name, which is never marked on its own (R20 L12): only the others are sure.
      .filter((s) => !/^\p{Lu}/u.test(s.textContent))
      .map((s) => s.dataset.word);
  });
  assert.ok(first.length >= 5, `unknown words on the first screen (${first.length})`);
  const before = await page.evaluate(() => window.__e2e.scroller().scrollTop);
  await page.key(' ');
  await page.waitFor((b) => window.__e2e.scroller().scrollTop > b + 100, { message: 'the page turned' }, before);
  await page.settled({ atLeast: 1500 });
  return first;
}

export async function readingPastMarksWordsKnownWithOneUndo(ctx) {
  const page = await readerWith(ctx, true);
  const words = await turnOnce(page);
  const toast = await page.waitFor(() => document.querySelector('.undo-toast .message-line-text')?.textContent ?? null, { message: 'an Undo for the page' });
  // The first word and a count (R21 design A), and "See N" opens the list, with "Undo all N" under it.
  const match = /^(?:Aa)?\S+ and (\d+) more: Known$/.exec(toast);
  assert.ok(match, toast);
  const levels = await page.evaluate((ws) => ws.map((w) => window.__e2e.levelsOf(w)[0]), words);
  assert.ok(levels.every((l) => l === '2'), `the words read past are Known (${levels.join(',')})`);
  const count = Number(match[1]) + 1;
  await page.clickButton(`See ${count}`, { within: '.undo-toast' });
  await page.clickButton(`Undo all ${count}`, { within: '.changed-list' });
  await page.waitFor((ws) => ws.every((w) => (window.__e2e.levelsOf(w)[0] ?? '0') === '0'), { message: 'Undo gave the words back' }, words);
}

export async function offByDefaultNothingChanges(ctx) {
  const page = await readerWith(ctx, false);
  const words = await turnOnce(page);
  const levels = await page.evaluate((ws) => ws.map((w) => window.__e2e.levelsOf(w)[0] ?? '0'), words);
  assert.ok(levels.every((l) => l === '0'), `nothing marked (${levels.join(',')})`);
  assert.equal(await page.evaluate(() => document.querySelector('.undo-toast') !== null), false, 'no Undo');
}

/** The unknown words (not names) fully in the top `share` of the screen. */
const unknownNearTop = (page, share) =>
  page.evaluate((sh) => {
    const h = window.__e2e;
    const box = h.scroller().getBoundingClientRect();
    return h
      .words()
      .filter((s) => { const r = s.getBoundingClientRect(); return r.top >= box.top && r.bottom <= box.top + box.height * sh; })
      .filter((s) => (s.dataset.level ?? '0') === '0' && s.dataset.name === undefined && s.dataset.grammar === undefined && s.dataset.skip === undefined)
      .filter((s) => !/^\p{Lu}/u.test(s.textContent))
      .map((s) => s.dataset.word);
  }, share);

const levelsOf = (page, words) => page.evaluate((ws) => ws.map((w) => window.__e2e.levelsOf(w)[0] ?? '0'), words);

/** R21 design A (rosa-6): the page moved by the app (the panel making room, a word kept under the finger) marks nothing; the next turn does. */
export async function onlyTheReadersTurnMarks(ctx) {
  const page = await readerWith(ctx, true);
  const top = await unknownNearTop(page, 0.3);
  assert.ok(top.length >= 2, `unknown words at the top (${top.length})`);
  // The app moves the page up, with no gesture of the reader's: the top line goes off the screen.
  await page.evaluate(() => {
    const s = window.__e2e.scroller();
    s.scrollTop += s.clientHeight * 0.45;
  });
  await page.settled({ atLeast: 1500 });
  assert.equal(await page.evaluate(() => document.querySelector('.undo-toast') !== null), false, 'nothing said');
  assert.ok((await levelsOf(page, top)).every((l) => l === '0'), 'nothing marked before the turn');
  // The reader turns the page: now the words read past are marked, those the app moved off the top too.
  const before = await page.evaluate(() => window.__e2e.scroller().scrollTop);
  await page.key(' ');
  await page.waitFor((b) => window.__e2e.scroller().scrollTop > b + 100, { message: 'the page turned' }, before);
  await page.settled({ atLeast: 1500 });
  const after = await levelsOf(page, top);
  assert.ok(after.every((l) => l === '2'), `marked at the turn (${after.join(',')})`);
}

/** Scrolling Settings turns no page: the words the app moved off the top wait (25 Dec 2026: "ich and 5 more: Known" came up in Settings). */
export async function scrollingSettingsMarksNothing(ctx) {
  const page = await readerWith(ctx, true);
  const top = await unknownNearTop(page, 0.3);
  assert.ok(top.length >= 2, `unknown words at the top (${top.length})`);
  await page.evaluate(() => {
    const s = window.__e2e.scroller();
    s.scrollTop += s.clientHeight * 0.45;
  });
  await page.settled({ atLeast: 1500 });
  await openSettingsAt(page, 'practice');
  await scrollBy(page, await scrollerShown(page, '.modal'), 200);
  await page.settled({ atLeast: 1500 });
  assert.ok((await levelsOf(page, top)).every((l) => l === '0'), 'no word marked by scrolling Settings');
}

/** R21 design A (rosa-11): a word the panel stepped to on its own is marked like any other at the turn. */
export async function aWordThePanelSteppedToIsMarkedLikeAnyOther(ctx) {
  const page = await readerWith(ctx, true);
  await page.startStepping();
  const focused = () => window.__e2e.popup() && window.__e2e.root().querySelector('.hl-pressed')?.dataset.word;
  const first = await page.waitFor(focused, { message: 'the panel on the first word' });
  await page.key('ArrowRight');
  const word = await page.waitFor(
    (f) => {
      const now = window.__e2e.popup() && window.__e2e.root().querySelector('.hl-pressed')?.dataset.word;
      return now && now !== f ? now : null;
    },
    { message: 'the panel stepped on' },
    first,
  );
  assert.equal((await levelsOf(page, [word]))[0], '0', 'the word stepped to has no level');
  await page.key('Escape');
  await page.settled({ atLeast: 300 });
  await turnOnce(page);
  assert.equal((await levelsOf(page, [word]))[0], '2', `${word}, only shown by the panel, is marked at the turn`);
}
