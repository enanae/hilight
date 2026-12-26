/**
 * The gesture schemes on trial (launch plan A9, docs/gestures.md; src/reader/gestures.ts),
 * on a phone with touch: in "Phone style" a hold and a slide along the line selects a
 * phrase and a hold and a slide up opens the ring; in "Tap opens" a tap gives the meaning
 * and a hold opens the ring at once, which lifting in place closes without a change; in
 * "Mixed" the slides are Phone style's and a tap gives the meaning; in "Hold menu" a hold
 * shows the strip of levels above the word at once: up into it chooses a level,
 * along the line selects a phrase, lifting in place gives the meaning.
 */
import assert from 'node:assert/strict';
import { pointsAlong } from './lib/points.mjs';

export const knownDefects = {};

async function openBook(ctx, scheme) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.evaluate((s) => localStorage.setItem('hilight-touch-gestures', s), scheme);
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  return page;
}

/** Hold a finger on (x, y) past the hold time, then move it to each point in turn, then lift. */
async function holdAndSlide(page, from, to) {
  await page.holdFinger(from);
  await page.moveFinger(pointsAlong(from, to, { count: 12 }));
  await page.touch('touchEnd', []);
}

const ringShown = (page) => page.evaluate(() => document.querySelector('.level-ring') !== null);

export async function phonePhoneStyleHoldAndSlideAlongSelectsAPhrase(ctx) {
  const page = await openBook(ctx, 'phone');
  const vivia = await page.wordRect('vivía');
  const una = await page.wordRect('una');
  await holdAndSlide(page, vivia, una);
  await page.waitFor(() => window.__e2e.popupLabel() === 'Phrase: vivía en una', { message: 'the phrase sheet' });
  await page.close();
}

export async function phonePhoneStyleHoldAndSlideUpOpensTheRing(ctx) {
  const page = await openBook(ctx, 'phone');
  const casa = await page.wordRect('casa', 0, { scroll: true });
  await page.holdFinger(casa);
  await page.touch('touchMove', [{ x: casa.x + 2, y: casa.y - 40 }]);
  await page.waitFor(() => document.querySelector('.level-ring') !== null, { message: 'the ring' });
  await page.touch('touchEnd', []);
  await page.close();
}

export async function phoneOldTapOpensChoiceGivesTheMeaningAndChangesNoLevel(ctx) {
  // "tap-opens" is no longer offered: a reader who chose it gets "Tap for definition".
  const page = await openBook(ctx, 'tap-opens');
  const casa = await page.wordRect('casa', 0, { scroll: true });
  await page.click(casa.x, casa.y);
  await page.waitFor(() => window.__e2e.popup() !== null, { message: 'the meaning' });
  assert.deepEqual(await page.evaluate(() => window.__e2e.levelsOf('casa')[0]), '0', 'the tap changed no level');
  await page.close();
}

export async function phoneOldTapOpensChoiceHoldShowsTheRingAndLiftingInPlaceGivesTheMeaning(ctx) {
  const page = await openBook(ctx, 'tap-opens');
  const casa = await page.wordRect('casa', 0, { scroll: true });
  await page.holdFinger(casa);
  assert.ok(await ringShown(page), 'the ring is open while the finger is still down');
  await page.touch('touchEnd', []);
  await page.waitFor(() => document.querySelector('.level-ring') === null, { message: 'lifting closes it' });
  assert.equal(await page.evaluate(() => window.__e2e.levelsOf('casa')[0]), '0', 'no level chosen');
  await page.waitFor(() => window.__e2e.popup() !== null, { message: 'lifting in place opens the meaning' });
  await page.close();
}

export async function phoneMixedTapGivesTheMeaning(ctx) {
  const page = await openBook(ctx, 'mix');
  const casa = await page.wordRect('casa', 0, { scroll: true });
  await page.click(casa.x, casa.y);
  await page.waitFor(() => window.__e2e.popup() !== null, { message: 'the meaning' });
  assert.equal(await page.evaluate(() => window.__e2e.levelsOf('casa')[0]), '0', 'the tap changed no level');
  await page.close();
}

export async function phoneHoldMenuSlideUpChoosesALevel(ctx) {
  const page = await openBook(ctx, 'hold-menu');
  const casa = await page.wordRect('casa', 1, { scroll: true });
  await page.holdFinger(casa);
  assert.ok(await ringShown(page), 'the menu is open while the finger is still down');
  // Straight up, into the middle level: Learning.
  await page.moveFinger(pointsAlong(casa, { x: casa.x, y: casa.y - 70 }, { count: 12 }));
  await page.touch('touchEnd', []);
  await page.waitFor(() => window.__e2e.levelsOf('casa')[0] === '1', { message: 'casa at Learning' });
  await page.close();
}

export async function phoneHoldMenuSlideAlongSelectsAPhrase(ctx) {
  const page = await openBook(ctx, 'hold-menu');
  const vivia = await page.wordRect('vivía');
  const una = await page.wordRect('una');
  await holdAndSlide(page, vivia, una);
  await page.waitFor(() => window.__e2e.popupLabel() === 'Phrase: vivía en una', { message: 'the phrase sheet' });
  assert.equal(await ringShown(page), false, 'the menu closed');
  await page.close();
}

export async function phoneHoldMenuLiftInPlaceGivesTheMeaning(ctx) {
  const page = await openBook(ctx, 'hold-menu');
  const casa = await page.wordRect('casa', 0, { scroll: true });
  await page.holdFinger(casa);
  await page.touch('touchEnd', []);
  await page.waitFor(() => window.__e2e.popup() !== null, { message: 'the meaning' });
  assert.equal(await ringShown(page), false, 'the menu closed');
  assert.equal(await page.evaluate(() => window.__e2e.levelsOf('casa')[0]), '0', 'no level chosen');
  await page.close();
}

export async function phoneHoldMenuTapJustPastAWordOpensIt(ctx) {
  const page = await openBook(ctx, 'hold-menu');
  const casa = await page.wordRect('casa', 1, { scroll: true });
  // One pixel past the word's right edge, in the gap before the next word.
  await page.click(casa.right + 1, casa.y);
  await page.waitFor(() => window.__e2e.popup() !== null && window.__e2e.words().some((w) => w.classList.contains('hl-pressed') && w.textContent === 'casa'), { message: "casa's meaning" });
  assert.equal(await page.evaluate(() => window.__e2e.levelsOf('casa')[0]), '0', 'no level changed');
  await page.close();
}

export async function phoneTodayTapJustPastAWordChangesNothing(ctx) {
  const page = await openBook(ctx, 'ring');
  const casa = await page.wordRect('casa', 0, { scroll: true });
  await page.click(casa.right + 1, casa.y);
  await page.settled({ atLeast: 400 });
  assert.equal(await page.evaluate(() => window.__e2e.popup()), null, 'no meaning');
  assert.equal(await page.evaluate(() => window.__e2e.levelsOf('casa')[0]), '0', 'no level changed');
  await page.close();
}

export async function phoneANewReaderHasTheHoldMenu(ctx) {
  const page = await ctx.newPage({ gestures: null });
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  const casa = await page.wordRect('casa', 1, { scroll: true });
  await page.click(casa.x, casa.y);
  await page.waitFor(() => window.__e2e.popup() !== null, { message: 'a tap gives the meaning' });
  assert.equal(await page.evaluate(() => window.__e2e.levelsOf('casa')[0]), '0', 'the tap changed no level');
  await page.evaluate(() => window.__e2e.popup().querySelector('button[aria-label="Close"], .hl-popup-close')?.click());
  const other = await page.wordRect('agua', 0, { scroll: true });
  await page.holdFinger(other);
  assert.ok(await ringShown(page), 'a hold shows the strip of levels at once');
  const above = await page.evaluate((word) => document.querySelector('.level-ring').getBoundingClientRect().bottom <= word.y - word.height / 2, other);
  assert.ok(above, 'every level is above the word');
  await page.touch('touchEnd', []);
  await page.close();
}

/**
 * A press of 550 ms that the page only gets to when it is over, as on a slow phone: the page is busy when it starts, so
 * the press and its end arrive together.
 */
async function pressABusyPage(send, page, start, end) {
  await page.evaluate(() => {
    const busy = () => {
      const until = performance.now() + 700;
      while (performance.now() < until);
    };
    addEventListener('pointerdown', busy, { capture: true, once: true });
  });
  const started = send(...start);
  await new Promise((done) => setTimeout(done, 550));
  await Promise.all([started, send(...end)]);
}

async function busyPageHoldShowsTheDefinition(ctx, press) {
  // A tap gives a level here, so that a hold taken as a tap shows.
  const page = await openBook(ctx, 'ring');
  const casa = await page.wordRect('casa', 0, { scroll: true });
  await press(page, casa);
  await page.waitFor(() => window.__e2e.popup() !== null, { message: 'the definition' });
  assert.equal(await page.evaluate(() => window.__e2e.levelsOf('casa')[0]), '0', 'the hold changed no level');
  await page.close();
}

export async function laptopHoldOnABusyPageShowsTheDefinition(ctx) {
  await busyPageHoldShowsTheDefinition(ctx, async (page, { x, y }) => {
    await page.mouse('mouseMoved', x, y);
    const button = { button: 'left', clickCount: 1 };
    await pressABusyPage((...event) => page.mouse(...event), page, ['mousePressed', x, y, { ...button, buttons: 1 }], ['mouseReleased', x, y, { ...button, buttons: 0 }]);
  });
}

export async function phoneHoldOnABusyPageShowsTheDefinition(ctx) {
  await busyPageHoldShowsTheDefinition(ctx, (page, { x, y }) => pressABusyPage((...event) => page.touch(...event), page, ['touchStart', [{ x, y }]], ['touchEnd', []]));
}

/**
 * A quick tap that the page only gets to after the time of a hold, as in a long chapter on a slow phone, is still a
 * tap: it marks the word. The first test to find this was large:largeSectionTimings (26 Dec 2026), whose click lifted
 * only once the page had answered, and so was a hold (page.click).
 */
async function busyPageTapMarksTheWord(ctx) {
  const page = await openBook(ctx, 'ring');
  const casa = await page.wordRect('casa', 0, { scroll: true });
  await page.evaluate(() => {
    const LONGER_THAN_A_HOLD_MS = 700;
    const busy = () => {
      const until = performance.now() + LONGER_THAN_A_HOLD_MS;
      while (performance.now() < until);
    };
    addEventListener('pointerdown', busy, { capture: true, once: true });
  });
  await page.click(casa.x, casa.y);
  await page.waitFor(() => window.__e2e.levelsOf('casa')[0] === '1', { message: 'the word marked' });
  assert.equal(await page.evaluate(() => window.__e2e.popup()), null, 'no definition: it was not a hold');
  await page.close();
}

export async function laptopTapOnABusyPageMarksTheWord(ctx) {
  await busyPageTapMarksTheWord(ctx);
}

export async function phoneTapOnABusyPageMarksTheWord(ctx) {
  await busyPageTapMarksTheWord(ctx);
}
