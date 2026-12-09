/**
 * R21 design A, "the word shows it, the line names it": every level change draws itself on the word and gets the
 * one message line, named by the word, with Undo named by it too. A laptop click in the book included (graham-1,
 * daniel-1), and a click on a word in a Vocabulary row (graham-2).
 */
import assert from 'node:assert/strict';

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

/** The message line shown on the page, as text, and its Undo's name. */
const messageLine = (page) =>
  page.evaluate(() => {
    const line = [...document.querySelectorAll('.message-line')].find((el) => window.__e2e.visible(el));
    if (!line) return null;
    return { text: window.__e2e.text(line.querySelector('.message-line-text')).replace(/^Aa/, '').trim(), undo: line.querySelector('.undo-button')?.textContent.trim() ?? null };
  });

export async function laptopClickInTheBookIsNamedWithUndo(ctx) {
  const page = await openBook(ctx, LAPTOP);
  const target = await unmarkedWord(page);
  await page.click(target.x, target.y, { pointer: 'mouse' });
  await page.waitFor((w) => window.__e2e.levelsOf(w)[0] === '1', { message: 'the click set Learning' }, target.word);
  // The new mark draws itself on the word.
  const drawn = await page.evaluate((w) => window.__e2e.words().filter((s) => s.dataset.word === w).some((s) => s.classList.contains('hl-word-drawn') || s.getAnimations().length > 0), target.word);
  assert.ok(drawn, 'the word draws its new mark');
  await page.waitFor(() => [...document.querySelectorAll('.message-line')].some((el) => window.__e2e.visible(el)), { message: 'the message line' });
  const line = await messageLine(page);
  assert.equal(line.text, `${target.printed}: Learning`, 'the line names the word and its level');
  assert.equal(line.undo, `Undo ${target.printed}`, 'Undo is named by the word');
  await settle(page, 300);
  await shot(page, 'book-click');

  // A third click takes the word back to Unknown: named too.
  for (const level of ['2', '0']) {
    await page.click(target.x, target.y, { pointer: 'mouse' });
    await page.waitFor((w, l) => window.__e2e.levelsOf(w)[0] === l, { message: `the click set level ${level}` }, target.word, level);
  }
  await page.waitFor((p) => [...document.querySelectorAll('.message-line-text')].some((el) => el.textContent.replace(/^Aa/, '').trim() === `${p}: Unknown`), { message: 'the line names Unknown' }, target.printed);

  // Undo puts back the level the last click took away.
  await page.clickButton(`Undo ${target.printed}`);
  await page.waitFor((w) => window.__e2e.levelsOf(w)[0] === '2', { message: 'Undo gave Known back' }, target.word);
  await page.close();
}

export async function laptopClickOnAVocabularyRowsWordIsNamedWithUndo(ctx) {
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
  await page.waitFor(() => [...document.querySelectorAll('.message-line')].some((el) => window.__e2e.visible(el)), { message: 'the message line' });
  await settle(page, 300);
  await shot(page, 'vocab-row-click');
  const line = await messageLine(page);
  assert.equal(line.text, `${target.word}: Known`, 'the line names the word and its level');
  assert.equal(line.undo, `Undo ${target.word}`, 'Undo is named by the word');
  await page.close();
}
