/**
 * Where the arrow keys land from word to word (src/app/word-mode.ts): each key goes on from the word in focus, never
 * from one the reader left before. Ane, 25 Dec 2026: after ↑ or ↓, ← went back to the word above and not to the word
 * on the left.
 */
import assert from 'node:assert/strict';
import { openFullReader } from './lib/full-reader.mjs';

const LAPTOP = { width: 1000, height: 700, mobile: false };

async function openBook(ctx, path, size = LAPTOP) {
  const page = await ctx.newPage(size);
  await page.goto(ctx.appUrl);
  await page.openBook(path);
  return page;
}

/** The word in focus: its place among the chapter's words and its box; index -1 with no panel open. */
function focus(page) {
  return page.evaluate(() => {
    const h = window.__e2e;
    const words = h.words();
    const index = h.popup() ? words.findIndex((s) => s.classList.contains('hl-pressed')) : -1;
    if (index < 0) return { index };
    const box = words[index].getBoundingClientRect();
    return { index, text: words[index].textContent, top: box.top, x: box.left + box.width / 2 };
  });
}

/** Press a key and wait until another word is in focus. */
async function step(page, key) {
  const { index } = await focus(page);
  await page.key(key);
  await page.waitFor((i) => {
    const h = window.__e2e;
    const at = h.words().findIndex((s) => s.classList.contains('hl-pressed'));
    return at >= 0 && at !== i && h.popup() !== null;
  }, { message: `${key} moved on from word ${index}` }, index);
  return focus(page);
}

/** Open the word at `index` with a right-click. */
async function openWord(page, index) {
  const at = await page.evaluate((i) => {
    const span = window.__e2e.words()[i];
    span.scrollIntoView({ block: 'center' });
    const box = span.getBoundingClientRect();
    return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  }, index);
  await page.rightClick(at.x, at.y);
  await page.waitFor((i) => window.__e2e.popup() !== null && window.__e2e.words()[i].classList.contains('hl-pressed'), { message: `word ${index} open` }, index);
}

/** The words of the first paragraph of three lines or more, as lines of indexes into the chapter's words. */
async function linesOfAParagraph(page) {
  return page.evaluate(() => {
    const words = window.__e2e.words();
    const blocks = Map.groupBy(words.map((span, i) => ({ span, i })), ({ span }) => span.closest('p'));
    for (const [block, held] of blocks) {
      if (!block) continue;
      const lines = [];
      let top = null;
      for (const { span, i } of held) {
        const at = span.getBoundingClientRect().top;
        if (top === null || Math.abs(at - top) > 5) lines.push([]);
        top = at;
        lines.at(-1).push(i);
      }
      if (lines.length >= 3 && lines[1].length >= 4) return lines;
    }
    return null;
  });
}

/** The letter that steps the way an arrow does (Ane, 27 Dec). */
const LETTER_FOR = { ArrowLeft: 'a', ArrowRight: 'd' };

/** After ↓ and after ↑, the back arrow, its letter and P go to the word before, and the forward arrow, its letter and N to the word after. */
async function neighboursAfterChangingLine(page, { back, forward }) {
  await page.key('m'); // every word is a stop, so that the neighbour is the word beside
  const lines = await linesOfAParagraph(page);
  assert.ok(lines, 'a paragraph of three lines');
  const middle = lines[1][2];
  for (const line of ['ArrowDown', 'ArrowUp']) {
    for (const [key, by] of [[back, -1], [LETTER_FOR[back], -1], ['p', -1], [forward, 1], [LETTER_FOR[forward], 1], ['n', 1]]) {
      await openWord(page, middle);
      const reached = await step(page, line);
      const beside = await step(page, key);
      assert.equal(beside.index, reached.index + by, `${line} then ${key} goes to the word beside`);
      await page.key('Escape');
    }
  }
}

export async function previousAfterUpOrDownIsTheWordBeside(ctx) {
  await neighboursAfterChangingLine(await openBook(ctx, ctx.books.spanish), { back: 'ArrowLeft', forward: 'ArrowRight' });
}

export async function previousAfterUpOrDownIsTheWordBesideInRightToLeftText(ctx) {
  await neighboursAfterChangingLine(await openBook(ctx, ctx.books.arabic, { ...LAPTOP, width: 420 }), { back: 'ArrowRight', forward: 'ArrowLeft' });
}

/** ↓ several times and ↑ as often come back to the word the reader began at, as the cursor does in a text. */
export async function downAndUpAgainComeBackToTheSameWord(ctx) {
  const page = await openFullReader(ctx, LAPTOP);
  await page.key('m');
  const lines = await linesOfAParagraph(page);
  for (const start of lines[0].slice(0, 6)) {
    await openWord(page, start);
    for (let i = 0; i < 4; i++) await step(page, 'ArrowDown');
    for (let i = 0; i < 4; i++) await step(page, 'ArrowUp');
    assert.equal((await focus(page)).index, start, 'back at the word it began at');
    await page.key('Escape');
  }
}

/** ↑ on a chapter's first line does nothing while words stand before the one in focus: ← then goes to the word on the left. */
export async function upOnTheFirstLineStaysOnTheWord(ctx) {
  const page = await openBook(ctx, ctx.books.large);
  await page.goToChapter('La parte larga');
  await page.key('m');
  await openWord(page, 0);
  const first = await focus(page);
  const second = await step(page, 'ArrowRight');
  assert.ok(Math.abs(second.top - first.top) < 4, 'two words on the first line');
  await page.key('ArrowUp');
  await page.settled();
  assert.equal((await focus(page)).index, second.index, 'up stays on the word');
  assert.equal(await page.evaluate(() => window.__e2e.popup().textContent.includes('Start of')), false, 'nothing says that this is the start');
  assert.equal((await step(page, 'ArrowLeft')).index, first.index, 'left goes to the word on the left');
}

/** In a long chapter, whose far paragraphs are not laid out, ↑ from the top of the screen goes to the line just above it. */
export async function upFromTheTopOfTheScreenGoesOneLineUp(ctx) {
  const page = await openFullReader(ctx, LAPTOP);
  await page.key('m');
  await page.evaluate(() => document.querySelector('.epub-scroller').scrollBy(0, 2500));
  await page.scrollSettled();
  await page.settled({ atLeast: 800 });
  const start = await page.evaluate(() => window.__e2e.words().indexOf(window.__e2e.firstVisible()));
  await openWord(page, start + 40);
  for (let i = 0; i < 25; i++) {
    const before = await focus(page);
    const up = await step(page, 'ArrowUp');
    assert.ok(up.index < before.index && before.index - up.index < 60, `up ${i + 1} went from word ${before.index} to ${up.index}`);
  }
}

/** The panel closed with Escape and opened again with an arrow, Tab or Enter: the same word, while it is on screen. */
export async function theArrowAfterEscapeOpensTheWordTheReaderWasOn(ctx) {
  const page = await openBook(ctx, ctx.books.spanish);
  const lines = await linesOfAParagraph(page);
  await openWord(page, lines[0][1]);
  const here = await step(page, 'ArrowDown');
  for (const key of ['ArrowRight', 'Tab', 'Enter']) {
    await page.key('Escape');
    await page.waitFor(() => window.__e2e.popup() === null, { message: 'the panel closed' });
    await page.key(key);
    await page.waitFor(() => window.__e2e.popup() !== null, { message: `${key} opened a word` });
    assert.equal((await focus(page)).index, here.index, `${key} opens the word the panel was closed on`);
  }
}
