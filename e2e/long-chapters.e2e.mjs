/**
 * Long chapters lay out their far paragraphs late (src/reader/late-layout.ts). In Safari, which has no scroll
 * anchoring, a paragraph above the screen that took its real height as the reader scrolled back up moved the text
 * under the finger (Ane on her iPhone, 6 Dec 2026). These run Safari's path in Chrome, with the full-size book
 * reopened at the well-used reader's place, and check that the text never jumps while scrolling back up: from the
 * place, and after a jump far down past paragraphs never drawn (a fast fling, or the scroll bar dragged).
 * Timings are measured apart: node e2e/run.mjs --files=long-chapter-probe.e2e.mjs
 */
import assert from 'node:assert/strict';
import { PHONE, openFullReader, settle } from './lib/full-reader.mjs';
import { SAFARI, jumpsScrollingUp } from './lib/late-layout.mjs';

export const knownDefects = {};

/** The most a word on screen may move beyond the scroll in one step: rounding. */
const MOST_PX = 2;

async function reopenedInSafarisWay(ctx) {
  const page = await openFullReader(ctx, PHONE);
  await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: SAFARI });
  await page.reload({ timeout: 30_000 });
  await page.waitForBook({ timeout: 60_000 });
  await page.waitFor(() => !window.__e2e.busy(), { timeout: 30_000, message: 'the chapter marked' });
  // Where the word in the middle of the screen is, while the rest of the chapter is laid out below it (late-layout.ts).
  page.wordBeforeTheRest = await page.evaluate(() => {
    const box = window.__e2e.scroller().getBoundingClientRect();
    // The word on the screen's middle line nearest its centre: the very centre may fall between two words or lines.
    const middle = box.top + box.height / 2;
    const centre = box.left + box.width / 2;
    const word = [...window.__e2e.root().querySelectorAll('.hl-word')]
      .map((w) => ({ w, r: w.getBoundingClientRect() }))
      .filter(({ r }) => r.height > 0 && Math.abs(r.top + r.height / 2 - middle) < r.height)
      .sort((a, b) => Math.abs(a.r.top + a.r.height / 2 - middle) - Math.abs(b.r.top + b.r.height / 2 - middle) || Math.abs(a.r.left + a.r.width / 2 - centre) - Math.abs(b.r.left + b.r.width / 2 - centre))[0]?.w;
    window.__middleWord = word;
    return word ? word.getBoundingClientRect().top : null;
  });
  await settle(page, 800);
  assert.equal(await page.evaluate(() => window.__e2e.root().querySelector('#hilight-book[data-hl-long]') !== null), true, 'the chapter is long enough to be laid out late');
  return page;
}

/**
 * Safari draws a paragraph left unlaid only once it is on screen, behind an iPhone's scroll: the text came in chunks,
 * blank and then drawn, while Ane scrolled on (9 Dec 2026). The rest of the chapter is laid out before the reader gets
 * there, below the screen, so the words on screen stay where they are.
 */
export async function safariLaysOutTheRestOfTheChapterBeforeTheReaderScrollsThere(ctx) {
  const page = await reopenedInSafarisWay(ctx);
  const after = await page.evaluate(() => ({
    unlaid: window.__e2e.root().querySelectorAll('#hilight-book[data-hl-long] p:not([data-hl-laid])').length,
    paragraphs: window.__e2e.root().querySelectorAll('#hilight-book p').length,
    top: window.__middleWord?.isConnected ? window.__middleWord.getBoundingClientRect().top : null,
  }));
  assert.equal(after.unlaid, 0, `${after.unlaid} of ${after.paragraphs} paragraphs are still left to be drawn late`);
  assert.ok(page.wordBeforeTheRest !== null && after.top !== null, 'a word in the middle of the screen');
  assert.ok(Math.abs(after.top - page.wordBeforeTheRest) <= MOST_PX, `the text on screen moved ${Math.round(after.top - page.wordBeforeTheRest)} px while the rest was laid out`);
}

/** Scrolling on soon after the chapter opens, the paragraphs two screens ahead are laid out already. */
export async function safariLaysOutTheParagraphsAheadAsTheReaderScrolls(ctx) {
  const page = await openFullReader(ctx, PHONE);
  await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: SAFARI });
  await page.reload({ timeout: 30_000 });
  await page.waitForBook({ timeout: 60_000 });
  // At once, while the chapter's words may still be being marked.
  const ahead = await page.evaluate(async () => {
    const frame = () => new Promise((r) => requestAnimationFrame(() => r()));
    const scroller = window.__e2e.scroller();
    const unlaidAhead = () => {
      const box = scroller.getBoundingClientRect();
      return [...window.__e2e.root().querySelectorAll('#hilight-book[data-hl-long] p:not([data-hl-laid])')].filter((p) => {
        const r = p.getBoundingClientRect();
        return r.height > 0 && r.top < box.bottom + 1.5 * box.height && r.bottom > box.top;
      }).length;
    };
    let worst = 0;
    for (let i = 0; i < 10; i++) {
      scroller.scrollTop += scroller.clientHeight / 2;
      await frame();
      await frame();
      worst = Math.max(worst, unlaidAhead());
    }
    return worst;
  });
  assert.equal(ahead, 0, `${ahead} paragraphs within a screen and a half below were not laid out`);
}

export async function safariScrollingUpFromAReopenedPlaceKeepsTheTextStill(ctx) {
  const page = await reopenedInSafarisWay(ctx);
  const up = await jumpsScrollingUp(page, 12);
  assert.ok(up.worstJump <= MOST_PX, `scrolling up from the place, the text jumped ${up.worstJump} px (steps: ${up.all})`);
}

export async function safariScrollingUpAfterAFarJumpKeepsTheTextStill(ctx) {
  const page = await reopenedInSafarisWay(ctx);
  await page.evaluate(() => {
    const s = window.__e2e.scroller();
    s.scrollTop += 8 * s.clientHeight;
  });
  await settle(page, 600);
  const up = await jumpsScrollingUp(page, 30);
  assert.ok(up.worstJump <= MOST_PX, `scrolling up after a jump far down, the text jumped ${up.worstJump} px (steps: ${up.all})`);
}
