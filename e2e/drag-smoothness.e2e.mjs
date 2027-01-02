/**
 * Dragging the edge of a column on a computer with a long chapter open (thread "Find why dragging feels laggy",
 * 8 Dec 2026). Two causes made it lag behind the pointer: a width set above the book, which made the browser work out
 * the style of every word of the chapter again at each move, and the text rewrapped at each move while a word was
 * open beside Vocabulary's list, which laid out the whole chapter each time. The page's slide also had a 0.3 s
 * transition, so it trailed the pointer. These tests keep those causes away.
 */
import assert from 'node:assert/strict';

export const knownDefects = {};

/** The browser's work is measured in ms, and beside other tests it takes three times as long. */
export const runsAlone = true;

const LAPTOP = { width: 1440, height: 900, mobile: false };
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function inTheLongSection(ctx) {
  const page = await ctx.newPage(LAPTOP);
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.large);
  await page.goToChapter('La parte larga');
  await page.waitFor(() => !window.__e2e.busy() && window.__e2e.words().length > 25_000, { timeout: 90_000, message: 'the long section marked' });
  await sleep(800);
  return page;
}

/** Hold the edge, move it `dx` in `steps` moves (16 ms apart), and return what `during` read just before the release. */
async function dragEdge(page, selector, dx, { steps = 20, during = null } = {}) {
  const { x, y } = await page.evaluate((s) => window.__e2e.rect(document.querySelector(s)), selector);
  await page.mouse('mouseMoved', x, y);
  await page.mouse('mousePressed', x, y, { button: 'left', buttons: 1, clickCount: 1 });
  for (let i = 1; i <= steps; i++) {
    await page.mouse('mouseMoved', x + (dx * i) / steps, y, { button: 'left', buttons: 1 });
    await sleep(16);
  }
  const seen = during ? await page.evaluate(during) : null;
  await page.mouse('mouseReleased', x + dx, y, { button: 'left', buttons: 0, clickCount: 1 });
  return seen;
}

/** Chrome's own count of the time spent working out styles, in ms. */
const styleMs = async (page) => {
  const { metrics } = await page.session.send('Performance.getMetrics');
  return metrics.find((m) => m.name === 'RecalcStyleDuration').value * 1000;
};

export async function draggingVocabularysEdgeLeavesTheBooksStyleAlone(ctx) {
  const page = await inTheLongSection(ctx);
  await page.openPlace('Vocabulary');
  await page.waitFor(() => document.querySelector('#vocab-panel.open .panel-resizer'), { message: 'Vocabulary with its edge' });
  await page.settled({ atLeast: 500 });
  await page.session.send('Performance.enable');
  const before = await styleMs(page);
  const steps = 30;
  const seen = await dragEdge(page, '#vocab-panel .panel-resizer', -240, {
    steps,
    during: () => {
      const panel = document.querySelector('#vocab-panel');
      const host = document.querySelector('.book-host');
      return {
        onPanel: panel.style.getPropertyValue('--hl-vocab-width'),
        onParent: panel.parentElement.style.getPropertyValue('--hl-vocab-width'),
        // The page's slide is the host's own: nothing in the book inherits it.
        inBook: getComputedStyle(host.shadowRoot.querySelector('.book-content')).getPropertyValue('--hl-page-shift'),
        transition: getComputedStyle(host).transitionDuration,
      };
    },
  });
  const perMove = ((await styleMs(page)) - before) / steps;
  ctx.measure('style worked out per move of Vocabulary’s edge, in a 30,000-word chapter', perMove);
  assert.ok(seen.onPanel.endsWith('px'), 'the width is set on the panel');
  assert.equal(seen.onParent, '', 'and not on the area that holds the book');
  assert.equal(seen.inBook.trim(), '', 'the page’s slide is not inherited by the book');
  assert.equal(seen.transition, '0s', 'the page follows the edge without a transition while it is dragged');
  // Before the fix about 21 ms a move here (the whole chapter restyled); after it about 4 ms.
  assert.ok(perMove < 12, `${perMove.toFixed(1)} ms of style work per move: the book is restyled as the edge moves`);
  await page.close();
}

export async function withAWordBesideTheListTheTextRewrapsOnceTheEdgeIsLetGo(ctx) {
  const page = await inTheLongSection(ctx);
  await page.openPlace('Vocabulary');
  await page.waitFor(() => document.querySelector('#vocab-panel.open'), { message: 'Vocabulary' });
  // Most frequent lists the book's words, marked or not.
  await page.clickButton('Most frequent', { within: '#vocab-panel' });
  await page.waitFor(() => document.querySelectorAll('#vocab-panel .vb-row').length > 3, { timeout: 10_000, message: 'Vocabulary’s list' });
  await page.settled({ atLeast: 500 });
  const row = await page.evaluate(() => window.__e2e.rect(document.querySelector('#vocab-panel .vb-row')));
  await page.click(row.x, row.y);
  await page.waitFor(() => document.querySelector('#vocab-panel.side-by-side'), { timeout: 10_000, message: 'a word beside the list' });
  await page.waitFor(() => document.querySelector('.book-host').style.getPropertyValue('--hl-room-width') !== '', { message: 'the text rewrapped beside the column' });
  await page.settled({ atLeast: 500 });
  const room = () => page.evaluate(() => document.querySelector('.book-host').style.getPropertyValue('--hl-room-width'));
  const before = await room();
  const panelWidth = () => page.evaluate(() => document.querySelector('#vocab-panel').getBoundingClientRect().width);
  const panelBefore = await panelWidth();
  const during = await dragEdge(page, '#vocab-panel .panel-resizer', 160, { during: () => document.querySelector('.book-host').style.getPropertyValue('--hl-room-width') });
  assert.equal(during, before, 'the text keeps its width while the edge moves');
  await page.waitFor((was) => document.querySelector('.book-host').style.getPropertyValue('--hl-room-width') !== was, { message: 'the text rewrapped after the release' }, before);
  const after = parseFloat(await room());
  // The panel stops at its narrowest (42.1875rem, panel-width.ts) before the whole drag is used: the text gains what the panel gave.
  const given = panelBefore - (await panelWidth());
  assert.ok(given > 50, `the panel got narrower (by ${given}px)`);
  assert.ok(after >= parseFloat(before) + given - 2, `the text took the room the narrower panel left (${before} → ${after}px, the panel gave ${given}px)`);
  await page.close();
}
