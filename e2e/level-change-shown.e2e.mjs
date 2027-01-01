/**
 * R21 design A, "the word shows it": every level change draws itself on the word, a laptop click in the book included
 * (graham-1, daniel-1), and a click on a word in a Vocabulary row (graham-2). Since 9 Dec no message follows (Ane: "why
 * do i still get notifs of the mark i put on a word"): the drawn mark is the sign.
 */
import assert from 'node:assert/strict';
import { frames } from './lib/drawn-frames.mjs';

export const knownDefects = {};

const LAPTOP = { width: 1280, height: 800, mobile: false };
const settle = (page, ms = 300) => page.settled({ atLeast: ms });
/** A screenshot for the side-by-side check against the design's drawing, when E2E_SHOTS names a folder. */
const shot = (page, name) => (process.env.E2E_SHOTS ? page.screenshot(`${process.env.E2E_SHOTS}/${name}.png`) : null);

async function openBook(ctx, size) {
  const page = await ctx.newPage(size);
  const theme = process.env.E2E_THEME;
  if (theme) await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: `try { localStorage.setItem('hilight-theme', ${JSON.stringify(theme)}); } catch {}` });
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  await page.waitFor(() => !window.__e2e.busy() && window.__e2e.words().length > 0, { message: 'the book' });
  await settle(page);
  return page;
}

/** An unmarked word on screen, four letters or more: its key and where to click it. */
const unmarkedWord = (page) =>
  page.evaluate(() => {
    const h = window.__e2e;
    const span = h.words().find((s) => h.inView(s) && s.dataset.level === '0' && s.dataset.name === undefined && s.dataset.skip === undefined && s.textContent.length >= 4);
    return { word: span.dataset.word, printed: span.textContent, ...h.rect(span) };
  });

/** How many message lines show on the page. */
const messageLines = (page) => page.evaluate(() => [...document.querySelectorAll('.message-line')].filter((el) => window.__e2e.visible(el)).length);

export async function laptopClickInTheBookDrawsTheMarkWithNoMessage(ctx) {
  const page = await openBook(ctx, LAPTOP);
  const target = await unmarkedWord(page);
  await page.click(target.x, target.y, { pointer: 'mouse' });
  await page.waitFor((w) => window.__e2e.levelsOf(w)[0] === '1', { message: 'the click set Learning' }, target.word);
  // The new mark draws itself on the word.
  const drawn = await page.evaluate((w) => window.__e2e.words().filter((s) => s.dataset.word === w).some((s) => s.classList.contains('hl-word-drawn') || s.getAnimations().length > 0), target.word);
  assert.ok(drawn, 'the word draws its new mark');
  await settle(page, 600);
  assert.equal(await messageLines(page), 0, 'no message after the click');
  await shot(page, 'book-click');

  // More clicks go round the levels, back to Unknown, still with no message.
  for (const level of ['2', '0']) {
    await page.click(target.x, target.y, { pointer: 'mouse' });
    await page.waitFor((w, l) => window.__e2e.levelsOf(w)[0] === l, { message: `the click set level ${level}` }, target.word, level);
  }
  await settle(page, 600);
  assert.equal(await messageLines(page), 0, 'no message after Unknown');
  await page.close();
}

export async function laptopClickOnAVocabularyRowsWordDrawsTheMarkWithNoMessage(ctx) {
  const page = await openBook(ctx, LAPTOP);
  const target = await unmarkedWord(page);
  await page.click(target.x, target.y, { pointer: 'mouse' });
  await page.waitFor((w) => window.__e2e.levelsOf(w)[0] === '1', { message: 'the click set Learning' }, target.word);
  await page.openPlace('Vocabulary');
  await page.waitFor((w) => document.querySelector(`#vocab-panel .vb-row[data-key="${w}"] .vb-row-word`), { message: 'the row' }, target.word);
  await settle(page, 600);
  const word = await page.evaluate((w) => window.__e2e.rect(document.querySelector(`#vocab-panel .vb-row[data-key="${w}"] .vb-row-word`)), target.word);
  await page.click(word.x, word.y, { pointer: 'mouse' });
  await page.waitFor((w) => document.querySelector(`#vocab-panel .vb-row[data-key="${w}"] .vb-row-word`)?.dataset.level === '2', { message: 'the click set Known' }, target.word);
  assert.ok(
    await page.evaluate((w) => {
      const el = document.querySelector(`#vocab-panel .vb-row[data-key="${w}"] .vb-row-word`);
      return el.classList.contains('level-mark-drawn') || el.getAnimations().length > 0;
    }, target.word),
    'the word in the row draws its new mark',
  );
  await settle(page, 600);
  await shot(page, 'vocab-row-click');
  assert.equal(await messageLines(page), 0, 'no message after the click');
  await page.close();
}

/** A mark that is painted whole before it is drawn on flashes: seen in the film of Sort of 30 December 2026. */
export async function laptopMarkInAVocabularyRowIsDrawnFromItsFirstPicture(ctx) {
  const page = await openBook(ctx, { ...LAPTOP, motion: true });
  const target = await unmarkedWord(page);
  await page.click(target.x, target.y, { pointer: 'mouse' });
  await page.waitFor((w) => window.__e2e.levelsOf(w)[0] === '1', { message: 'the click set Learning' }, target.word);
  await page.openPlace('Vocabulary');
  await page.waitFor((w) => document.querySelector(`#vocab-panel .vb-row[data-key="${w}"] .vb-row-word`), { message: 'the row' }, target.word);
  await settle(page, 600);
  const row = `document.querySelector('#vocab-panel .vb-row[data-key="${target.word}"] .vb-row-word')`;
  const word = await page.evaluate(`window.__e2e.rect(${row})`);
  const { seen } = await frames(page, `() => { const word = ${row}; return { level: word.dataset.level, drawing: word.getAnimations().length > 0 }; }`, () => page.click(word.x, word.y, { pointer: 'mouse' }));
  const first = seen.find((picture) => picture.level === '2');
  assert.ok(first, 'the click set Known');
  assert.ok(first.drawing, 'the first picture with the new level is the beginning of its mark');
  await page.close();
}
