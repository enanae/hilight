/** Text from right to left, and vertical text: how it is laid out, and that a pressed word stays in view. */
import assert from 'node:assert/strict';
import { usableVerticalFont } from './lib/vertical-font.mjs';
import { open, PHONE, press, shot, slide } from './lib/open-counting-lookups.mjs';

export const knownDefects = {};

export async function arabicIsAlignedAndDirected(ctx) {
  const page = await open(ctx, { book: ctx.books.arabic });
  // The popup's header.
  await press(page, 'الولد');
  const head = await page.evaluate(() => {
    const word = window.__e2e.popup().querySelector('.word-panel-low-word');
    const main = word.parentElement.getBoundingClientRect();
    const range = document.createRange();
    range.selectNodeContents(word);
    const text = range.getBoundingClientRect();
    return { dir: getComputedStyle(word).direction, gapRight: main.right - text.right, gapLeft: text.left - main.left };
  });
  assert.equal(head.dir, 'rtl', 'the headword runs right to left');
  // The header holds the word at its own width, before ▶ (the locked panel): the whole word shows.
  assert.ok(head.gapRight >= -0.5 && head.gapLeft >= -0.5, `the whole headword shows (${JSON.stringify(head)})`);
  await shot(page, 'phone-10-arabic-popup');
  // (A tap between two words looks for left-to-right neighbours: the close button instead.)
  await page.clickButton('Close', { within: '.hl-popup' });
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'closed' });
  // The phrase on its low panel runs right to left too.
  await slide(page, 'كان', 3);
  const phrase = await page.waitFor(() => {
    const h = window.__e2e.popup()?.querySelector('.word-panel-low-word');
    return h && getComputedStyle(h).direction;
  }, { message: 'the phrase on its line' });
  assert.equal(phrase, 'rtl', 'the phrase runs right to left');
  await shot(page, 'phone-10-arabic-phrase-sheet');
  await page.clickButton('Close', { within: '.hl-popup' });
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'closed' });
  // A practice card.
  await page.markWord('الولد');
  await page.key('Escape');
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'the word panel closed' });
  await page.key('l');
  await page.waitFor(() => document.querySelector('.practice-content:is([open], .practice-column) .practice-sources'), { message: 'the start screen' });
  await page.evaluate(() => document.querySelector('dialog.modal[open] .practice-source:last-of-type').click());
  await page.settled({ atLeast: 300 });
  // Pressed from the keyboard: the dialog opened by a key has focus on its close button; Start is reached with Tab.
  await page.evaluate(() => document.querySelector('dialog.modal[open] .practice-start').focus());
  await page.key('Enter');
  await page.waitFor(() => document.querySelector('dialog.modal[open] .practice-word'), { message: 'a card' });
  const card = await page.evaluate(() => getComputedStyle(document.querySelector('dialog.modal[open] .practice-word')).direction);
  assert.equal(card, 'rtl', 'the card\'s word runs right to left');
  await shot(page, 'phone-10-arabic-practice-card');
}

export async function verticalBookOpensVerticalAndTheWordStaysClear(ctx) {
  // A book made in vertical text opens that way until the reader chooses Across for it (story V4).
  const page = await open(ctx, { book: ctx.books.japanese, settings: { 'hilight-analysers': JSON.stringify({ ja: 'no' }) } });
  assert.equal(await page.evaluate(() => getComputedStyle(window.__e2e.words()[0]).writingMode), 'vertical-rl', 'vertical as the book was made');
  await usableVerticalFont(page);
  // The columns are laid out as whole pages a moment after the text shows (PR 405): measure after that, as layout.e2e does.
  await page.waitFor(() => 'pages' in window.__e2e.scroller().dataset, { message: 'the page turns whole pages' });
  await page.settled({ atLeast: 300 });
  await shot(page, 'phone-10-japanese-vertical');
  // The lowest word of a column on screen. Since whole pages with a foot margin (PRs 400 and 405, 8 Dec) the columns
  // end above the foot margin, a little above the screen's middle on the first page: the lowest word is the one a
  // sheet from the bottom would come closest to.
  const low = await page.evaluate(() => {
    const h = window.__e2e;
    const words = h.words().filter((s) => h.inView(s) && s.dataset.word);
    const r = words.map((s) => ({ s, r: s.getBoundingClientRect() })).filter(({ r }) => r.top > innerHeight * 0.4 && r.height > 0 && r.left > innerWidth * 0.3 && r.right < innerWidth * 0.7).sort((a, b) => b.r.bottom - a.r.bottom)[0];
    if (!r) return null;
    r.s.setAttribute('data-e2e-low', '');
    return { x: r.r.left + r.r.width / 2, y: r.r.top + r.r.height / 2, text: r.s.textContent };
  });
  assert.ok(low, 'a word low in a column');
  await page.longPress(low.x, low.y);
  await page.waitFor(() => window.__e2e.popup(), { message: 'the popup' });
  await page.settled({ atLeast: 500 });
  const overlap = await page.evaluate(() => {
    const w = window.__e2e.root().querySelector('[data-e2e-low]').getBoundingClientRect();
    const p = window.__e2e.popup().getBoundingClientRect();
    return { word: [w.top, w.bottom], popup: [p.top, p.bottom], covered: w.bottom > p.top && w.top < p.bottom && w.right > p.left && w.left < p.right };
  });
  assert.equal(overlap.covered, false, `the word is clear of the sheet (${JSON.stringify(overlap)})`);
  await shot(page, 'phone-10-japanese-vertical-low-word');
}

/**
 * The first tap in a vertical book on a phone, before the low panel's height is known: the panel drawn taller than
 * first guessed shortens the columns (VR1), and the words before the tapped one take more of them. The tapped word
 * stays on screen (red team 21 Dec, S-1: on a 393 × 659 phone the last word on screen moved off the left edge).
 */
export async function verticalFirstTapKeepsTheWordOnScreen(ctx) {
  // With the language pack, as a reader who said yes to it: its panel is the taller one.
  const page = await open(ctx, { book: null, size: { width: 393, height: 659 }, settings: { 'hilight-analysers': JSON.stringify({ ja: 'yes' }) } });
  await page.openBook(ctx.books.japanese, { timeout: 60_000 });
  await page.waitFor(() => document.querySelector('.language-pack-progress, [data-hl-finishing]') === null, { timeout: 120_000, message: 'the language pack ready' });
  await usableVerticalFont(page);
  await page.waitFor(() => 'pages' in window.__e2e.scroller().dataset, { message: 'the page turns whole pages' });
  await page.settled({ quietMs: 500 });
  assert.equal(await page.evaluate(() => localStorage.getItem('hilight-low-panel-height')), null, 'the panel not drawn yet');
  // The last unknown word on screen, in the column furthest left: the one that moves furthest when the columns before
  // it take more room.
  const target = await page.evaluate(() => {
    const h = window.__e2e;
    const words = h.words().filter((s) => h.inView(s) && s.dataset.level === '0');
    const w = words[words.length - 1];
    const r = w.getBoundingClientRect();
    // Found again by its text and its place among words of the same text: the spans are drawn again around the tap.
    const nth = h.words().filter((s) => s.textContent === w.textContent).indexOf(w);
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, text: w.textContent, nth };
  });
  await page.click(target.x, target.y);
  await page.waitFor(() => window.__e2e.popup(), { message: 'the popup' });
  await page.settled({ quietMs: 800 });
  const after = await page.evaluate((t) => {
    const w = window.__e2e.words().filter((s) => s.textContent === t.text)[t.nth];
    const r = w.getBoundingClientRect();
    return { left: r.left, right: r.right, inView: window.__e2e.inView(w), stored: localStorage.getItem('hilight-low-panel-height') };
  }, target);
  assert.notEqual(after.stored, null, 'the panel was drawn and its height kept');
  assert.ok(after.left >= 0 && after.right <= 393 && after.inView, `"${target.text}" stays on screen (${JSON.stringify(after)})`);
}

/**
 * The page of a vertical book stays as it is from word to word: once the panel of a word with a line for its ending has
 * been drawn, a word without one, a word with a reading and a word in a phrase rearrange nothing (24 Dec 2026: the
 * columns were as short as each word's panel was tall, and the whole page was laid out again at nearly every new word).
 */
export async function verticalPageStaysStillFromWordToWord(ctx) {
  const page = await open(ctx, { book: null, size: PHONE, settings: { 'hilight-analysers': JSON.stringify({ ja: 'yes' }) } });
  await page.openBook(ctx.books.japanese, { timeout: 60_000 });
  await page.waitFor(() => document.querySelector('.language-pack-progress, [data-hl-finishing]') === null, { timeout: 120_000, message: 'the language pack ready' });
  await usableVerticalFont(page);
  await page.waitFor(() => 'pages' in window.__e2e.scroller().dataset, { message: 'the page turns whole pages' });
  await page.settled({ quietMs: 500 });
  const step = async (n) => {
    const at = await page.evaluate((i) => {
      const words = window.__e2e.words().filter((w) => window.__e2e.inView(w) && w.dataset.word);
      const r = words[Math.min(i, words.length - 1)].getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }, n);
    await page.click(at.x, at.y);
    await page.waitFor(() => window.__e2e.popup(), { message: 'the popup' });
    await page.settled({ quietMs: 500 });
    return page.evaluate(() => {
      const popup = window.__e2e.popup();
      const lowest = Math.max(...window.__e2e.words().filter((w) => window.__e2e.inView(w, true)).map((w) => w.getBoundingClientRect().bottom));
      return { columns: window.__e2e.scroller().clientHeight, panel: Math.round(popup.getBoundingClientRect().height), covered: lowest > popup.getBoundingClientRect().top };
    });
  };
  const seen = [];
  for (let n = 0; n < 24; n += 2) seen.push(await step(n));
  assert.ok(seen.every((s) => !s.covered), `no panel covers a word (${JSON.stringify(seen)})`);
  assert.ok(new Set(seen.map((s) => s.panel)).size > 1, 'panels of different heights were opened');
  const changes = seen.slice(1).filter((s, i) => s.columns !== seen[i].columns).length;
  assert.ok(changes <= 1, `the columns keep their length from word to word (${JSON.stringify(seen)})`);
}
