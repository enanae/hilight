/**
 * Story 16.2: a section of about 30,000 words at phone size. Times are
 * measured in the page, from the input event (seen before the app's handlers)
 * to the frame after the change, checked on every frame,
 * and printed; each only has to stay under a generous ceiling.
 */
import assert from 'node:assert/strict';
import { LARGE_WORDS } from './fixtures/books.mjs';

const CEILING_MS = 3000;

/**
 * Start watching in the page, before the input is sent: at the next event of
 * this type (capture phase, before the app's handlers) a clock starts, and the
 * condition is checked on every frame from then on. Returns a function that
 * waits for the result: ms from the event to the frame after the condition first held.
 */
async function watch(page, type, condition, timeout = 15_000) {
  await page.evaluate(
    (t, source, limit) => {
      const check = new Function(`return (${source})();`);
      window.__measure = { done: null, error: null };
      addEventListener(
        t,
        () => {
          const start = performance.now();
          const step = () => {
            if (check()) requestAnimationFrame(() => (window.__measure.done = performance.now() - start));
            else if (performance.now() - start > limit) window.__measure.error = `not reached within ${limit} ms: ${source}`;
            else requestAnimationFrame(step);
          };
          step();
        },
        { capture: true, once: true },
      );
    },
    type,
    condition.toString(),
    timeout,
  );
  return async () => {
    const result = await page.waitFor(() => (window.__measure.done !== null || window.__measure.error !== null) && window.__measure, { timeout: timeout + 2000 });
    if (result.error) throw new Error(result.error);
    return result.done;
  };
}

export async function largeSectionTimings(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.large);

  // For comparison, a long press in the short first section.
  const small = await page.wordRect('casa', 0, { scroll: true });
  const smallResult = await watch(page, 'pointerdown', () => window.__e2e.popup() !== null);
  await page.longPress(small.x, small.y, { ms: 700 });
  const smallPress = await smallResult();
  const smallWords = await page.evaluate(() => window.__e2e.words().length);
  ctx.measure(`long press to popup, less the 500 ms hold, ${smallWords}-word section`, smallPress - 500);
  await page.tapOutsidePopup();

  // Choosing the big section in the contents, to its words being shown.
  await page.clickButton('Contents', { within: '.reader-toolbar' });
  await page.waitFor(() => document.querySelector('#toc-panel.open'), { message: 'the contents panel' });
  const entry = await page.buttonCenter('La parte larga', { within: '#toc-panel' });
  const showResult = await watch(page, 'click', () => window.__e2e.root().querySelector('#larga') !== null && !window.__e2e.busy() && window.__e2e.words().length > 25_000);
  await page.click(entry.x, entry.y);
  const show = await showResult();
  const words = await page.evaluate(() => window.__e2e.words().length);
  ctx.measure(`show a ${words.toLocaleString('en-US')}-word section`, show);

  const memory = await page.memory();
  ctx.measure('JS heap in use after showing it', memory.usedSize / 2 ** 20, 'MB');
  ctx.measure('DOM nodes after showing it', memory.nodes, 'nodes');

  // A long press (500 ms by design) to the popup being shown.
  const casa = await page.wordRect('casa', 3, { scroll: true });
  const pressResult = await watch(page, 'pointerdown', () => window.__e2e.popup() !== null);
  await page.longPress(casa.x, casa.y, { ms: 700 });
  const press = await pressResult();
  ctx.measure(`long press to popup, less the 500 ms hold, ${words.toLocaleString('en-US')}-word section`, press - 500);
  await page.tapOutsidePopup();

  // A tap: every "casa" in the section repainted and the counts updated.
  const occurrences = await page.evaluate(() => window.__e2e.levelsOf('casa').length);
  const tapResult = await watch(page, 'click', () => window.__e2e.levelsOf('casa').every((l) => l === '1'));
  // Measured again: the popup's sheet scrolled the word up.
  const casaNow = await page.wordRect('casa', 3);
  await page.click(casaNow.x, casaNow.y);
  const tap = await tapResult();
  ctx.measure(`tap to repaint (${occurrences} occurrences)`, tap);

  // Starting review.
  const review = await page.buttonCenter('Review', { within: '.reader-toolbar' });
  const startResult = await watch(page, 'click', () => window.__e2e.root().querySelector('.hl-focused') !== null);
  await page.click(review.x, review.y);
  const start = await startResult();
  ctx.measure('start review', start);

  // The same with the CPU slowed down four times, a rough stand-in for a mid-range phone (not asserted).
  await page.clickButton('Exit review', { within: '#bottom-bar' });
  await page.session.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await page.clickButton('Contents', { within: '.reader-toolbar' });
  await page.clickButton('Introducción', { within: '#toc-panel' });
  await page.waitFor(() => window.__e2e.root().querySelector('#larga') === null && !window.__e2e.busy(), { timeout: 15_000, message: 'back in the first section' });
  await page.clickButton('Contents', { within: '.reader-toolbar' });
  const slowEntry = await page.waitFor(() => window.__e2e.button('La parte larga', '#toc-panel') && window.__e2e.rect(window.__e2e.button('La parte larga', '#toc-panel')), { message: 'the contents entry' });
  const slowShowResult = await watch(page, 'click', () => window.__e2e.root().querySelector('#larga') !== null && !window.__e2e.busy() && window.__e2e.words().length > 25_000, 30_000);
  await page.click(slowEntry.x, slowEntry.y);
  ctx.measure('show it, CPU slowed 4×', await slowShowResult());
  const slowCasa = await page.wordRect('casa', 3, { scroll: true });
  const slowTapResult = await watch(page, 'click', () => window.__e2e.levelsOf('casa').every((l) => l === '2'), 30_000);
  await page.click(slowCasa.x, slowCasa.y);
  ctx.measure('tap to repaint, CPU slowed 4×', await slowTapResult());
  await page.session.send('Emulation.setCPUThrottlingRate', { rate: 1 });

  assert.ok(words > LARGE_WORDS * 0.9, `the section has about ${LARGE_WORDS} words (${words})`);
  for (const [what, ms] of Object.entries({ show, press: press - 500, tap, start })) {
    assert.ok(ms < CEILING_MS, `${what} took ${Math.round(ms)} ms, over the ${CEILING_MS} ms ceiling`);
  }
}
