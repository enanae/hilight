/**
 * The word and its line stay in view above the phone's word panel (Ane, 10 Dec): when the panel grows under the word,
 * for a sentence translation or anything else, the book moves the word up above it.
 */
import assert from 'node:assert/strict';
import { RecordedDictionary } from './lib/recorded-dictionary.mjs';

export const knownDefects = {};

const DICT = new URL('../tools/first-page-check/recorded/wiktionary.json.gz', import.meta.url).pathname;
const GERMAN = new URL('../public/starters/de.epub', import.meta.url).pathname;
const settle = (page, ms = 400) => page.settled({ atLeast: ms });

/** A browser translator that answers at once with a translation three lines long on a phone. */
const LONG_TRANSLATOR = `Object.defineProperty(globalThis, 'Translator', { configurable: true, value: {
  availability: async () => 'available',
  create: async () => ({ translate: async (text) => 'A translation long enough to take three lines in the panel: ' + text + ' ' + text, destroy() {} }),
} });`;

async function germanPhone(ctx) {
  const page = await ctx.newPage({ width: 375, height: 812, formTables: 'real' });
  page.answerOutside(new RecordedDictionary(DICT).answerer());
  await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: LONG_TRANSLATOR });
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(GERMAN, { timeout: 60_000 });
  await settle(page, 800);
  return page;
}

export async function phoneTranslatingTheSentenceKeepsTheWordAboveThePanel(ctx) {
  const page = await germanPhone(ctx);
  // A word low on the screen, just above where the low panel's top will be.
  const index = 40;
  await page.evaluate((i) => {
    const word = window.__e2e.words()[i];
    word.scrollIntoView({ block: 'start' });
    window.__e2e.scroller().scrollBy({ top: -(innerHeight - 330 - word.getBoundingClientRect().top), behavior: 'instant' });
  }, index);
  await settle(page, 300);
  const at = await page.evaluate((i) => window.__e2e.rect(window.__e2e.words()[i]), index);
  await page.click(at.x, at.y);
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.word-panel-low-gloss'), { message: 'the low word panel' });
  await settle(page, 600);
  const wordBox = () => page.evaluate((i) => window.__e2e.rect(window.__e2e.words()[i]), index);
  const panelTop = () => page.evaluate(() => window.__e2e.popup().getBoundingClientRect().top);
  const before = { word: await wordBox(), top: await panelTop() };
  assert.ok(before.word.bottom < before.top, `the word starts above the panel: ${JSON.stringify(before)}`);
  await page.clickButton('Translate the sentence', { within: '.hl-popup', partial: true });
  await page.waitFor(() => /A translation long enough/.test(window.__e2e.popup()?.textContent ?? ''), { message: 'the translation' });
  await settle(page, 800);
  const after = { word: await wordBox(), top: await panelTop() };
  assert.ok(after.top < before.top - 20, `the panel grew: ${before.top} → ${after.top}`);
  assert.ok(after.word.bottom <= after.top, `the word stays above the panel: word ${JSON.stringify(after.word)}, panel top ${after.top}`);
}

/** Records the book's scroll position every frame from now until `collect` is called. */
const watchScroll = (page) =>
  page.evaluate(() => {
    const seen = [];
    const scroller = window.__e2e.scroller();
    const frame = () => {
      seen.push(Math.round(scroller.scrollTop));
      window.__seenScroll = seen;
      if (!window.__stopWatch) requestAnimationFrame(frame);
    };
    window.__stopWatch = false;
    requestAnimationFrame(frame);
  });
const collect = (page) => page.evaluate(() => ((window.__stopWatch = true), [...new Set(window.__seenScroll)]));

export async function phoneTheBookScrollsSmoothlyToKeepTheWordInView(ctx) {
  // Ane (10 Dec): "a scrolling transition when the text on the reading screen moves both to make space for the panel
  // and to skip from word to word": the book passes through several places on its way, not one jump.
  const page = await germanPhone(ctx);
  await page.setReducedMotion(false);
  const index = 40;
  await page.evaluate((i) => {
    const word = window.__e2e.words()[i];
    word.scrollIntoView({ block: 'start' });
    window.__e2e.scroller().scrollBy({ top: -(innerHeight - 330 - word.getBoundingClientRect().top), behavior: 'instant' });
  }, index);
  await settle(page, 300);
  const at = await page.evaluate((i) => window.__e2e.rect(window.__e2e.words()[i]), index);
  await page.click(at.x, at.y);
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.word-panel-low-gloss'), { message: 'the low word panel' });
  await settle(page, 600);
  // Next word until one is under the panel and the book moves for it.
  let moved = [];
  for (let presses = 0; presses < 12 && moved.length < 2; presses++) {
    await watchScroll(page);
    await page.clickButton('Next word', { within: '.hl-popup' });
    await settle(page, 700);
    moved = await collect(page);
  }
  assert.ok(moved.length >= 4, `the book scrolls through several places to the next word, not at once: ${JSON.stringify(moved)}`);
  const inView = await page.evaluate(() => {
    const popup = window.__e2e.popup();
    const word = popup.querySelector('.word-panel-low-word')?.textContent;
    const shown = [...(window.__e2e.root?.() ?? document).querySelectorAll('.hl-word-fill:not(.hl-word-trail)'), ...document.querySelectorAll('.hl-word-fill:not(.hl-word-trail)')].find((el) => el.getClientRects().length > 0) ?? null;
    return { word, bottom: shown?.getBoundingClientRect().bottom ?? null, top: popup.getBoundingClientRect().top };
  });
  assert.notEqual(inView.bottom, null, 'the word in focus has its fill');
  assert.ok(inView.bottom <= inView.top, `the next word ends above the panel: ${JSON.stringify(inView)}`);
}

const LAPTOP = { width: 1440, height: 780, mobile: false };

/** The open word, the page it is on and its card, and how far the book is scrolled. */
const laptopView = (page) =>
  page.evaluate(() => {
    const box = (el) => {
      const { top, bottom, left, right } = el.getBoundingClientRect();
      return { top, bottom, left, right };
    };
    const word = window.__e2e.openWord();
    return { text: word.textContent, word: box(word), page: box(window.__e2e.scroller()), card: box(window.__e2e.popup()), scrolled: window.__e2e.scroller().scrollTop };
  });

/** Opens the card on the last word whose line is whole on the screen, with the next line cut by the footline. */
async function openLastWholeWord(page) {
  const at = await page.evaluate(() => {
    const h = window.__e2e;
    const words = h.words();
    const foot = h.scroller().getBoundingClientRect().bottom;
    const next = words.findIndex((word, i) => i > 0 && word.getBoundingClientRect().top > Math.max(foot, words[i - 1].getBoundingClientRect().bottom));
    const line = words[next].getBoundingClientRect();
    // Only the top 6 px of the next line are above the footline.
    h.scroller().scrollBy({ top: line.top + 6 - h.scroller().getBoundingClientRect().bottom, behavior: 'instant' });
    return h.rect(words[next - 1]);
  });
  await settle(page, 300);
  await page.rightClick(at.x, at.y);
  await page.waitFor(() => window.__e2e.popup(), { message: 'the word card' });
  await settle(page, 500);
}

export async function laptopNextWordScrollsToALineTheFootlineCuts(ctx) {
  // Ane, 27 Dec 2026: "why is the page not scrolling when i press next word so i can see the word in its context".
  const page = await ctx.newPage(LAPTOP);
  await page.goto(ctx.appUrl);
  await page.evaluate(() => localStorage.setItem('hilight-word-mode-all-words', 'on'));
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  await settle(page, 800);
  await openLastWholeWord(page);
  const before = await laptopView(page);
  await page.key('n');
  await settle(page, 500);
  const after = await laptopView(page);
  assert.notEqual(after.text, before.text, 'Next word opened another word');
  assert.ok(after.scrolled > before.scrolled, `the page scrolls: ${JSON.stringify({ before, after })}`);
  const lineHeight = after.word.bottom - after.word.top;
  assert.ok(after.word.top - after.page.top > 2 * lineHeight && after.page.bottom - after.word.bottom > 2 * lineHeight, `there is text in view before and after the word's line: ${JSON.stringify(after)}`);
  const { word, card } = after;
  assert.ok(card.bottom <= word.top || card.top >= word.bottom || card.right <= word.left || card.left >= word.right, `the card is clear of the word: ${JSON.stringify(after)}`);
}
