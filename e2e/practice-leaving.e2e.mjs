/** Practice left halfway goes on where it was, and its end can be scrolled on a laptop. */
import assert from 'node:assert/strict';

export const knownDefects = {};

const PHONE = {};

/** A screenshot for checking by eye, when E2E_SHOTS names a folder. */
const shot = (page, name) => (process.env.E2E_SHOTS ? page.screenshot(`${process.env.E2E_SHOTS}/${name}.png`) : null);

async function openTestBook(ctx, size = PHONE) {
  const page = await ctx.newPage(size);
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  return page;
}

/**
 * R20 (Lucía): on a laptop the end of a practice session could not be scrolled. Its list was a scroller of its own
 * inside the panel's scroller, and an inner scroller that keeps its bounce (native-touch.css) stops the wheel from
 * reaching the outer one when the inner one has nothing to scroll. One scroller per panel now: the panel's.
 */
export async function laptopPracticeEndScrolls(ctx) {
  // 440 px tall: Practice lost its sheet handle on 10 Dec, so at 480 the end list just fit and nothing scrolled.
  const page = await ctx.newPage({ width: 1280, height: 440, mobile: false });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  for (const word of ['casa', 'hablaba', 'río', 'tardes', 'taller', 'relojes', 'vecinos', 'pueblo']) {
    await page.markWord(word);
    await page.waitFor((w) => window.__e2e.levelsOf(w)[0] === '1', { message: `"${word}" set to learning` }, word);
  }
  await page.openPlace('Practice');
  await page.waitFor(() => document.querySelector('.practice-content .practice-sources'), { message: 'the start screen' });
  await page.clickButton('Words due today', { within: '.practice', partial: true });
  // How many is a pick-one row since PR 516 (5, 12, 20, All): whatever it starts with.
  await page.clickButton('Start with', { within: '.practice', partial: true });
  for (let i = 0; i < 40; i++) {
    const state = await page.waitFor(
      () => (document.querySelector('.practice-end') ? 'end' : document.querySelector('.practice-next:not(:disabled)') ? '.practice-next' : document.querySelector('.practice-choice:not(:disabled)') ? '.practice-choice' : document.querySelector('.practice-show') ? '.practice-show' : document.querySelector('.practice-knew') ? '.practice-knew' : null),
      { timeout: 10_000, message: 'a card or the end' },
    );
    if (state === 'end') break;
    const rect = await page.evaluate((s) => window.__e2e.rect(document.querySelector(s)), state);
    await page.click(rect.x, rect.y);
    await page.settled();
  }
  await page.waitFor(() => document.querySelector('.practice-end'), { message: "the session's end" });
  const where = () => {
    // The end's last part (its rows, or the ladder when every word went up: GP5) and its first.
    // An empty list of rows has no height: the part above it is the last one drawn.
    const last = [...document.querySelector('.practice-end').children].filter((c) => c.getBoundingClientRect().height > 0).at(-1).getBoundingClientRect();
    const row = document.querySelector('.practice-end').firstElementChild.getBoundingClientRect();
    // The wheel goes over the end page where it shows: since the step ladder (GT2) sits above the list, the list's first
    // row starts below a short laptop window.
    // Seen down to the end page's own bottom edge, above Close, or the window's when that comes first.
    const seen = Math.min(innerHeight, document.querySelector('.practice-end').getBoundingClientRect().bottom);
    return { lastBottom: Math.round(last.bottom), x: Math.round(row.x + row.width / 2), y: Math.round(Math.min(row.y + row.height / 2, innerHeight / 2)), height: Math.round(seen) };
  };
  const before = await page.evaluate(where);
  assert.ok(before.lastBottom > before.height, `the end is longer than the room it has here (${before.lastBottom} > ${before.height})`);
  await shot(page, 'practice-end-before');
  for (let i = 0; i < 5; i++) {
    await page.mouse('mouseWheel', before.x, before.y, { deltaX: 0, deltaY: 300 });
    await page.settled();
  }
  const after = await page.evaluate(where);
  await shot(page, 'practice-end-after');
  // Scrolled, and as far as it goes: with a shorter end page (PR 672's one-line counts) less than 100 px is all there is.
  const scrolledAway = before.lastBottom - after.lastBottom;
  assert.ok(scrolledAway > 50 && (scrolledAway >= 100 || after.lastBottom <= after.height + 1), `the wheel scrolls the end (its last part from ${before.lastBottom} to ${after.lastBottom}, window ${after.height})`);
  // One scroller, and no scroll bar across (a rough edge).
  const boxes = await page.evaluate(() =>
    ['.practice-content > .modal-body', '.practice-end'].map((s) => {
      const el = document.querySelector(s);
      const edge = el.getBoundingClientRect().left + el.clientWidth;
      const wide = [...el.querySelectorAll('*')].filter((c) => c.getBoundingClientRect().right > edge + 1).map((c) => c.className).slice(0, 6);
      return { s, across: el.scrollWidth - el.clientWidth, down: el.scrollHeight - el.clientHeight, wide };
    }),
  );
  for (const box of boxes) assert.ok(box.across <= 0, `${box.s} does not scroll across (${box.across} px wider than it: ${box.wide})`);
  assert.equal(boxes.filter((box) => box.down > 0).length, 1, `one box scrolls down: ${JSON.stringify(boxes)}`);
}

/** Answer the practice card on screen, one press at a time, until the session has one more answer kept. */
async function answerOneCard(page) {
  const before = await page.evaluate(() => JSON.parse(localStorage.getItem('hilight-practice-paused') ?? '{}').es?.session.log.length ?? 0);
  for (let i = 0; i < 6; i++) {
    const state = await page.waitFor(
      () => (document.querySelector('.practice-end') ? 'end' : document.querySelector('.practice-next:not(:disabled)') ? 'next' : document.querySelector('.practice-choice:not(:disabled)') ? 'pick' : document.querySelector('.practice-show') ? 'show' : document.querySelector('.practice-knew') ? 'answer' : null),
      { timeout: 10_000, message: 'a card or the end' },
    );
    if (state === 'end') return;
    const selector = { pick: '.practice-choice', next: '.practice-next', show: '.practice-show', answer: '.practice-knew' }[state];
    const rect = await page.evaluate((s) => window.__e2e.rect(document.querySelector(s)), selector);
    await page.click(rect.x, rect.y);
    await page.settled({ atLeast: 200 });
    const now = await page.evaluate(() => JSON.parse(localStorage.getItem('hilight-practice-paused') ?? '{}').es?.session.log.length ?? 0);
    if (now > before) return;
  }
}

async function closePractice(page) {
  // Mid-session the row where Close was steps back to Practice's start first (Ane, 10 Dec).
  if (await page.evaluate(() => document.querySelector('.practice-content .frame-last-back-only') !== null)) {
    await page.clickButton('Practice', { within: '.practice-content .frame-last' });
    await page.waitFor(() => document.querySelector('.practice-content .practice-sources'), { message: "Practice's start" });
  }
  await page.clickButton('Close', { within: '.practice-content' });
  await page.waitFor(() => !document.querySelector('.practice-content[open], .practice-column'), { message: 'practice closed' });
}

/** R16 P1: a practice session left halfway can be gone on with, from the next card, and is forgotten at its end. */
export async function phonePracticeLeftHalfwayGoesOn(ctx) {
  const page = await openTestBook(ctx);
  for (const word of ['casa', 'río', 'hablaba']) {
    await page.markWord(word);
    await page.waitFor((w) => window.__e2e.levelsOf(w)[0] === '1', { message: `"${word}" set to learning` }, word);
  }
  await page.openPlace('Practice');
  await page.waitFor(() => document.querySelector('.practice-content .practice-sources'), { message: 'the start screen' });
  assert.equal(await page.evaluate(() => document.querySelector('.practice-resume')), null, 'nothing to go on with yet');
  await page.clickButton('Words due today', { within: '.practice', partial: true });
  await page.clickButton('Start with 3 words', { within: '.practice' });
  await answerOneCard(page);
  await closePractice(page);

  await page.openPlace('Practice');
  await page.waitFor(() => document.querySelector('.practice-resume'), { message: 'Go on where you stopped' });
  assert.match(await page.evaluate(() => document.querySelector('.practice-resume').textContent), /Go on where you stopped1 of 3 words done/);
  await shot(page, 'practice-resume');
  await page.clickButton('Go on where you stopped', { within: '.practice', partial: true });
  await page.waitFor(() => document.querySelector('.practice-card'), { message: 'the next card' });
  for (let i = 0; i < 6 && !(await page.evaluate(() => document.querySelector('.practice-end'))); i++) await answerOneCard(page);
  await page.waitFor(() => document.querySelector('.practice-end'), { message: "the session's end" });
  assert.match(await page.evaluate(() => document.querySelector('.practice-end').textContent), /3 words/, 'the end counts all three words, before and after the break');
  await closePractice(page);
  await page.openPlace('Practice');
  await page.waitFor(() => document.querySelector('.practice-content .practice-sources'), { message: 'the start screen again' });
  assert.equal(await page.evaluate(() => document.querySelector('.practice-resume')), null, 'a finished session is not offered again');
  await page.close();
}
