/**
 * A word's sheet on a phone keeps the height the reader gave it while they step from word to word (edge paths, motion
 * finding 5): pulled up for focus, it stayed up only when the next word stood at the same spot, and a level that moved
 * on dropped it 371 px to low in one frame. A level that moves on, Next and Previous now leave the page as tall as it
 * was, its level buttons under the finger; a word tapped on the page still opens low.
 */
import assert from 'node:assert/strict';

export const knownDefects = {};

const settle = (page, ms = 400) => page.settled({ atLeast: ms });

/** The sheet as it stands: its top, whether it is low, the word it shows, and the centre of Known. */
const sheet = (page) =>
  page.evaluate(() => {
    const popup = window.__e2e.popup();
    if (!popup) return null;
    const centre = (el) => (el ? window.__e2e.rect(el) : null);
    return {
      top: Math.round(popup.getBoundingClientRect().top),
      low: popup.querySelector('.word-panel-low') !== null,
      word: window.__e2e.popupLabel(),
      known: centre([...popup.querySelectorAll('.level-band button')].find((b) => b.getAttribute('aria-label') === 'Known')),
    };
  });

/** The sheet's top in each of the next frames, from the press on. */
const topsOverFrames = (page, frames) =>
  page.evaluate(
    (n) =>
      new Promise((done) => {
        const tops = [];
        const take = () => {
          const popup = window.__e2e.popup();
          tops.push(popup ? Math.round(popup.getBoundingClientRect().top) : null);
          if (tops.length < n) requestAnimationFrame(take);
          else done(tops);
        };
        requestAnimationFrame(take);
      }),
    frames,
  );

const near = (a, b, what, slack = 1) => assert.ok(Math.abs(a - b) <= slack, `${what}: ${a} and ${b} differ by more than ${slack} px`);

/** A phone with the Spanish book and casa's sheet pulled up to the page. */
async function openCasaPulledUp(ctx, options = {}) {
  const page = await ctx.newPage(options);
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await settle(page, 300);
  const word = await page.wordRect('casa', 0, { scroll: true });
  await page.longPress(word.x, word.y);
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.level-band'), { message: 'the word panel' });
  await settle(page);
  const low = await sheet(page);
  assert.ok(low.low, 'a word tapped opens low');
  await page.wholeSheet();
  await settle(page);
  const up = await sheet(page);
  assert.equal(up.low, false, 'pulled up to the page');
  return { page, up, low };
}

export async function aLevelThatMovesOnKeepsThePagePulledUp(ctx) {
  const { page, up, low } = await openCasaPulledUp(ctx);
  await page.click(up.known.x, up.known.y);
  await page.waitFor((w) => window.__e2e.popupLabel() !== w, { message: 'the next word' }, up.word);
  await settle(page);
  const next = await sheet(page);
  assert.equal(next.low, false, `the next word (${next.word}) is shown on the page, not low`);
  near(next.known.x, up.known.x, 'Known across');
  near(next.known.y, up.known.y, 'Known down');
  // The page is as tall as the next word's tab holds (PR 649), so its top follows that word; it stays the page, well
  // above where the low panel stood, and Known stays under the finger (above).
  assert.ok(next.top < low.top - 48, `the page top (${next.top}) stays well above the low panel's (${low.top})`);

  // So do the next level pressed, and Next and Previous from the keyboard (the page has Back to the book in their row).
  await page.click(next.known.x, next.known.y);
  await page.waitFor((w) => window.__e2e.popupLabel() !== w, { message: 'the word after' }, next.word);
  await settle(page);
  const after = await sheet(page);
  assert.equal(after.low, false, 'a second level keeps the page');
  near(after.known.y, up.known.y, 'Known down after a second level');
  await page.key('n');
  await page.waitFor((w) => window.__e2e.popupLabel() !== w, { message: 'the word after with N' }, after.word);
  await settle(page);
  assert.equal((await sheet(page)).low, false, 'N keeps the page');
  const beforeBack = await sheet(page);
  await page.key('p');
  await page.waitFor((w) => window.__e2e.popupLabel() !== w, { message: 'the word before with P' }, beforeBack.word);
  await settle(page);
  assert.equal((await sheet(page)).low, false, 'P keeps the page');

  // A word tapped on the page is a new start: low.
  const other = await page.evaluate(() => {
    const top = window.__e2e.popup().getBoundingClientRect().top;
    const span = window.__e2e.words().find((s) => window.__e2e.inView(s) && s.getBoundingClientRect().bottom < top - 4 && /^\p{L}{3,}$/u.test(s.textContent) && !s.classList.contains('hl-pressed'));
    return span ? window.__e2e.rect(span) : null;
  });
  assert.ok(other, 'a word above the page');
  await page.longPress(other.x, other.y);
  await settle(page);
  assert.ok((await sheet(page)).low, 'a word tapped on the page opens low');
  await page.close();
}

/** With motion on, as on most phones: the page does not drop in one frame after the press (it fell 371 px). */
export async function withMotionTheLevelPressDoesNotDropThePage(ctx) {
  const { page, up } = await openCasaPulledUp(ctx, { motion: true });
  await page.click(up.known.x, up.known.y);
  const tops = await topsOverFrames(page, 20);
  const drawn = tops.filter((t) => t !== null);
  assert.ok(drawn.length > 0, 'the sheet stays open');
  const lowest = Math.max(...drawn);
  assert.ok(lowest - up.top <= 24, `the page top stays near ${up.top} over the frames after the press (${drawn.join(', ')})`);
  await page.close();
}
