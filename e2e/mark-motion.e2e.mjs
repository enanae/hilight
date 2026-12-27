/**
 * Marking a word on a phone with motion on (thread "Smooth the word-marking animation", 10 Dec 2026). Ane found the
 * mark's typewriter motion laggy and glitchy. Recorded frame by frame, the word's new mark waited for the database to
 * store it before it was drawn, and the mark's stroke (.hl-word-drawn) and its strike (the knock) were two CSS
 * animations on one word, so the stroke took the knock's place: the knock started only once the stroke had ended, and
 * a timer cut it off half-way. Here the save is made slow, as Safari's can be, and the word must take its level in
 * the first frames after the press, with the stroke and the strike running together from the same frame to their end.
 */
import assert from 'node:assert/strict';

export const knownDefects = {};
/** Times how soon something shows: run alone, not beside other runs (run.mjs, --jobs). */
export const runsAlone = true;

/** How long each save is held back: longer than the whole motion. */
const SLOW_SAVE_MS = 400;

async function aWordOpen(ctx) {
  const page = await ctx.newPage({ motion: true });
  await page.goto(ctx.appUrl);
  await page.evaluate(() => localStorage.setItem('hilight-fetch-ahead', 'off'));
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  await page.waitFor(() => !window.__e2e.busy() && window.__e2e.words().length > 0, { message: 'the book' });
  const rect = await page.wordRect('vivía', 0, { scroll: true });
  await page.click(rect.x, rect.y);
  // First that a panel came at all: once it did not say "vivía" in time, and the log could not tell which of the two it was (27 Dec 2026).
  await page.waitFor(() => window.__e2e.popup() !== null, { message: 'a word panel after the press on vivía' });
  await page.waitFor(() => window.__e2e.labelOf(window.__e2e.popup()) === 'Definition of vivía', { message: 'the panel on vivía' });
  await page.settled({ atLeast: 400 });
  return page;
}

/** Every save finishes SLOW_SAVE_MS late: the listeners for a transaction's end hear of it that much later. */
const slowSaves = (page) =>
  page.evaluate((ms) => {
    const listen = IDBTransaction.prototype.addEventListener;
    IDBTransaction.prototype.addEventListener = function (type, listener, options) {
      if (type !== 'complete' || typeof listener !== 'function') return listen.call(this, type, listener, options);
      return listen.call(this, type, (event) => setTimeout(() => listener.call(this, event), ms), options);
    };
  }, SLOW_SAVE_MS);

/** From the press on, each frame: the marked word's level, where its strike has got to, and the motions running on it. */
const recordFrames = (page) =>
  page.evaluate(() => {
    const fill = window.__e2e.root().querySelector('.hl-word-fill:not(.hl-word-trail)').getBoundingClientRect();
    const middle = (r) => [r.left + r.width / 2, r.top + r.height / 2];
    const [fx, fy] = middle(fill);
    const distance = (span) => {
      const [x, y] = middle(span.getBoundingClientRect());
      return Math.hypot(x - fx, y - fy);
    };
    const marked = window.__e2e.words().filter((s) => s.textContent === 'vivía').sort((a, b) => distance(a) - distance(b))[0];
    const seen = (window.__frames = []);
    window.addEventListener(
      'click',
      () => {
        const pressed = performance.now();
        const tick = (t) => {
          const strike = marked.getAnimations().find((a) => a.animationName === undefined);
          // `finished` is refused when a motion is cut off.
          if (strike && !window.__strike) {
            window.__strike = strike.finished.then(() => 'finished', () => 'cut off');
            window.__strikeDepth = Math.max(...strike.effect.getKeyframes().map((k) => parseFloat(k.top) || 0));
          }
          seen.push({
            t: t - pressed,
            level: marked.dataset.level,
            top: parseFloat(getComputedStyle(marked).top) || 0,
            running: marked.getAnimations().filter((a) => a.playState === 'running').map((a) => ({ name: a.animationName ?? 'strike', start: a.startTime })),
          });
          // On to the word's rest: a busy machine starts the strike late, and it was still on its way back up after 400 ms.
          const moving = marked.getAnimations().some((a) => a.playState === 'running');
          if (t - pressed < 400 || moving) requestAnimationFrame(tick);
          else window.__framesEnded = true;
        };
        requestAnimationFrame(tick);
      },
      { capture: true, once: true },
    );
  });

export async function phoneAMarkIsDrawnAtOnceAndStruckWhileItsStrokeRuns(ctx) {
  const page = await aWordOpen(ctx);
  await slowSaves(page);
  await recordFrames(page);
  const learning = await page.evaluate(() => window.__e2e.rect(window.__e2e.button('Learning', '.hl-popup')));
  await page.click(learning.x, learning.y);
  await page.waitFor(() => window.__framesEnded === true, { message: 'the word at rest after the press' });
  const frames = await page.evaluate(() => window.__frames);
  const strip = frames.map((f) => `${Math.round(f.t)}ms L${f.level} top ${f.top.toFixed(1)} [${f.running.map((r) => r.name).join(',')}]`).join(' | ');

  // The level shows before the slow save ends: in the first frames, not after SLOW_SAVE_MS. Counted in frames, since a
  // machine busy for a moment draws each one later.
  const shown = frames.findIndex((f) => f.level === '1');
  assert.ok(shown === 0 || shown === 1, `the word wears its new level in the second frame after the press at the latest, before it is stored: ${strip}`);

  // The stroke and the strike start in the same frame and run together.
  const first = frames.find((f) => f.running.length > 0);
  assert.ok(first, `something moves on the word: ${strip}`);
  const names = first.running.map((r) => r.name);
  assert.ok(names.includes('hl-word-draw') && names.includes('strike'), `the stroke and the strike start together: ${strip}`);
  const [draw, strike] = ['hl-word-draw', 'strike'].map((n) => first.running.find((r) => r.name === n).start);
  assert.ok(Math.abs(draw - strike) < 20, `from the same frame (${Math.round(draw)} and ${Math.round(strike)} ms): ${strip}`);

  // The strike goes all the way down and back: never cut off on its way up. How far down is asked of the motion itself,
  // since a busy machine draws no frame at its lowest point.
  const deepest = await page.evaluate(() => window.__strikeDepth);
  assert.ok(deepest > 3, `the word is struck down about 5 px: ${strip}`);
  assert.equal(await page.evaluate(() => window.__strike), 'finished', `the strike goes on to its end: ${strip}`);
  assert.equal(frames.at(-1).top, 0, `the word is back at its line: ${strip}`);
}
