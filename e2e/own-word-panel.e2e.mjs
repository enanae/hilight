/**
 * The word panel drawn from what the reader has put together (Ane, 27 Dec 2026): the parts stand in the reader's order,
 * what a button opens comes above the buttons so that none of them moves, and what is not on the panel is under
 * "More about this word". Only the dev website and these tests have it.
 */
import assert from 'node:assert/strict';
import { openCasa } from './low-sheet.e2e.mjs';

export const knownDefects = {};

const PANEL = {
  wordSize: 2,
  textSize: 1,
  line: [{ id: 'word' }, { id: 'definition', place: 'beside' }, { id: 'page', look: 'icon', side: 'end' }, { id: 'listen', look: 'icon', side: 'end' }],
  article: true,
  form: true,
  reading: true,
  always: [],
  rows: [
    [{ id: 'sentence', look: 'text' }, { id: 'more', look: 'text' }],
    [{ id: 'levels', look: 'text' }],
    [{ id: 'moves', look: 'icon' }, { id: 'ignore', look: 'text' }, { id: 'close', look: 'text' }],
  ],
};

/** Above the first line of the chapter, where no word is. */
const EMPTY_PAPER = { x: 90, y: 50 };

const openOwn = (ctx, panel, settings = {}) =>
  openCasa(ctx, { ...settings, setup: `localStorage.setItem('hilight-word-panel', ${JSON.stringify(JSON.stringify({ all: panel }))})` });

const wait = (page, ms) => page.evaluate((t) => new Promise((resolve) => setTimeout(resolve, t)), ms);

/** Where every button and the word stand, by what a reader hears them called. */
const places = (page) =>
  page.evaluate(() => {
    const popup = window.__e2e.popup();
    const at = (el) => {
      const { left, right, top, bottom, width, height } = el.getBoundingClientRect();
      return { left, right, top, bottom, width, height };
    };
    const buttons = [...popup.querySelectorAll('button')].filter((button) => button.getClientRects().length > 0);
    return {
      panel: at(popup),
      word: at(popup.querySelector('.word-panel-low-word')),
      buttons: buttons.map((button) => ({ name: window.__e2e.labelOf(button) || button.textContent.trim(), cut: button.scrollWidth > button.clientWidth + 1, ...at(button) })),
    };
  });

const named = ({ buttons }, name) => {
  const found = buttons.find((button) => button.name.startsWith(name));
  assert.ok(found, `${name} is on the panel (${buttons.map((button) => button.name).join(', ')})`);
  return found;
};

function assertNothingIsCutOrCovered({ panel, buttons }) {
  for (const button of buttons) {
    assert.ok(!button.cut, `all of "${button.name}" is in its button`);
    assert.ok(button.left >= panel.left && button.right <= panel.right + 1, `"${button.name}" is inside the panel`);
  }
  buttons.forEach((a, index) =>
    buttons.slice(index + 1).forEach((b) => {
      const covered = a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
      assert.ok(!covered, `"${a.name}" and "${b.name}" do not cover each other`);
    }),
  );
}

export async function thePartsStandWhereTheReaderPutThem(ctx) {
  const page = await openOwn(ctx, PANEL);
  const now = await places(page);
  assertNothingIsCutOrCovered(now);
  const [listen, wordPage] = [named(now, 'Listen'), named(now, 'Vocabulary page')];
  assert.ok(wordPage.right <= listen.left && listen.right > now.panel.right - 40, 'Listen is last, at the right edge of the line');
  assert.ok(Math.abs(listen.top + listen.height / 2 - now.word.top - now.word.height / 2) < 14, 'level with the word');
  assert.ok(named(now, 'More about this word').bottom <= named(now, 'Next').top, 'the first row is above the last');
  assert.ok(Math.abs(named(now, 'Close').top - named(now, 'Next').top) <= 1, 'Close is in the row with Next');
}

export async function whatAButtonOpensMovesNoButton(ctx) {
  const page = await openOwn(ctx, PANEL);
  const before = await places(page);
  await page.clickButton('More about this word', { within: '.hl-popup' });
  await page.waitFor(() => window.__e2e.popup().querySelector('.own-panel-more') !== null, { message: 'what is not on the panel' });
  await wait(page, 400);
  const open = await places(page);
  for (const name of ['More about this word', 'Next', 'Previous', 'Ignore', 'Close']) {
    assert.ok(Math.abs(named(open, name).top - named(before, name).top) <= 1, `${name} is where it was`);
  }
  assert.ok(named(open, 'Add to').bottom <= named(open, 'More about this word').top + 1, 'what was opened is above the buttons');
  await page.clickButton('More about this word', { within: '.hl-popup' });
  await page.waitFor(() => window.__e2e.popup().querySelector('.own-panel-more') === null, { message: 'the panel as it was' });
}

export async function aPanelWithoutCloseIsClosedBesideIt(ctx) {
  const rows = PANEL.rows.map((row) => row.filter((button) => button.id !== 'close'));
  const page = await openOwn(ctx, { ...PANEL, rows });
  const now = await places(page);
  assert.ok(!now.buttons.some((button) => button.name.startsWith('Close')), 'no Close');
  await page.click(EMPTY_PAPER.x, EMPTY_PAPER.y);
  await page.waitFor(() => !window.__e2e.popup(), { message: 'the panel is closed' });
}

export async function theDefinitionWaitsUntilItIsAskedFor(ctx) {
  const line = PANEL.line.map((part) => (part.id === 'definition' ? { ...part, place: 'asked' } : part));
  const page = await openOwn(ctx, { ...PANEL, line });
  const shown = () => page.evaluate(() => window.__e2e.popup().textContent.includes('house'));
  assert.equal(await shown(), false, 'the definition waits');
  await page.clickButton('Show definition', { within: '.hl-popup' });
  await page.waitFor(() => window.__e2e.popup().textContent.includes('house'), { message: 'the definition' });
}

export async function theCardOnAComputerHasTheSameParts(ctx) {
  const page = await openOwn(ctx, PANEL, { mobile: false });
  const now = await places(page);
  assertNothingIsCutOrCovered(now);
  for (const name of ['Listen', 'More about this word', 'Next', 'Ignore', 'Close']) named(now, name);
}
