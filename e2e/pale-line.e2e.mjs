/** The line about to go under the page's top bar: never left cut or half pale once the page stands still, and never the word Next starts at. */
import assert from 'node:assert/strict';

export const knownDefects = {};

/** Scroll until this share of the first whole line is over the edge of the bar, and let the page come to rest. */
async function cutTheTopLine(page, share) {
  await page.evaluate((share) => {
    const scroller = window.__e2e.scroller();
    const edge = scroller.getBoundingClientRect().top;
    const box = [...window.__e2e.root().querySelectorAll('.hl-word')].map((word) => word.getBoundingClientRect()).find(({ top }) => top > edge + 2);
    scroller.scrollTop += box.top - edge + box.height * share;
  }, share);
  await page.settled({ atLeast: 500 });
}

/** The strips over the text: how dark, and how far under the edge of the bar the lowest one reaches. */
const strips = (page) =>
  page.evaluate(() => {
    const edge = window.__e2e.scroller().getBoundingClientRect().top;
    return [...document.querySelectorAll('.pale-line')].map((strip) => ({ opacity: getComputedStyle(strip).opacity, under: strip.getBoundingClientRect().bottom - edge }));
  });

async function theTopLineIsWholeOrGone(ctx, size) {
  const page = await ctx.newPage({ ...size, motion: true });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await page.waitForBook();
  await page.evaluate(() => (window.__e2e.scroller().scrollTop = 300));
  await page.settled({ atLeast: 500 });

  await cutTheTopLine(page, -0.1);
  const overTheLine = (await strips(page)).filter(({ under }) => under > 10);
  assert.ok(overTheLine.every(({ opacity }) => opacity === '0'), `a line that is not cut is dark at rest (${JSON.stringify(overTheLine)})`);

  await cutTheTopLine(page, 0);
  const atATouch = await page.evaluate(() => {
    const opacities = () => [...document.querySelectorAll('.pale-line')].map((strip) => getComputedStyle(strip).opacity).join(' ');
    const before = opacities();
    for (const type of ['touchstart', 'touchend']) window.__e2e.scroller().dispatchEvent(new TouchEvent(type));
    return { before, after: opacities() };
  });
  assert.equal(atATouch.after, atATouch.before, 'a touch that does not move the page changes no line');

  await cutTheTopLine(page, 0.3);
  const [gone] = await strips(page);
  assert.equal(gone.opacity, '1', 'a line that is cut is gone');
  assert.ok(gone.under > 5, `all that is left of it is hidden (${gone.under} px)`);

  await page.key('ArrowRight');
  await page.waitFor(() => window.__e2e.popup(), { message: 'a word open' });
  const top = await page.evaluate(() => window.__e2e.openWord().getBoundingClientRect().top - window.__e2e.scroller().getBoundingClientRect().top);
  assert.ok(top > gone.under - 5, `Next starts at a word the reader sees (${top} px under the bar)`);

  // To the word before it, in the line that is gone: the page glides there, and the line is shown on the way. A strip is
  // read twice, a frame apart: read once, it may be from just before the app moved it in the same frame.
  const hidden = page.evaluate(async () => {
    let longest = 0;
    let frames = 0;
    const from = window.__e2e.scroller().scrollTop;
    for (const end = performance.now() + 900; performance.now() < end; await new Promise(requestAnimationFrame)) {
      const edge = window.__e2e.scroller().getBoundingClientRect().top;
      const onThePage = [...document.querySelectorAll('.pale-line')].some((strip) => strip.style.opacity === '1' && strip.getBoundingClientRect().top - edge > 5);
      frames = onThePage ? frames + 1 : 0;
      longest = Math.max(longest, frames);
    }
    return { frames: longest, from, to: window.__e2e.scroller().scrollTop };
  });
  await page.key('ArrowLeft');
  const { frames, from, to } = await hidden;
  assert.ok(to < from, `the page goes back to the word before (${from} to ${to})`);
  assert.ok(frames <= 1, `no line on the page is hidden while it glides (${frames} frames)`);
  await page.close();
}

export async function phoneTheTopLineIsWholeOrGone(ctx) {
  await theTopLineIsWholeOrGone(ctx, { width: 393, height: 740, mobile: true });
}

export async function laptopTheTopLineIsWholeOrGone(ctx) {
  await theTopLineIsWholeOrGone(ctx, { width: 1280, height: 800 });
}
