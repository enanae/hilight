/**
 * The buttons pressed most while stepping word to word sit where a thumb reaches them without bending into the palm
 * (ergonomics round, 9 Dec 2026, study M2; Ane: "the next and back buttons at the bottom give an awkward hand position
 * if held for long"). On a phone's word panel Next word is a wide, named button in the middle of its row, ‹ at the end
 * away from the holding thumb, Ignore across from it, Close under them; the level a word has, pressed again, moves on, Unknown too; a
 * sideways swipe on the panel's word line steps, unless it starts at the screen's side edge. A laptop's card keeps
 * ‹ Close › in one row. Reach is scored with tools/thumb-model.mjs, the model the round measured the app with.
 */
import assert from 'node:assert/strict';
import { closeSettings, openSettingsAt } from './lib/settings.mjs';
import { reachOf } from '../tools/thumb-model.mjs';

export const knownDefects = {};

const wait = (page, ms) => page.evaluate((t) => new Promise((r) => setTimeout(r, t)), ms);

/** The word panel's line, ‹, Next word and Close, and the word in focus. */
const panel = (page) =>
  page.evaluate(() => {
    const popup = window.__e2e.popup();
    if (!popup) return null;
    const rect = (el) => (el ? window.__e2e.rect(el) : null);
    const box = (el) => (el ? el.getBoundingClientRect().toJSON() : null);
    return {
      line: rect(popup.querySelector('.word-panel-low-row') ?? popup.querySelector('.word-panel-low')),
      back: box(popup.querySelector('[aria-label="Previous word"]')),
      next: box(popup.querySelector('[aria-label="Next word"]')),
      close: box(popup.querySelector('.panel-nav-close')),
      ignore: box(popup.querySelector('.panel-nav .level-band-ignore')),
      ignoreInLevels: popup.querySelector('.level-band .level-band-ignore') !== null,
      nextText: popup.querySelector('[aria-label="Next word"]')?.textContent.trim() ?? null,
      label: window.__e2e.labelOf(popup),
    };
  });

async function openWord(ctx, text, size = undefined, before = null) {
  const page = await ctx.newPage(size);
  await page.goto(ctx.appUrl);
  if (before) {
    await page.evaluate(before);
    await page.reload();
  }
  await page.openBook(ctx.books.spanish);
  const word = await page.wordRect(text, 0, { scroll: true });
  // A click with a mouse changes a word's level (mouse-scheme); a long press opens it, as a tap does on a phone.
  if (page.mobile) await page.click(word.x, word.y);
  else await page.longPress(word.x, word.y);
  await page.waitFor((t) => window.__e2e.labelOf(window.__e2e.popup()) === `Definition of ${t}`, { message: `the panel of ${text}` }, text);
  await wait(page, 400);
  return page;
}

const viewport = { width: 375, height: 812 };
const asBox = (r) => ({ x: r.x, y: r.y, w: r.width, h: r.height });

export async function nextWordIsInEitherThumbsEasyReach(ctx) {
  const page = await openWord(ctx, 'casa');
  const p = await panel(page);
  assert.equal(p.nextText, 'Next word', 'Next word is named');
  for (const hand of ['right', 'left']) {
    const reach = reachOf(asBox(p.next), viewport, hand);
    assert.equal(reach.zone, 'easy', `Next word in the ${hand} thumb's easy sweep (${reach.distanceMm} mm from its base)`);
  }
  assert.ok(p.next.width >= 2 * 88, `Next word is wide (${p.next.width} px)`);
  assert.ok(p.back.width > 44, `‹ is wider than the old 44 px square (${p.back.width} px)`);
  assert.ok(p.back.x < p.next.x, '‹ at the left end for a right hand');
  assert.ok(p.close.top - p.next.bottom >= 16, `a clear gap between Next word and Close (${p.close.top - p.next.bottom} px)`);
  assert.ok(p.close.width > 300, `Close stays wide (${p.close.width} px)`);
  // Ane, 9 Dec: Ignore fills the place across from ‹, out of the level row.
  assert.ok(p.ignore && Math.abs(p.ignore.top - p.next.top) <= 1 && p.ignore.x > p.next.x, 'Ignore beside Next word');
  assert.equal(p.ignoreInLevels, false, 'the level row holds the levels only');
}

export async function theLeftHandPutsBackAtTheRightEndAndKeepsNextWordInPlace(ctx) {
  const page = await openWord(ctx, 'casa');
  const right = await panel(page);
  await page.key('Escape');
  await openSettingsAt(page, 'reading');
  await page.clickButton('Left hand', { within: '.modal' });
  await closeSettings(page);
  const word = await page.wordRect('casa', 0, { scroll: true });
  await page.click(word.x, word.y);
  await page.waitFor(() => window.__e2e.popup() !== null, { message: 'the panel again' });
  await wait(page, 400);
  const left = await panel(page);
  assert.ok(Math.abs(left.next.x - right.next.x) <= 1, `Next word where it was (${right.next.x} → ${left.next.x})`);
  assert.ok(left.back.x > left.next.x, '‹ at the right end, away from the left thumb');
  assert.ok(left.ignore.x < left.next.x, 'Ignore at the left end');
}

export async function unknownPressedOnAnUnknownWordMovesOn(ctx) {
  const page = await openWord(ctx, 'casa');
  const before = (await panel(page)).label;
  await page.clickButton('Unknown', { within: '.hl-popup' });
  await page.waitFor((l) => window.__e2e.labelOf(window.__e2e.popup()) !== l, { message: 'moved on to the next word' }, before);
}

export async function aSidewaysSwipeOnTheLineSteps(ctx) {
  const page = await openWord(ctx, 'casa');
  const { line, label } = await panel(page);
  const swipe = async (fromX, toX) => {
    await page.touch('touchStart', [{ x: fromX, y: line.y }]);
    for (let i = 1; i <= 8; i++) {
      await page.touch('touchMove', [{ x: fromX + ((toX - fromX) * i) / 8, y: line.y }]);
      await wait(page, 16);
    }
    await page.touch('touchEnd', []);
    await wait(page, 500);
  };
  // From the screen's side edge: the phone's own Back on Android, not a step.
  await swipe(372, 200);
  assert.equal((await panel(page)).label, label, 'a swipe from the edge does not step');
  await swipe(300, 120);
  const after = await panel(page);
  assert.notEqual(after.label, label, 'a swipe to the left on the line steps to the next word');
  assert.ok(after.line, 'the panel stays low');
}

export async function aLaptopCardKeepsItsOneRow(ctx) {
  const page = await openWord(ctx, 'casa', { width: 1280, height: 800, mobile: false });
  const p = await panel(page);
  assert.ok(Math.abs(p.back.y - p.close.y) <= 1 && Math.abs(p.next.y - p.close.y) <= 1, '‹ Close › in one row');
  assert.ok(p.back.x < p.close.x && p.close.x < p.next.x, '‹ Close › in that order');
  assert.ok(p.next.width <= 48, `› stays a square (${p.next.width} px)`);
}
