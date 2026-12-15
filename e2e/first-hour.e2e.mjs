/**
 * A brand-new reader's first hour (first-hour walk, 9 Dec 2026): the free Spanish book from the start page, "New to
 * Spanish", the title page, then the first chapter.
 *
 * - A free book from the start page opens with no "Opened at … Skipped 1 page before it." line: HiLight chose its
 *   first page itself, so nothing differs from what the reader picked.
 * - A beginner's first chapter end has nothing to look over before anything is marked (Mark the rest is not offered
 *   to a reader new to the language), so it shows no empty sheet and no "Hide your words and what’s next".
 * - "Open the book" waits for an answer and says why on the line above it, as every greyed-out main button does.
 * - The start page's pinned band fades the page out above it, as every pinned band does, instead of cutting it off.
 * - Practice opens on the warm-up for the next pages only when it has at least 3 words; after three first marks the
 *   reader is offered all three.
 */
import assert from 'node:assert/strict';
import { answerSetup, setupButton, startFromTitlePage, waitForSetup } from './lib/before-reading.mjs';

export const knownDefects = {};

async function firstBook(ctx, checks = null) {
  const page = await ctx.newPage({ firstVisit: true, sortFirst: true, titlePage: true });
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('[aria-label^="Language you are learning"]'), { message: 'the start page' });
  await page.evaluate(() => document.querySelector('[aria-label^="Language you are learning"]').click());
  await page.waitFor(() => document.querySelector('.ink-menu'), { message: 'the language menu' });
  await page.evaluate(() => [...document.querySelectorAll('.ink-menu button, .ink-menu [role^=menuitem]')].find((x) => x.textContent.trim().startsWith('Spanish')).click());
  await page.waitFor(() => document.querySelector('[aria-label^="Language you are learning"]')?.textContent.includes('Spanish'), { message: 'Spanish chosen' });
  await page.clickButton('Start with this book', { partial: true });
  if (checks) await checks(page);
  await answerSetup(page, 'New to');
  await startFromTitlePage(page);
  await page.waitFor(() => !window.__e2e.busy() && window.__e2e.words().length > 0, { message: 'the first chapter' });
  return page;
}

const chapterEnd = () => {
  const end = window.__e2e.root().querySelector('.hl-chapter-end');
  return end && { text: end.textContent, toggle: end.querySelector('.hl-end-toggle')?.textContent.trim() ?? null, open: end.querySelector('.hl-end-open')?.getBoundingClientRect().height ?? 0 };
};

export async function phoneOpenTheBookSaysWhyItWaits(ctx) {
  await firstBook(ctx, async (page) => {
    await waitForSetup(page);
    const reason = () => document.querySelector('dialog.before-page[open] .reason-line')?.textContent ?? null;
    assert.equal(await page.evaluate(reason), 'Choose how much Spanish you know first', 'the reason under a greyed Open the book');
    assert.equal((await setupButton(page, 'Open the book')).disabled, true);
    const answer = await setupButton(page, 'New to');
    await page.click(answer.x, answer.y);
    await page.waitFor(() => document.querySelector('dialog.before-page[open] .reason-line')?.textContent === '', { message: 'no reason once it can be pressed' });
  });
}

export async function phoneStartPageBandIsACardWithAHardEdge(ctx) {
  const page = await ctx.newPage({ firstVisit: true });
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('.start-band'), { message: 'the band' });
  const edge = await page.evaluate(() => {
    const band = document.querySelector('.start-band');
    const before = getComputedStyle(band, '::before');
    return {
      position: getComputedStyle(band).position,
      image: before.backgroundImage,
      height: parseFloat(before.height),
      bandHeight: band.getBoundingClientRect().height,
      radius: parseFloat(before.borderTopLeftRadius),
    };
  });
  assert.equal(edge.position, 'sticky');
  // Hard edges since PR 969 (Ane, 15 Dec: the fade above the band looked blurred), no gradient. Since PR 985 the band
  // is a darker card lying on the page, rounded at its top (pinned-band.css).
  assert.equal(edge.image, 'none', 'no fade above the band');
  assert.ok(Math.abs(edge.height - edge.bandHeight) < 1, `the card covers the band (${edge.height} of ${edge.bandHeight} px)`);
  assert.ok(edge.radius > 0, 'rounded at its top');
}

export async function phoneFreeBookOpensWithNoSkippedLineAndAnEmptyChapterEndOffersNothing(ctx) {
  const page = await firstBook(ctx);
  const end = await page.waitFor(chapterEnd, { message: 'the chapter end' });
  // The book's text, with the rows of its own placed in the page (each in a shadow root of its own).
  const text = await page.evaluate(() => {
    const all = (node) => [...node.querySelectorAll('*')].map((e) => (e.shadowRoot ? all(e.shadowRoot) : '')).join(' ') + node.textContent;
    return all(window.__e2e.root());
  });
  assert.doesNotMatch(text, /Skipped \d+ pages? before it/, 'no line about a skipped page in the free book');
  assert.equal(end.toggle, null, `nothing to look over before a word is marked (${end.toggle})`);
  assert.equal(end.open, 0, 'no empty sheet');
}

export async function phonePracticeAfterThreeFirstMarksOffersAllThree(ctx) {
  const page = await firstBook(ctx);
  for (const i of [3, 9, 15]) {
    const word = await page.evaluate((n) => { const s = window.__e2e.words()[n]; const r = s.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, text: s.textContent }; }, i);
    await page.click(word.x, word.y);
    await page.waitFor(() => window.__e2e.popup() !== null, { message: `the panel for ${word.text}` });
    // The second level button: Learning.
    const learning = await page.evaluate(() => { const b = window.__e2e.popup().querySelectorAll('.level-band button, .levels button')[1]; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    await page.click(learning.x, learning.y);
    await page.key('Escape');
    await page.waitFor(() => window.__e2e.popup() === null, { message: 'the panel closed' });
  }
  await page.openPlace('Practice');
  const main = await page.waitFor(() => document.querySelector('.practice-start')?.textContent.trim() ?? null, { message: 'the start button' });
  assert.doesNotMatch(main, /Warm up with 1 word/, `not a warm-up of one word (${main})`);
  assert.match(main, /3 words/, `all three marked words (${main})`);
}
