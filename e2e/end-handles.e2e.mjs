/**
 * The handles on the text (src/phrases/end-handles.ts, src/app/end-handles.ts;
 * launch plan B5 and B10): a word's popup and a phrase's sheet show a handle
 * at each end of the word or the phrase; dragging one past the next word turns
 * the word's popup into the phrase's sheet, and dragging back to one word
 * turns it into the word's popup again. A press on a handle is the handle's:
 * it neither closes the popup nor reaches the word under it. Phone size with
 * touch unless a test says desktop.
 */
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';

const DESKTOP = { width: 1280, height: 800, mobile: false };
/** A folder to write screenshots into, when set. */
const SHOTS = process.env.HANDLE_SHOTS ?? '';

/** These tests were written for the settings that tests started with before 7 Dec 2026 (a tap changes the level; move-on and the bottom toolbar off), not a new reader's: see newPage in run.mjs. */
export const startsWithOldSettings = true;

export const knownDefects = {};

async function openBook(ctx, size = {}) {
  const page = await ctx.newPage(size);
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  return page;
}

/** The centres of the first `count` words of the paragraph that starts with "Marta", and the handles' knobs. */
async function layout(page, count = 4) {
  return page.evaluate((n) => {
    const h = window.__e2e;
    const words = h.words();
    const first = words.findIndex((s) => h.inView(s) && s.textContent === 'Marta');
    const knobs = [...h.root().querySelectorAll('.hl-end-handle')].map((handle) => {
      const end = handle.classList.contains('hl-end-handle-start') ? 'start' : 'end';
      const dot = h.rect(handle.querySelector('.hl-end-handle-knob'));
      return { end, dot, bar: h.rect(handle) };
    });
    return { words: words.slice(first, first + n).map((s) => ({ ...h.rect(s), text: s.textContent })), knobs };
  }, count);
}

const knob = (shown, end) => shown.knobs.find((k) => k.end === end);

/** The popup's accessible name: "Definition of …" or "Phrase: …". */
const popupLabel = (page) => page.evaluate(() => window.__e2e.popupLabel());

/** A finger put down on the knob, moved in steps until the handle's bar is over the word `to`, lifted there. */
async function dragKnob(page, knob, to, steps = 12) {
  const from = knob.dot;
  const dx = to.x - knob.bar.x;
  const dy = 0;
  await page.touch('touchStart', [{ x: from.x, y: from.y }]);
  for (let i = 1; i <= steps; i++) {
    await sleep(16);
    await page.touch('touchMove', [{ x: from.x + (dx * i) / steps, y: from.y + (dy * i) / steps }]);
  }
  await sleep(16);
  await page.touch('touchEnd', []);
  await sleep(120);
}

/** The same with the mouse. */
async function mouseDragKnob(page, knob, to, steps = 12) {
  const from = knob.dot;
  const dx = to.x - knob.bar.x;
  const dy = 0;
  await page.mouse('mouseMoved', from.x, from.y);
  await page.mouse('mousePressed', from.x, from.y, { button: 'left', buttons: 1, clickCount: 1 });
  for (let i = 1; i <= steps; i++) {
    await sleep(16);
    await page.mouse('mouseMoved', from.x + (dx * i) / steps, from.y + (dy * i) / steps, { button: 'left', buttons: 1 });
  }
  await page.mouse('mouseReleased', from.x + dx, from.y + dy, { button: 'left', buttons: 0, clickCount: 1 });
  await sleep(120);
}

async function openWord(page, word) {
  await page.longPress(word.x, word.y);
  await page.waitFor(() => window.__e2e.popupLabel()?.startsWith('Definition of '), { message: "the word's popup" });
}

export async function aWordsPopupHasAHandleAtEachEnd(ctx) {
  const page = await openBook(ctx);
  const { words } = await layout(page);
  await openWord(page, words[0]);
  const shown = await page.waitFor(
    async () => {
      const knobs = window.__e2e.root().querySelectorAll('.hl-end-handle');
      return knobs.length === 2 ? true : null;
    },
    { message: 'two handles' },
  );
  assert.ok(shown);
  const { knobs } = await layout(page);
  const start = knob({ knobs }, 'start');
  const end = knob({ knobs }, 'end');
  assert.ok(start.bar.x < words[0].x && end.bar.x > words[0].x, 'the handles stand at the two sides of the word');
  assert.ok(start.dot.y < words[0].top && end.dot.y > words[0].bottom, 'the start knob is above the line, the end knob below it');
  if (SHOTS) await page.screenshot(`${SHOTS}/word-phone.png`);
  // Nothing is drawn (Ane, 7 Dec 2026: no ink bars or dots on the selection): the handles only mark where the ends are.
  const drawn = await page.evaluate(() =>
    [...window.__e2e.root().querySelectorAll('.hl-end-handle')].map((h) => ({
      visible: getComputedStyle(h).visibility !== 'hidden',
      bar: getComputedStyle(h, '::before').content,
      dot: getComputedStyle(h.querySelector('.hl-end-handle-knob'), '::after').content,
    })),
  );
  const none = { visible: false, bar: 'none', dot: 'none' };
  assert.deepEqual(drawn, [none, none], 'no handle draws a bar or a dot');
}

/** With nothing drawn, the reader grabs the end of the fill itself: a mouse press beside the word, halfway down its line, takes the end. */
export async function theEndOfTheFillTakesAPressWithNoDotDrawn(ctx) {
  const page = await openBook(ctx, DESKTOP);
  const { words } = await layout(page);
  await page.longPress(words[0].x, words[0].y);
  await page.waitFor(() => window.__e2e.popupLabel()?.startsWith('Definition of '), { message: "the word's popup" });
  const end = knob(await layout(page), 'end');
  // The bar's middle: just past the word, on its line, more than a knob's reach from the knob below it.
  const from = { x: end.bar.x + 1, y: words[0].y };
  assert.ok(Math.hypot(from.x - end.dot.x, from.y - end.dot.y) > 12, 'the press is away from the knob');
  await mouseDragKnob(page, { dot: from, bar: end.bar }, words[2]);
  await page.waitFor(() => window.__e2e.popupLabel() === 'Phrase: Marta vivía en', { message: 'the phrase sheet' });
}

export async function draggingTheEndPastTheNextWordsMakesAPhrase(ctx) {
  const page = await openBook(ctx);
  const { words } = await layout(page);
  await openWord(page, words[0]);
  const end = knob(await layout(page), 'end');
  // Over "vivía" and onto "en": the bar picks the word, the finger stays below the line.
  await dragKnob(page, end, words[2]);
  await page.waitFor(() => window.__e2e.popupLabel()?.startsWith('Phrase: '), { message: 'the phrase sheet' });
  assert.equal(await popupLabel(page), 'Phrase: Marta vivía en');
  if (SHOTS) await page.screenshot(`${SHOTS}/grown-phrase.png`);
  // The handles moved to the phrase's ends.
  const after = await layout(page);
  assert.ok(knob(after, 'end').bar.x > words[2].x, 'the end handle is after "en"');
  assert.ok(knob(after, 'start').bar.x < words[0].x, 'the start handle stayed before "Marta"');
}

export async function draggingBackToOneWordGivesItsPopupAgain(ctx) {
  const page = await openBook(ctx);
  const { words } = await layout(page);
  await openWord(page, words[0]);
  await dragKnob(page, knob(await layout(page), 'end'), words[1]);
  await page.waitFor(() => window.__e2e.popupLabel() === 'Phrase: Marta vivía', { message: 'the phrase of two words' });
  // Back over "vivía" onto "Marta".
  await dragKnob(page, knob(await layout(page), 'end'), words[0]);
  await page.waitFor(() => window.__e2e.popupLabel()?.startsWith('Definition of '), { message: "the word's popup again" });
  assert.match(await popupLabel(page), /Definition of Marta/);
  assert.equal(await page.evaluate(() => window.__e2e.root().querySelectorAll('.hl-phrase').length), 0, 'no phrase is marked');
  assert.equal(await page.evaluate(() => window.__e2e.root().querySelectorAll('.hl-end-handle').length), 2, 'the word has its handles');
}

export async function draggingAPhrasesStartMovesOnlyTheStart(ctx) {
  const page = await openBook(ctx);
  const { words } = await layout(page);
  await openWord(page, words[0]);
  await dragKnob(page, knob(await layout(page), 'end'), words[3]);
  await page.waitFor(() => window.__e2e.popupLabel() === 'Phrase: Marta vivía en una', { message: 'the phrase of four words' });
  await dragKnob(page, knob(await layout(page), 'start'), words[1]);
  await page.waitFor(() => window.__e2e.popupLabel() === 'Phrase: vivía en una', { message: 'the phrase without its first word' });
}

/** A finger that misses the knob a little, on no word, still takes the handle. */
export async function aFingerBesideTheKnobTakesTheHandle(ctx) {
  const page = await openBook(ctx);
  const { words } = await layout(page);
  await openWord(page, words[0]);
  const start = knob(await layout(page), 'start');
  // 16 px before the start knob: in the margin, on no word.
  const beside = { ...start, dot: { x: start.dot.x - 16, y: start.dot.y } };
  // The start handle dragged past "Marta" onto "vivía": "Marta" is now the end.
  await dragKnob(page, beside, words[1]);
  await page.waitFor(() => window.__e2e.popupLabel() === 'Phrase: Marta vivía', { message: 'the phrase of two words' });
}

/** A word next to a knob keeps its own presses: the knob's reach ends where a word begins. */
export async function aWordNextToAKnobIsStillPressed(ctx) {
  const page = await openBook(ctx);
  const { words } = await layout(page);
  // The phrase "vivía en": its start knob stands above the line, beside the end of "Marta".
  await openWord(page, words[1]);
  await dragKnob(page, knob(await layout(page), 'end'), words[2]);
  await page.waitFor(() => window.__e2e.popupLabel() === 'Phrase: vivía en', { message: 'the phrase of two words' });
  const marta = (await layout(page)).words[0];
  // On "Marta", near its right edge and top: within a finger's reach of the start knob.
  await page.longPress(marta.right - 4, marta.top + 4);
  await page.waitFor(() => window.__e2e.popupLabel()?.startsWith('Definition of Marta'), { message: 'Marta opened, not the handle' });
}

export async function aPressOnAHandleKeepsThePopupAndTheWord(ctx) {
  const page = await openBook(ctx);
  const { words } = await layout(page);
  await openWord(page, words[0]);
  const before = await page.evaluate(() => window.__e2e.levelsOf('Marta'));
  // A tap on the knob: nothing changes.
  const end = knob(await layout(page), 'end');
  await page.click(end.dot.x, end.dot.y);
  await page.settled({ atLeast: 200 });
  assert.match((await popupLabel(page)) ?? '', /Definition of Marta/, 'the popup stayed on the word');
  assert.deepEqual(await page.evaluate(() => window.__e2e.levelsOf('Marta')), before, "the word's level did not change");
}

export async function aMouseDragsAHandleToo(ctx) {
  const page = await openBook(ctx, DESKTOP);
  const { words } = await layout(page);
  await page.longPress(words[0].x, words[0].y);
  await page.waitFor(() => window.__e2e.popupLabel()?.startsWith('Definition of '), { message: "the word's popup" });
  await mouseDragKnob(page, knob(await layout(page), 'end'), words[2]);
  await page.waitFor(() => window.__e2e.popupLabel() === 'Phrase: Marta vivía en', { message: 'the phrase sheet' });
  if (SHOTS) await page.screenshot(`${SHOTS}/phrase-laptop.png`);
}

/**
 * Story RT2: a saved phrase made longer with its handle keeps its level, its mark stays in the text, and the shorter
 * phrase is not left behind as a second saved phrase.
 */
export async function aSavedPhraseMadeLongerKeepsItsLevel(ctx) {
  const page = await openBook(ctx);
  const { words } = await layout(page);
  await openWord(page, words[0]);
  await dragKnob(page, knob(await layout(page), 'end'), words[1]);
  await page.waitFor(() => window.__e2e.popupLabel() === 'Phrase: Marta vivía', { message: 'the phrase Marta vivía' });
  await page.settled({ atLeast: 600 });
  await page.clickButton('Learning', { within: '.hl-popup .level-band', partial: true });
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-chunk[data-level="1"]')?.textContent.replace(/\s+/g, ' ').trim() === 'Marta vivía', { message: 'saved as Learning' });
  await sleep(300);
  await dragKnob(page, knob(await layout(page), 'end'), words[2]);
  await page.waitFor(() => window.__e2e.popupLabel() === 'Phrase: Marta vivía en', { message: 'the longer phrase' });
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-chunk[data-level="1"]')?.textContent.replace(/\s+/g, ' ').trim() === 'Marta vivía en', { message: 'the longer phrase is Learning too' });
  await page.clickButton('Close', { within: '.hl-popup' });
  const chunks = await page.waitFor(
    () => {
      const h = window.__e2e;
      const chunks = [...h.root().querySelectorAll('.hl-chunk')].map((c) => c.textContent.replace(/\s+/g, ' ').trim());
      return chunks.includes('Marta vivía en') && chunks;
    },
    { message: 'the longer phrase marked in the text' },
  );
  assert.ok(!chunks.includes('Marta vivía'), `the shorter phrase is gone (${JSON.stringify(chunks)})`);
}
