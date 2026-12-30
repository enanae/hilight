/**
 * The start page's bottom band (Continue reading, or Start with a free book) meets the foot of the screen at the top of
 * the page and at its end. Its card is rounded at the top and square at the bottom, drawn to meet the screen's edge, so
 * a band left above the footer ended in a straight cut with About HiLight under it once the reader scrolled down
 * (Ane, 18 Dec). Phone and laptop, a new reader and a returning one, and a laptop screen taller than the page.
 */
import assert from 'node:assert/strict';

const PHONE = { width: 375, height: 812 };
const LAPTOP = { width: 1440, height: 900, mobile: false };
const TALL_LAPTOP = { width: 1440, height: 2400, mobile: false };

/** Runs in the page: how far the band's foot is from the foot of the start page's scrolling area, at the top and the end. */
function bandGaps() {
  const area = document.querySelector('#upload-area');
  const band = area.querySelector('.start-band');
  const gap = () => Math.round(area.getBoundingClientRect().bottom - band.getBoundingClientRect().bottom);
  area.scrollTop = 0;
  const top = gap();
  area.scrollTop = area.scrollHeight;
  const end = gap();
  const last = area.querySelector('.upload-content').lastElementChild === band;
  area.scrollTop = 0;
  return { top, end, last };
}

async function newReader(ctx, size) {
  const page = await ctx.newPage({ ...size, firstVisit: true });
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden) .start-band'), { message: 'the band with Start with a free book' });
  await page.settled({ quietMs: 300 });
  return page;
}

async function returningReader(ctx, size) {
  const page = await ctx.newPage(size);
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await page.moreBooks();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden) .home-go'), { message: 'the start page with Continue reading' });
  await page.settled({ quietMs: 300 });
  return page;
}

/** On a laptop the line over the band goes from side to side: as wide as the buttons, its round ends hung in the page. */
export async function laptopLineOverTheBandGoesFromSideToSide(ctx) {
  const page = await returningReader(ctx, LAPTOP);
  const { short, corner } = await page.evaluate(() => {
    const band = document.querySelector('.start-band');
    const line = getComputedStyle(band, '::before');
    return { short: innerWidth - parseFloat(line.width), corner: line.borderTopLeftRadius };
  });
  assert.deepEqual({ short, corner }, { short: 0, corner: '0px' });
}

/** Lines between Home's rows, and what is said under a row, begin where the rows' words do (style guide, Rows). */
export async function phoneHomeLinesBeginAtTheWords(ctx) {
  const page = await returningReader(ctx, PHONE);
  await page.clickButton('Back up now');
  await page.waitFor(() => document.querySelector('.home-backups-message'), { message: 'what is said about the backup' });
  const starts = await page.evaluate(() => {
    const from = (el) => Math.round(el.getBoundingClientRect().left);
    const rows = [...document.querySelectorAll('.home .start-group-card > :not(:first-child), .start-another-row')];
    const said = document.querySelector('.home-backups-message');
    return {
      words: [...document.querySelectorAll('.home .start-row-label, .start-another-row .start-row-label')].map(from),
      lines: rows.map((row) => from(row) + parseFloat(getComputedStyle(row, '::before').left)),
      said: from(said) + parseFloat(getComputedStyle(said).paddingLeft),
    };
  });
  const [first] = starts.words;
  assert.ok(starts.lines.length >= 3, JSON.stringify(starts));
  assert.deepEqual([...starts.words, ...starts.lines, starts.said].filter((x) => x !== first), [], JSON.stringify(starts));
}

async function assertBandMeetsTheFoot(page, who) {
  const gaps = await page.evaluate(bandGaps);
  assert.ok(Math.abs(gaps.top) <= 1, `${who}: at the top of the page the band meets the foot of the screen (${gaps.top} px above it)`);
  assert.ok(Math.abs(gaps.end) <= 1, `${who}: at the end of the page the band meets the foot of the screen (${gaps.end} px above it)`);
  assert.ok(gaps.last, `${who}: the band is the last thing on the page`);
}

export async function phoneBandMeetsTheFootForANewReader(ctx) {
  await assertBandMeetsTheFoot(await newReader(ctx, PHONE), 'phone, new reader');
}

export async function laptopBandMeetsTheFootForANewReader(ctx) {
  await assertBandMeetsTheFoot(await newReader(ctx, LAPTOP), 'laptop, new reader');
}

export async function phoneBandMeetsTheFootForAReturningReader(ctx) {
  await assertBandMeetsTheFoot(await returningReader(ctx, PHONE), 'phone, returning reader');
}

export async function laptopBandMeetsTheFootForAReturningReader(ctx) {
  await assertBandMeetsTheFoot(await returningReader(ctx, LAPTOP), 'laptop, returning reader');
}

export async function tallScreenLeavesTheSpaceAboveTheBand(ctx) {
  await assertBandMeetsTheFoot(await returningReader(ctx, TALL_LAPTOP), 'screen taller than the page');
}
