/**
 * A brand-new reader's first hour (first-hour walk, 9 Dec 2026): the free Spanish book from the start page, which
 * opens at its first line, with no question and no title page before it (interviews, 24 Dec 2026).
 *
 * - A free book from the start page opens with no "Opened at … Skipped 1 page before it." line: HiLight chose its
 *   first page itself, so nothing differs from what the reader picked.
 * - The first chapter end, before anything is marked, offers to mark the chapter's unknown words, or to check them.
 * - The start page's pinned band fades the page out above it, as every pinned band does, instead of cutting it off.
 * - Practice opens on the warm-up for the next pages only when it has at least 3 words; after three first marks the
 *   reader is offered all three.
 */
import assert from 'node:assert/strict';
import { titlePage } from './lib/before-reading.mjs';

export const knownDefects = {};

async function firstBook(ctx) {
  const page = await ctx.newPage({ firstVisit: true, sortFirst: true, titlePage: true });
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('[aria-label^="Language you are learning"]'), { message: 'the start page' });
  await page.evaluate(() => document.querySelector('[aria-label^="Language you are learning"]').click());
  await page.waitFor(() => document.querySelector('.ink-menu'), { message: 'the language menu' });
  await page.evaluate(() => [...document.querySelectorAll('.ink-menu button, .ink-menu [role^=menuitem]')].find((x) => x.textContent.trim().startsWith('Spanish')).click());
  await page.waitFor(() => document.querySelector('[aria-label^="Language you are learning"]')?.textContent.includes('Spanish'), { message: 'Spanish chosen' });
  await page.clickButton('Start with a free book', { partial: true });
  await page.waitFor(() => !window.__e2e.busy() && window.__e2e.words().length > 0, { message: 'the first chapter' });
  return page;
}

const chapterEnd = () => {
  const end = window.__e2e.root().querySelector('.hl-chapter-end');
  return end && { text: end.textContent, toggle: end.querySelector('.hl-end-toggle')?.textContent.trim() ?? null, open: end.querySelector('.hl-end-open')?.getBoundingClientRect().height ?? 0 };
};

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

export async function phoneFreeBookOpensAtItsFirstLineAndItsChapterEndSaysWhatItOffers(ctx) {
  const page = await firstBook(ctx);
  assert.equal(await page.evaluate(() => window.__e2e.firstVisible()?.textContent), 'Me', 'the first line of the first story');
  assert.equal(await page.evaluate(titlePage), null, 'no title page before it');
  const end = await page.waitFor(chapterEnd, { message: 'the chapter end' });
  // The book's text, with the rows of its own placed in the page (each in a shadow root of its own).
  const text = await page.evaluate(() => {
    const all = (node) => [...node.querySelectorAll('*')].map((e) => (e.shadowRoot ? all(e.shadowRoot) : '')).join(' ') + node.textContent;
    return all(window.__e2e.root());
  });
  assert.doesNotMatch(text, /Skipped \d+ pages? before it/, 'no line about a skipped page in the free book');
  // The very first chapter end is open already.
  assert.ok(end.open > 0, 'what it offers is open');
  assert.match(end.text, /Mark them Known/, 'the unknown words can be marked together');
  assert.match(end.text, /Check them one by one/, 'or one by one');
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

/** Contents of the free book says where each reading level starts, above its first story. */
export async function phoneContentsNamesTheLevelsOfTheStories(ctx) {
  const page = await firstBook(ctx);
  await page.openPlace('Contents');
  const levels = await page.waitFor(
    () => {
      const found = [...document.querySelectorAll('.toc-level')].map((level) => [level.textContent.trim(), level.parentElement.querySelector('.toc-number')?.textContent.trim()]);
      return found.length > 0 ? found : null;
    },
    { message: 'the levels in Contents' },
  );
  assert.deepEqual(levels, [['Reading level 1 (easiest)', '1'], ['Reading level 2', '6'], ['Reading level 3', '16'], ['Reading level 4', '24'], ['Reading level 5', '28']]);
}
