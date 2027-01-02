/**
 * Home lies under the book, and comes into view while the closed book slides off it. What it says is right from the
 * first picture: the book just read, how far, the lines of its page, its language, and what is left to practise. Until
 * 30 December 2026 it was put right only when the slide was over, and its rows moved under the reader's eyes.
 */
import assert from 'node:assert/strict';

export const knownDefects = {};

/** Keep Home's text, once for each time it changes, from now until a second after the book has gone. */
const watchHome = () => {
  const seen = [];
  window.homeSeen = null;
  let gone = null;
  const look = (now) => {
    if (document.querySelector('.app[data-book-card], .upload-area:not(.hidden)')) {
      const said = ['.app-header', '.upload-content'].map((part) => document.querySelector(part).innerText.replace(/\s+/gu, ' ').trim()).join(' | ');
      if (seen.at(-1) !== said) seen.push(said);
    }
    if (gone === null && document.querySelector('.upload-area:not(.hidden)')) gone = now;
    if (gone !== null && now - gone > 1000) window.homeSeen = seen;
    else requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
};

async function goesHome(page) {
  await page.settled({ atLeast: 600 });
  await page.evaluate(watchHome);
  await page.openPlace('Home');
  return page.waitFor(() => window.homeSeen, { message: 'Home at rest for a second' });
}

async function homeStaysAsItCame(page, when) {
  const seen = await goesHome(page);
  assert.equal(seen.length, 1, `${when}: Home's text changed while the book slid off it, or after:\n${seen.join('\n')}`);
  assert.match(seen[0], /Spanish.*Practise \d+ word/, `${when}: it is about the language read in, and its words`);
}

async function saysTheSameFromTheStart(ctx, size) {
  const page = await ctx.newPage({ ...size, motion: true });
  await page.goto(ctx.appUrl);
  // The free book is compared with the book being read once the words of both are counted, on the first visit to Home.
  await page.openBook(ctx.books.spanish);
  await page.openPlace('Home');
  await page.waitFor(() => document.querySelector('.start-compared'), { timeout: 15_000, message: 'the free book compared' });
  await page.clickButton('Continue reading');
  await page.waitForBook();
  await page.markWord('vivía');
  // Read on, so that the place and the page's lines are not those from when the book was opened.
  await page.key('Escape');
  await page.key(' ');
  await page.waitFor(() => window.__e2e.scroller().scrollTop > 100, { message: 'the next page' });
  await homeStaysAsItCame(page, 'after a book read in');
  // A book only looked into leaves Home, and today's words, in the language read in before it.
  await page.openBook(ctx.books.arabic);
  await homeStaysAsItCame(page, 'after a book in another language, not read in');
}

/** Home stays as it is, both buttons at its foot included, until the page of the book just opened covers it. */
export async function phoneHomeStaysWholeWhileTheBookSlidesUpOverIt(ctx) {
  const page = await ctx.newPage({ width: 393, height: 740, mobile: true, motion: true });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await page.openPlace('Home');
  await page.settled({ atLeast: 600 });
  await page.evaluate(() => {
    const buttons = () => document.querySelector('.home-band').innerText.replace(/\s+/gu, '');
    window.buttonsSeen = new Set([buttons()]);
    const look = () => {
      window.buttonsSeen.add(buttons());
      const slides = document.querySelector('.app[data-book-card]');
      window.slidUp ||= slides !== null;
      if (slides || !window.slidUp) requestAnimationFrame(look);
      else window.homeCovered = true;
    };
    requestAnimationFrame(look);
  });
  await page.clickButton('Continue reading');
  await page.waitFor(() => window.homeCovered, { message: 'the book over Home' });
  assert.deepEqual(await page.evaluate(() => [...window.buttonsSeen]), ['ContinuereadingElrelojdelamontañaPractice']);
}

export async function phoneHomeIsRightWhileTheBookSlidesOffIt(ctx) {
  await saysTheSameFromTheStart(ctx, { width: 393, height: 740, mobile: true });
}

export async function laptopHomeIsRightWhileTheBookSlidesOffIt(ctx) {
  await saysTheSameFromTheStart(ctx, { width: 1280, height: 800 });
}
