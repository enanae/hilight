/**
 * On a computer a round of Practice is one card in the middle of the window (Ane, 29 Dec 2026): a second click on the
 * answer picked goes on, a double click never does, one click more does not answer the next card, Close is beside the card,
 * and Continue reading stands where Next was. With motion on, the card slides from the column to the middle.
 */
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { LAPTOP, settle } from './lib/full-reader.mjs';
import { chooseDueOrNew } from './lib/practice-start.mjs';

export const knownDefects = {};
export const timeouts = { laptopRoundInTheMiddle: 180_000 };

const SHOTS = process.env.ROUND_SHOTS;
const SIZES = [LAPTOP, { width: 1280, height: 720, mobile: false }];

const boxOf = (page, selector) =>
  page.evaluate((s) => {
    const r = [...document.querySelectorAll(s)].find((el) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden')?.getBoundingClientRect();
    return r ? { left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom), x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
  }, selector);

const cardNumber = (page) => page.evaluate(() => document.querySelectorAll('.practice-run.answered .practice-dot').length);
const ready = (page) =>
  page.waitFor(
    () => {
      if (document.querySelector('.practice-end')) return 'end';
      if (document.querySelector('.practice-card .hl-placeholder, .practice-choice-waiting')) return null;
      if (document.querySelector('.practice-choice:not(:disabled)') && !document.querySelector('.practice-next')) return 'choice';
      return document.querySelector('.practice-show:not(:disabled)') ? 'recall' : null;
    },
    { timeout: 30_000, message: 'a card or the end' },
  );

async function playRound(page, size, name) {
  const shot = async (what) => SHOTS && (await settle(page, 700), await page.screenshot(join(SHOTS, `${name}-${what}.png`)));
  let next = null;
  let choices = 0;
  for (let n = 0; n < 30; n++) {
    await settle(page, 600);
    const kind = await ready(page);
    if (kind === 'end') break;
    const card = await boxOf(page, '.practice-round');
    assert.ok(Math.abs((card.left + card.right) / 2 - size.width / 2) <= 1, `the card is in the middle: ${JSON.stringify(card)}`);
    if (kind === 'choice') {
      if (choices === 0) await shot('question');
      const answer = await boxOf(page, '.practice-choice:nth-child(2)');
      const before = await cardNumber(page);
      // A double click picks, and stays on the card.
      await page.click(answer.x, answer.y, { quick: true });
      await page.click(answer.x, answer.y, { quick: true });
      await settle(page, 600);
      assert.equal(await cardNumber(page), before, 'a double click does not go on');
      next = await boxOf(page, '.practice-next');
      if (choices === 0) await shot('answered');
      const other = await boxOf(page, '.practice-choice:disabled');
      await page.click(other.x, other.y);
      await settle(page, 200);
      assert.equal(await cardNumber(page), before, 'a click on another answer does not go on');
      await page.click(answer.x, answer.y);
      await page.waitFor(() => !document.querySelector('.practice-next'), { message: 'the second click goes on' });
      // One click more from a pointer that lies still, and the next card is as it came; later it can be answered there.
      await settle(page, 500);
      await page.click(answer.x, answer.y);
      await settle(page, 700);
      assert.equal(await boxOf(page, '.practice-next'), null, 'an extra click does not answer the next card');
      choices++;
    } else {
      await page.key(' ');
      await page.waitFor(() => document.querySelector('.practice-knew'), { message: 'the answer shown' });
      if (n < 2) await shot('remember');
      await page.key('2');
    }
  }
  assert.ok(choices > 0, 'the round had an answer to pick');
  await settle(page, 2500);
  await shot('end');
  const on = await boxOf(page, '.practice-end-actions > .btn-primary');
  assert.ok(next.x > on.left && next.x < on.right && Math.abs(next.y - on.y) <= 1, `Continue reading is where Next was: ${JSON.stringify({ next, on })}`);
  const card = await boxOf(page, '.practice-round');
  const close = await boxOf(page, '.practice-close-beside');
  assert.ok(close.left - card.right === 16 && Math.abs(close.y - on.y) <= 1, `Close is beside the card: ${JSON.stringify({ card, close, on })}`);
  assert.equal(await boxOf(page, '.footline-menu'), null, 'one Close');
  await page.click(close.x, close.y);
  await page.waitFor(() => !document.querySelector('.practice-round'), { message: 'Practice closed' });
}

const NOUNS = { casa: 'house', perro: 'dog', ventana: 'window' };
const definitionOf = (definition) => ({ es: [{ partOfSpeech: 'Noun', language: 'Spanish', definitions: [{ definition, examples: [] }] }] });

/** New nouns with a definition each, marked Learning: their first card is one with three definitions to pick from. */
async function practiceOpened(ctx, size, { columnWidth } = {}) {
  const page = await ctx.newPage({ ...size, clickMarks: true });
  for (const [word, definition] of Object.entries(NOUNS)) ctx.fixtures.definitions[word] = definitionOf(definition);
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  for (const word of Object.keys(NOUNS)) {
    const rect = await page.wordRect(word, 0, { scroll: true });
    await page.click(rect.x, rect.y);
    await page.waitFor((w) => window.__e2e.levelsOf(w)[0] === '1', { message: `"${word}" saved` }, word);
  }
  await page.key('Escape');
  // The width a reader gave the column by its edge is the column's alone.
  if (columnWidth) await page.evaluate((px) => localStorage.setItem('hilight-column-width-practice', String(px)), columnWidth);
  await page.openPlace('Practice');
  await chooseDueOrNew(page);
  return page;
}

async function openRound(ctx, size) {
  const page = await practiceOpened(ctx, size);
  await page.clickButton('Start with', { within: '.practice', partial: true });
  await page.waitFor(() => document.querySelector('.practice-dots-area .practice-dot.now'), { message: 'a round' });
  return page;
}

/** The right edge of the card in every frame from now, and whether Close beside it is seen, in `window.__way`. */
function followCard() {
  window.__way = [];
  const note = () => {
    const card = document.querySelector('.practice-content[open]:not(.leaving)');
    const close = document.querySelector('.practice-close-beside');
    // Until it knows what it opens on, the card is there and not seen (.not-ready, motion.css).
    if (card && getComputedStyle(card).opacity !== '0') window.__way.push({ left: Math.round(card.getBoundingClientRect().left), right: Math.round(card.getBoundingClientRect().right), close: close ? Number(getComputedStyle(close).opacity) : 0 });
    window.__following = requestAnimationFrame(note);
  };
  note();
}

/** What followCard saw, once the card has come to rest. */
const wayOf = async (page) => {
  await settle(page, 700);
  return page.evaluate(() => (cancelAnimationFrame(window.__following), window.__way));
};

/** Whether the card went from `from` to `to` through places between them, never back. */
function assertSlides(way, from, to) {
  const rights = way.map(({ right }) => right);
  assert.ok(Math.abs(rights[0] - from) <= 1 && Math.abs(rights.at(-1) - to) <= 1, `from ${from} to ${to}: ${rights}`);
  assert.ok(rights.some((right) => Math.abs(right - from) > 20 && Math.abs(right - to) > 20), `places between: ${rights}`);
  assert.ok(rights.every((right, i) => i === 0 || (right - rights[i - 1]) * Math.sign(to - from) >= -1), `never back: ${rights}`);
}

export async function laptopRoundSlidesToTheMiddleAndBack(ctx) {
  const page = await practiceOpened(ctx, { ...LAPTOP, motion: true }, { columnWidth: 420 });
  const inColumn = (await boxOf(page, '#practice-column')).right;
  await page.evaluate(followCard);
  await page.clickButton('Start with', { within: '.practice', partial: true });
  const there = await wayOf(page);
  const middle = await boxOf(page, '#practice-column');
  assert.equal(middle.right - middle.left, 560, 'as wide as any round, whatever the column is');
  const inMiddle = middle.right;
  assertSlides(there, inColumn, inMiddle);
  // A right-to-left book's column is on the left (column-side.css); the card is in the middle all the same.
  await page.evaluate(() => void (document.documentElement.dataset.bookDir = 'rtl'));
  await settle(page, 600);
  assert.equal((await boxOf(page, '#practice-column')).right, inMiddle, 'in the middle beside a right-to-left book too');
  await page.evaluate(() => void delete document.documentElement.dataset.bookDir);
  await settle(page, 600);
  assert.ok(there.every(({ right, close }) => close === 0 || Math.abs(right - inMiddle) <= 1), 'Close comes once the card is still');
  await page.evaluate(followCard);
  await page.clickButton('Practice', { within: '#practice-column' });
  assertSlides(await wayOf(page), inMiddle, inColumn);
}

export async function laptopRoundInTheMiddle(ctx) {
  for (const size of SIZES) {
    const page = await openRound(ctx, size);
    if (SHOTS && size !== LAPTOP) await page.evaluate(() => void (document.documentElement.dataset.theme = 'dark'));
    await playRound(page, size, `${size.width}`);
    await page.close();
  }
}

/** Started from Home with no book open, the card comes in over the window's edge, goes to the middle, and slides to Practice's first screen. */
export async function laptopRoundFromHomeComesInFromTheEdge(ctx) {
  const page = await practiceOpened(ctx, { ...LAPTOP, motion: true });
  await page.clickButton('Close', { within: '#footline' });
  await settle(page, 600);
  await page.key('h');
  await settle(page, 900);
  await page.evaluate(followCard);
  await page.evaluate(() => document.querySelector('.home-practise').click());
  const way = await wayOf(page);
  const shown = await boxOf(page, '.practice-round');
  assert.ok(way[0].left >= LAPTOP.width, `from outside the window: ${way.map(({ left }) => left)}`);
  assert.ok(way.every(({ left }, i) => i === 0 || left <= way[i - 1].left + 1), `one way only: ${way.map(({ left }) => left)}`);
  assert.ok(Math.abs((shown.left + shown.right) / 2 - LAPTOP.width / 2) <= 1, 'to the middle');
  await page.evaluate(followCard);
  await page.clickButton('Practice', { within: '.practice-round' });
  const back = await wayOf(page);
  assertSlides(back, shown.right, back.at(-1).right);
}
