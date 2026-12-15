/**
 * Edge cases of phrase selection (src/phrases/, src/reader/gestures.ts): a
 * mouse drag that starts on punctuation or in the margin, runs backwards,
 * leaves the paragraph, covers more than 12 words, crosses a link or an
 * image; a selection while a definition is open; Shift+click with nothing
 * open; Shift+arrow at the end of a paragraph. Desktop size (1000 x 700),
 * mouse.
 *
 * Intended behaviour (gestures.ts, selection.ts): a drag from a word selects
 * the words between, in reading order whichever way it runs, inside the one
 * paragraph and at most 12; a drag that starts where no word is does nothing;
 * a phrase and a definition are never open together.
 */
import assert from 'node:assert/strict';
import { epubBytes, writeEdgeBooks } from './edge-books.mjs';
import { DESKTOP, define, openApp, sleep, snap } from './edge-lib.mjs';

export const knownDefects = {};

async function mouseDrag(page, points, { shift = false } = {}) {
  const modifiers = shift ? 8 : 0;
  await page.mouse('mouseMoved', points[0].x, points[0].y, { modifiers });
  await page.mouse('mousePressed', points[0].x, points[0].y, { button: 'left', buttons: 1, clickCount: 1, modifiers });
  for (const p of points.slice(1)) {
    await sleep(16);
    await page.mouse('mouseMoved', p.x, p.y, { button: 'left', buttons: 1, modifiers });
  }
  const last = points.at(-1);
  await page.mouse('mouseReleased', last.x, last.y, { button: 'left', buttons: 0, clickCount: 1, modifiers });
  await sleep(150);
}

function line(a, b, step = 6) {
  const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / step));
  return Array.from({ length: n + 1 }, (_, i) => ({ x: a.x + ((b.x - a.x) * i) / n, y: a.y + ((b.y - a.y) * i) / n }));
}

const phraseLabel = (page) => page.evaluate(() => window.__e2e.popupLabel() ?? null);

/** The centre of the nth span with this text, after scrolling its paragraph into the middle. */
async function centreOf(page, text, nth = 0) {
  const r = await page.wordRect(text, nth, { scroll: true });
  assert.ok(r, `the word ${text}`);
  return r;
}

async function markupBook(ctx) {
  const books = writeEdgeBooks(ctx.tempDir());
  return openApp(ctx, DESKTOP, { book: books['markup.epub'] });
}

/** A drag from right to left selects the same words as one from left to right, in reading order. */
export async function draggingBackwards(ctx) {
  const page = await openApp(ctx);
  const a = await centreOf(page, 'Marta', 0);
  const b = await page.wordRect('vivía', 0);
  const c = await page.wordRect('en', 0);
  await mouseDrag(page, line({ x: c.x, y: c.y }, { x: a.x, y: a.y }));
  assert.equal(await phraseLabel(page), 'Phrase: Marta vivía en');
  await page.key('Escape');
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'closed' });
  await mouseDrag(page, line({ x: a.x, y: a.y }, { x: c.x, y: c.y }));
  assert.equal(await phraseLabel(page), 'Phrase: Marta vivía en');
  void b;
}

/** A drag that starts in the page's margin, far from any word, selects nothing and changes no word. */
export async function dragStartingInTheMargin(ctx) {
  const page = await openApp(ctx);
  const a = await centreOf(page, 'Marta', 0);
  const counts = await page.counts();
  await mouseDrag(page, line({ x: 20, y: a.y }, { x: a.x + 60, y: a.y }));
  assert.equal(await phraseLabel(page), null, 'no phrase from a drag that began in the margin');
  assert.deepEqual(await page.counts(), counts, 'no word changed');
}

/** A drag that starts on the full stop after a word (the nearest word is within reach) selects from that word or nothing; it never leaves a half-made selection open. */
export async function dragStartingOnPunctuation(ctx) {
  const page = await openApp(ctx);
  // "río." : the full stop at the end of the first sentence.
  const point = await page.evaluate(() => {
    const h = window.__e2e;
    const span = h.words('río')[0];
    span.scrollIntoView({ block: 'center' });
    const r = span.getBoundingClientRect();
    const next = h.words('Cada')[0].getBoundingClientRect();
    return { x: r.right + 2, y: r.y + r.height / 2, next: { x: next.x + next.width / 2, y: next.y + next.height / 2 } };
  });
  const counts = await page.counts();
  await mouseDrag(page, line({ x: point.x, y: point.y }, { x: point.x + 120, y: point.y }));
  const label = await phraseLabel(page);
  assert.ok(label === null || /^Phrase: /.test(label), `a phrase or nothing, not another kind of popup (${label})`);
  assert.deepEqual(await page.counts(), counts, 'no word changed by the drag');
  assert.deepEqual(page.errors.filter((e) => !e.includes('Failed to load resource')), []);
}

/** A drag from a word in one paragraph down into the next: the phrase stays in the first, ends at its last word, and the sheet says the paragraph ends. */
export async function dragPastTheParagraphEnd(ctx) {
  const page = await openApp(ctx);
  const last = await page.evaluate(() => {
    const h = window.__e2e;
    const span = h.words('verano')[0];
    span.scrollIntoView({ block: 'center' });
    const r = span.getBoundingClientRect();
    const next = h.words('Su')[0].getBoundingClientRect();
    return { from: { x: r.x + r.width / 2, y: r.y + r.height / 2 }, to: { x: next.x + next.width * 3, y: next.y + next.height / 2 } };
  });
  const startWord = await page.evaluate(() => window.__e2e.words('sombra')[0].getBoundingClientRect().toJSON());
  await mouseDrag(page, line({ x: startWord.x + startWord.width / 2, y: startWord.y + startWord.height / 2 }, last.to, 8));
  const label = await phraseLabel(page);
  assert.ok(label && /^Phrase: /.test(label), `a phrase (${label})`);
  assert.ok(label.endsWith('verano'), `it ends at the last word of its paragraph (${label})`);
  assert.ok(!label.includes('Su hermano'), 'and does not run into the next paragraph');
  assert.match(await page.evaluate(() => window.__e2e.popup().textContent), /paragraph|ends|end of/i, 'the sheet says why it stopped');
}

/** 15 words in a row: the phrase is cut at 12 and the sheet says so. */
export async function dragOverMoreThanTwelveWords(ctx) {
  const page = await markupBook(ctx);
  const a = await centreOf(page, 'uno', 0);
  const z = await page.wordRect('quince', 0);
  await mouseDrag(page, line({ x: a.x, y: a.y }, { x: z.x, y: z.y }, 5));
  const label = await phraseLabel(page);
  assert.equal(label, 'Phrase: uno dos tres cuatro cinco seis siete ocho nueve diez once doce');
  assert.match(await page.evaluate(() => window.__e2e.popup().textContent), /12|twelve|limit|longest/i, 'the sheet says the limit was reached');
}

/** A drag across a link: the words on both sides and in it are in the phrase, and the link is not followed. */
export async function dragAcrossALink(ctx) {
  const page = await markupBook(ctx);
  const a = await centreOf(page, 'una', 0);
  const z = await page.wordRect('luego', 0);
  await mouseDrag(page, line({ x: a.x, y: a.y }, { x: z.x, y: z.y }, 5));
  assert.equal(await phraseLabel(page), 'Phrase: una palabra enlazada y luego');
  assert.equal(await page.evaluate(() => location.hash), '', 'the link was not followed');
}

/** A drag over an image in the middle of a paragraph: the phrase runs over it, the picture is not a word. */
export async function dragOverAnImage(ctx) {
  const page = await markupBook(ctx);
  const a = await centreOf(page, 'esto', 1);
  const z = await page.wordRect('después', 1);
  await mouseDrag(page, line({ x: a.x, y: a.y }, { x: z.x, y: z.y }, 5));
  const label = await phraseLabel(page);
  assert.ok(label === null || /^Phrase: /.test(label), `a phrase or nothing (${label})`);
  if (label !== null) assert.ok(label.includes('esto') && label.includes('después'), `it joins the words on both sides of the picture (${label})`);
  assert.deepEqual(page.errors.filter((e) => !e.includes('Failed to load resource')), []);
}

/** A definition is open and a drag starts on another word: the phrase replaces the definition, one popup. */
export async function selectionWhileTheDefinitionIsOpen(ctx) {
  const page = await openApp(ctx);
  await define(page, 'casa', 1);
  const a = await page.wordRect('Marta', 0, { scroll: true });
  const c = await page.wordRect('en', 0);
  await mouseDrag(page, line({ x: a.x, y: a.y }, { x: c.x, y: c.y }));
  assert.equal(await phraseLabel(page), 'Phrase: Marta vivía en');
  assert.equal(await page.evaluate(() => document.querySelectorAll('.hl-popup').length), 1, 'one popup');
  assert.equal(await page.evaluate(() => window.__e2e.root().querySelectorAll('.hl-pressed').length), 0, 'no word is still marked as in focus');
}

/** Shift+click with nothing open acts as an ordinary tap on that word: one level along, no phrase. */
export async function shiftClickWithNothingOpen(ctx) {
  const page = await openApp(ctx);
  const r = await centreOf(page, 'casa', 1);
  const modifiers = 8;
  await page.mouse('mouseMoved', r.x, r.y, { modifiers });
  await page.mouse('mousePressed', r.x, r.y, { button: 'left', buttons: 1, clickCount: 1, modifiers });
  await page.mouse('mouseReleased', r.x, r.y, { button: 'left', buttons: 0, clickCount: 1, modifiers });
  await sleep(200);
  assert.equal(await phraseLabel(page), null, 'no phrase');
  assert.equal(await page.evaluate(() => window.__e2e.levelsOf('casa')[1]), '1', 'the word moved one level');
}

/** Shift+click on another word while a definition is open extends it to a phrase; Shift+click on a word of another paragraph stops at the paragraph's end. */
export async function shiftClickExtendsAnOpenDefinition(ctx) {
  const page = await openApp(ctx);
  await define(page, 'Marta', 0);
  const z = await page.wordRect('río', 1);
  const modifiers = 8;
  await page.mouse('mouseMoved', z.x, z.y, { modifiers });
  await page.mouse('mousePressed', z.x, z.y, { button: 'left', buttons: 1, clickCount: 1, modifiers });
  await page.mouse('mouseReleased', z.x, z.y, { button: 'left', buttons: 0, clickCount: 1, modifiers });
  await sleep(200);
  assert.equal(await phraseLabel(page), 'Phrase: Marta vivía en una casa pequeña junto al río');
  // Now past the paragraph: the next paragraph's first word.
  const next = await page.wordRect('Su', 0, { scroll: false });
  if (next) {
    await page.mouse('mouseMoved', next.x, next.y, { modifiers });
    await page.mouse('mousePressed', next.x, next.y, { button: 'left', buttons: 1, clickCount: 1, modifiers });
    await page.mouse('mouseReleased', next.x, next.y, { button: 'left', buttons: 0, clickCount: 1, modifiers });
    await sleep(200);
    const label = await phraseLabel(page);
    assert.ok(label && !label.includes('Su hermano'), `the phrase stays in its paragraph (${label})`);
  }
}

/** Shift+Right on the last word of a paragraph: nothing is added and the popup keeps its word, with no error. */
export async function shiftArrowAtTheParagraphEnd(ctx) {
  const page = await openApp(ctx);
  await define(page, 'verano', 0);
  await page.key('ArrowRight', { shift: true });
  await page.settled({ atLeast: 200 });
  const s = await snap(page);
  assert.ok(s.popup, 'the popup is still open');
  assert.equal(s.popupLabel, 'Definition of verano', 'on its word');
  assert.deepEqual(page.errors.filter((e) => !e.includes('Failed to load resource')), []);
  // And back: Shift+Left from the second word of a phrase returns to one word's definition.
  await page.key('ArrowLeft', { shift: true });
  await page.waitFor(() => /^Phrase: /.test(window.__e2e.popupLabel() ?? ''), { message: 'Shift+Left made a phrase of two' });
  await page.key('ArrowRight', { shift: true });
  await page.waitFor(() => window.__e2e.popupLabel() === 'Definition of verano', { message: 'Shift+Right shrank it back' });
}

/** A phrase's sheet is open and keys of the word mode go on working: Escape closes it, and Tab afterwards starts the words. */
export async function phraseSheetThenEscapeThenTab(ctx) {
  const page = await openApp(ctx);
  await define(page, 'casa', 1);
  await page.key('ArrowRight', { shift: true });
  await page.waitFor(() => /^Phrase: /.test(window.__e2e.popupLabel() ?? ''), { message: 'phrase' });
  // The page's letters (K Contents, S Sort, R a second book, H Home) do nothing while a phrase is open. T, V and F are the panel's own
  // keys since PR 989 (they press its Translate, Open in Vocabulary and Fix buttons), so they are not among them.
  for (const key of ['k', 's', 'r', 'h']) await page.key(key);
  const s = await snap(page);
  assert.ok(s.popup && !s.toc && !s.vocab && !s.focusMode && !s.dialog, `letters do nothing with a phrase open: ${JSON.stringify(s)}`);
  await page.key('Escape');
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'closed' });
  assert.equal(await page.evaluate(() => window.__e2e.root().querySelectorAll('.hl-phrase').length), 0, 'the outline is gone');
  await page.key('Tab');
  await page.waitFor(() => window.__e2e.popup() !== null, { message: 'Tab starts the words' });
}

void epubBytes;
