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
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden) .start-current'), { message: 'the start page with Continue reading' });
  await page.settled({ quietMs: 300 });
  return page;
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
