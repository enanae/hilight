/**
 * A page of vertical text goes with the finger that turns it (src/swipe-to-turn.ts; Ane, 29 Dec 2026: movements "should
 * be physical-feeling"): under the finger while it swipes, on out when let go far enough, back when not.
 */
import assert from 'node:assert/strict';

const PHONE = { width: 390, height: 844, mobile: true };
const Y = 300;

async function openVerticalBook(ctx, motion) {
  const page = await ctx.newPage({ ...PHONE, motion });
  await page.goto(ctx.appUrl);
  await page.evaluate(() => localStorage.setItem('hilight-analysers', JSON.stringify({ ja: 'no' })));
  await page.openBook(ctx.books.japaneseChapters);
  await page.waitFor(() => 'pages' in window.__e2e.scroller().dataset, { message: 'the page turns whole pages' });
  await page.settled({ atLeast: 500 });
  return page;
}

/** How far sideways the page stands from its place, and which part of the text it shows. */
const stand = (page) =>
  page.evaluate(() => {
    const scroller = window.__e2e.scroller();
    return { left: Math.round(scroller.getBoundingClientRect().left - scroller.parentElement.getBoundingClientRect().left), offset: Math.round(scroller.scrollLeft) };
  });

async function pull(page, from, by) {
  await page.touch('touchStart', [{ x: from, y: Y }]);
  for (let i = 1; i <= 10; i++) await page.touch('touchMove', [{ x: from + (by * i) / 10, y: Y + i / 2 }]);
  // The browser hands the page a finger's moves a frame at a time.
  await new Promise((done) => setTimeout(done, 150));
}
const lift = async (page) => {
  await page.touch('touchEnd', []);
  await page.settled({ atLeast: 400 });
};

async function followsAndTurns(ctx, motion) {
  const page = await openVerticalBook(ctx, motion);
  const first = await stand(page);
  await pull(page, 80, 30);
  assert.equal((await stand(page)).left, first.left + 30, 'the page is under the finger');
  await lift(page);
  assert.deepEqual(await stand(page), first, 'pulled a little, the page comes back');

  await pull(page, 80, 160);
  assert.equal((await stand(page)).left, first.left + 160, 'the page is under the finger all the way');
  await lift(page);
  const second = await stand(page);
  assert.equal(second.left, first.left, 'the next page stands in its place');
  assert.notEqual(second.offset, first.offset, 'the next page is another part of the text');

  await pull(page, 300, -160);
  await lift(page);
  assert.deepEqual(await stand(page), first, 'a swipe the other way goes back to the page before');

  await pull(page, 300, -160);
  assert.equal((await stand(page)).left, first.left, 'towards a side with no page it stays put');
  await lift(page);
  assert.deepEqual(await stand(page), first);
}

export async function aVerticalPageGoesWithTheFinger(ctx) {
  await followsAndTurns(ctx, true);
}

export async function aVerticalPageGoesWithTheFingerWithReducedMotion(ctx) {
  await followsAndTurns(ctx, false);
}
