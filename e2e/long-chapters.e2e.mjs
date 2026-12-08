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
  await settle(page, 800);
  assert.equal(await page.evaluate(() => window.__e2e.root().querySelector('#hilight-book[data-hl-long]') !== null), true, 'the chapter is long enough to be laid out late');
  return page;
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
