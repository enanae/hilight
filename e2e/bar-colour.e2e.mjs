/**
 * The iPhone's bars have the colour of the page beside them, on every page (30 Dec 2026: Safari's bar was black for a whole Practice
 * round, and a band of paper lay over the desk in the Home Screen app). Safari takes the colour of its bars from what is fixed at the
 * middle of the screen's top and foot, and from a page that covers the whole screen it takes none (base.css, .bar-colour).
 * So on every page a strip in the page's own colour has to be found there first. Chrome has no such bars: this
 * looks where Safari looks, and compares with what is drawn.
 */
import assert from 'node:assert/strict';
import { decodePng } from './compare-screens.mjs';

export const knownDefects = {};
export const timeouts = { everyPageGivesTheBarsItsOwnColour: 120_000 };

const PHONE = { width: 390, height: 844 };
const PLACES = ['Vocabulary', 'Practice', 'Reading log', 'Contents', 'Settings', 'Help', 'Sort words', 'Text'];
/** Where Safari looks, in px from the screen's edge (sampleRectMargin in WebKit). */
const LOOKS_AT = 4;

/** The colour Safari finds at the top and at the foot, or the name of what it finds there instead of a strip. */
const found = (page) =>
  page.evaluate((from) => {
    // Safari looks past `pointer-events: none`; Chrome is told to.
    const sees = document.createElement('style');
    sees.textContent = '.bar-colour { pointer-events: auto !important; }';
    document.head.append(sees);
    const at = (y) => {
      const hit = document.elementFromPoint(innerWidth / 2, y);
      const { width, height } = hit.getBoundingClientRect();
      return hit.matches('.bar-colour') && width === innerWidth && height > 10 ? getComputedStyle(hit).backgroundColor : hit.className || hit.id;
    };
    const colours = [at(from), at(innerHeight - from)];
    sees.remove();
    return colours;
  }, LOOKS_AT);

/** The colours drawn at the screen's top and foot, in its corner, where no page has anything but its ground. */
async function drawn(page) {
  const { data } = await page.session.send('Page.captureScreenshot', { format: 'png' });
  const { width, height, rgba } = decodePng(Buffer.from(data, 'base64'));
  const scale = width / PHONE.width;
  const at = (y) => `rgb(${[...rgba.subarray((y * width + 2 * scale) * 4).subarray(0, 3)].join(', ')})`;
  return [at(LOOKS_AT * scale), at(height - LOOKS_AT * scale)];
}

async function check(page, name, problems) {
  await page.settled({ atLeast: 300 });
  const [bars, screen] = [await found(page), await drawn(page)];
  if (bars.join() !== screen.join()) problems.push(`${name}: Safari finds ${bars.join(' and ')}, beside ${screen.join(' and ')}`);
}

export async function everyPageGivesTheBarsItsOwnColour(ctx) {
  const problems = [];
  const page = await ctx.newPage(PHONE);
  await page.goto(ctx.appUrl);
  await check(page, 'Home', problems);
  await page.openBook(ctx.books.spanish);
  await check(page, 'the book', problems);
  for (const name of PLACES) {
    await page.openPlace(name);
    await check(page, name, problems);
    // Other colours are chosen while a place is open: the bars follow at once.
    await page.evaluate(() => (document.documentElement.dataset.theme = 'dark'));
    await check(page, `${name}, turned dark`, problems);
    await page.evaluate(() => (document.documentElement.dataset.theme = 'light'));
    await page.key('Escape');
    await page.settled({ atLeast: 300 });
  }
  await page.close();
  assert.deepEqual(problems, []);
}

/** Every picture of Practice and Vocabulary sliding on and off: Safari never finds a black button on its way past the foot. */
export async function aPageThatSlidesKeepsTheBarsColour(ctx) {
  const page = await ctx.newPage({ ...PHONE, motion: true });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await page.settled({ atLeast: 300 });
  await page.evaluate((from) => {
    const sees = document.createElement('style');
    sees.textContent = '.bar-colour { pointer-events: auto !important; }';
    document.head.append(sees);
    window.__foot = { slid: 0, other: [] };
    (function look() {
      if (document.querySelector('.frame-page.card-moving')) {
        window.__foot.slid++;
        for (const y of [from, innerHeight - from]) {
          const hit = document.elementFromPoint(innerWidth / 2, y);
          if (!hit?.matches('.bar-colour')) window.__foot.other.push(`${y} px: ${hit?.outerHTML.slice(0, 80)}`);
        }
      }
      requestAnimationFrame(look);
    })();
  }, LOOKS_AT);
  for (const name of ['Practice', 'Vocabulary']) {
    await page.openPlace(name);
    await page.settled({ atLeast: 400 });
    await page.key('Escape');
    await page.settled({ atLeast: 400 });
  }
  const { slid, other } = await page.evaluate(() => window.__foot);
  await page.close();
  assert.ok(slid > 10, `the pages slid (${slid} pictures)`);
  assert.deepEqual(other, []);
}
