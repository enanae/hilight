/**
 * A grammar pattern given a level in its sheet stays highlighted on the page, whichever way it was opened: W and the
 * number keys on a laptop, the card and the level buttons on a phone, in vertical text too. Ane, 25 Dec 2026: "why does
 * pressing w to see the full phrase and choosing a level to mark that phrase no longer leave the phrase highlighted?"
 */
import assert from 'node:assert/strict';
import { pressPhraseCard } from './lib/phrase-card.mjs';

export const knownDefects = {};

const LAPTOP = { width: 1280, height: 800, mobile: false };

async function open(ctx, book, language, size = {}) {
  const page = await ctx.newPage({ newReaderDefaults: true, formTables: 'real', ...size });
  await page.goto(ctx.appUrl);
  await page.evaluate((lang) => {
    localStorage.setItem('hilight-fetch-ahead', 'off');
    localStorage.setItem('hilight-analysers', JSON.stringify({ [lang]: 'yes' }));
  }, language);
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(book, { timeout: 30_000 });
  await page.waitFor(() => document.querySelector('.language-pack-progress, [data-hl-finishing]') === null, { timeout: 60_000, message: 'the language pack ready' });
  await page.waitForBook();
  return page;
}

const cardShown = (page) => page.waitFor(() => window.__e2e.popup()?.querySelector('button.pattern-card'), { message: "the pattern's card", timeout: 10_000 });
const sheetShown = (page) => page.waitFor(() => window.__e2e.popup()?.querySelector('.pattern-card-head') && window.__e2e.button('Learning', '.hl-popup'), { message: "the pattern's sheet", timeout: 10_000 });

/** The word opened with the mouse, its pattern with W, and Learning given with the number key. */
async function markWithKeys(page, word, nth = 0) {
  const rect = await page.wordRect(word, nth, { scroll: true });
  await page.longPress(rect.x, rect.y);
  await cardShown(page);
  await page.key('w');
  await sheetShown(page);
  await page.key('2');
}

/** The same with a finger: a tap on the word, on its card and on the level. */
async function markWithTaps(page, word) {
  const rect = await page.wordRect(word, 0, { scroll: true });
  await page.click(rect.x, rect.y);
  await cardShown(page);
  await pressPhraseCard(page);
  await sheetShown(page);
  await page.clickButton('Learning', { within: '.hl-popup' });
}

/** Waits until the word wears a drawn highlight of a saved phrase at the level Learning. */
async function highlighted(page, word, when, nth = 0) {
  await page.waitFor(
    (text, at) => {
      const chunk = window.__e2e.words(text)[at]?.closest('.hl-chunk');
      return chunk?.dataset.level === '1' && getComputedStyle(chunk).backgroundImage.includes('gradient');
    },
    { message: `“${word}” highlighted ${when}`, timeout: 5_000 },
    word,
    nth,
  );
}

export async function laptopWAndALevelLeaveAWordOfTwoVerbsHighlighted(ctx) {
  const page = await open(ctx, ctx.books.spanishFueVolando, 'es', LAPTOP);
  await markWithKeys(page, 'fue');
  await highlighted(page, 'fue', 'once marked');
  await page.key('Escape');
  await page.waitFor(() => !window.__e2e.popup(), { message: 'the sheet closed' });
  await highlighted(page, 'fue', 'with the sheet closed');
}

export async function laptopVoidaAndAnInfinitiveStaysHighlightedInOlisinVoinut(ctx) {
  // Ane's screenshot, 25 Dec: "voida + infinitive" at "olisin voinut suunnitella", Learning chosen, no highlight in the text.
  const page = await open(ctx, ctx.books.finnishVoinut, 'fi', LAPTOP);
  await markWithKeys(page, 'olisin', 1);
  await highlighted(page, 'olisin', 'once "olisi + -nut" is marked', 1);
  await page.key('Escape');
  await markWithKeys(page, 'voinut');
  await highlighted(page, 'voinut', 'beside it');
  await highlighted(page, 'olisin', 'still', 1);
}

export async function laptopAPatternThatSharesAWordWithAMarkedOneIsHighlighted(ctx) {
  const page = await open(ctx, ctx.books.chineseSharedWord, 'zh', LAPTOP);
  await markWithKeys(page, '講');
  await highlighted(page, '講', 'once marked');
  await page.key('Escape');
  await markWithKeys(page, '聽');
  await highlighted(page, '聽', 'beside the one marked before');
  await highlighted(page, '講', 'still');
}

export async function phoneACardAndALevelLeaveThePatternHighlighted(ctx) {
  const page = await open(ctx, ctx.books.spanishFueVolando, 'es');
  await markWithTaps(page, 'fue');
  await highlighted(page, 'fue', 'once marked');
}

export async function phoneAPatternInVerticalTextStaysHighlighted(ctx) {
  const page = await open(ctx, ctx.books.japanesePatternVertical, 'ja');
  assert.equal(await page.evaluate(() => getComputedStyle(window.__e2e.scroller()).writingMode), 'vertical-rl');
  await markWithTaps(page, 'ならない');
  await highlighted(page, 'ならない', 'once marked');
  await highlighted(page, 'なりませんでした', 'in its other form');
}

export async function laptopAKoreanPatternStaysHighlighted(ctx) {
  const page = await open(ctx, ctx.books.koreanWant, 'ko', LAPTOP);
  await markWithKeys(page, '싶다');
  await highlighted(page, '싶다', 'once marked');
}
