/**
 * The word panel growing while it is open, as four simulated readers met it (25 Dec 2026): on a laptop the page jumped
 * up under it, on a phone it came to stand over the word it was opened for, and a line of grammar too long for it was cut.
 * And the laptop card going from a word to the whole phrase with W, which jumped to the line's other side (Ane, that day).
 */
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { epub, paragraphs } from './fixtures/books.mjs';
import { pointsAlong } from './lib/points.mjs';
import { RecordedDictionary } from './lib/recorded-dictionary.mjs';

const DICT = new URL('../tools/first-page-check/recorded/wiktionary.json.gz', import.meta.url).pathname;
const starter = (language) => new URL(`../public/starters/${language}.epub`, import.meta.url).pathname;
const PHONE = { width: 393, height: 660 };
const LAPTOP = { width: 1280, height: 800, mobile: false };

/** A browser translator that answers at once with a translation several lines long. */
const LONG_TRANSLATOR = `Object.defineProperty(globalThis, 'Translator', { configurable: true, value: {
  availability: async () => 'available',
  create: async () => ({ translate: async () => 'A translation long enough to take several lines on the card, however wide it is. '.repeat(2), destroy() {} }),
} });`;

/** The free book of a language whose words are told apart by its language pack. */
async function openWithPack(ctx, language) {
  const page = await ctx.newPage({ ...PHONE, formTables: 'real' });
  page.answerOutside(new RecordedDictionary(DICT).answerer());
  await page.goto(ctx.appUrl);
  await page.evaluate((lang) => localStorage.setItem('hilight-analysers', JSON.stringify({ [lang]: 'yes' })), language);
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(starter(language), { timeout: 60_000 });
  await page.waitFor(() => !document.querySelector('.hl-loading-overlay.first'), { timeout: 60_000, message: 'the loading page lifted' });
  await page.settled({ atLeast: 600 });
  return page;
}

const wordAndPanel = (page) =>
  page.evaluate(() => {
    const word = window.__e2e.openWord().getBoundingClientRect();
    return { text: window.__e2e.openWord().textContent, bottom: word.bottom, panelTop: window.__e2e.popup().getBoundingClientRect().top };
  });

export async function phoneALongGrammarLineShowsWhole(ctx) {
  const page = await openWithPack(ctx, 'ja');
  await page.waitFor(() => window.__e2e.words('読んであげよう').length > 0, { message: 'the verb with its endings', timeout: 20_000 });
  const word = await page.wordRect('読んであげよう', 0, { scroll: true });
  await page.click(word.x, word.y);
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.word-panel-low-parts')?.textContent.includes('try to'), { message: 'the line on the verb\'s endings', timeout: 10_000 });
  await page.settled({ atLeast: 400 });
  const cut = await page.evaluate(() => {
    const panel = window.__e2e.popup();
    // The line's own box can run past the panel with its words, so they are held against the panel's edge.
    const edge = panel.getBoundingClientRect().right;
    return [...panel.querySelectorAll('.word-panel-low-part-meaning')].filter((meaning) => meaning.getBoundingClientRect().right > edge).map((meaning) => meaning.textContent);
  });
  assert.deepEqual(cut, [], 'every ending shows whole');
  const { bottom, panelTop } = await wordAndPanel(page);
  assert.ok(bottom <= panelTop, `the word stays clear of the taller panel: ${bottom} and ${panelTop}`);
}

export async function phoneAWordNearAShortChaptersEndStaysClearOfATallPanel(ctx) {
  const page = await openWithPack(ctx, 'zh');
  await page.goToChapter('數數動物');
  await page.settled({ atLeast: 600 });
  // As little under the text as a chapter has once its questions are answered.
  await page.evaluate(() => {
    const style = document.createElement('style');
    style.textContent = '.hl-end-card { display: none !important; }';
    window.__e2e.root().append(style);
    const scroller = window.__e2e.scroller();
    scroller.scrollTop = scroller.scrollHeight;
  });
  await page.settled({ atLeast: 300 });
  const lion = await page.evaluate(() => window.__e2e.rect(window.__e2e.words('獅子').at(-1)));
  await page.click(lion.x, lion.y);
  await page.waitFor(() => window.__e2e.popup(), { message: 'the word panel' });
  await page.settled({ atLeast: 500 });
  await page.clickButton('Next word', { within: '.hl-popup' });
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.pattern-card'), { message: 'the card of the pattern 和…一起' });
  await page.settled({ atLeast: 800 });
  const { text, bottom, panelTop } = await wordAndPanel(page);
  assert.equal(text, '一起');
  assert.ok(bottom <= panelTop, `the word stays above the panel: it ends at ${bottom}, the panel starts at ${panelTop}`);
  await page.clickButton('Close', { within: '.hl-popup' });
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'the panel closed' });
  const pageEnd = () => page.evaluate(() => window.__e2e.scroller().scrollHeight);
  const withRoom = await pageEnd();
  await page.evaluate(() => (window.__e2e.scroller().scrollTop = 0));
  await page.settled({ atLeast: 300 });
  assert.ok((await pageEnd()) < withRoom, 'scrolled up again, the page gives back the room it was given');
}

const scrolled = (page) => page.evaluate(() => window.__e2e.scroller().scrollTop);

/** Opens the card on a word in the middle of a laptop's screen. */
async function openCardInTheMiddle(page, word) {
  await page.evaluate((text) => {
    const span = window.__e2e.words(text)[0];
    window.__e2e.scroller().scrollBy({ top: span.getBoundingClientRect().top - 0.4 * innerHeight, behavior: 'instant' });
  }, word);
  await page.settled({ atLeast: 300 });
  const at = await page.wordRect(word);
  await page.rightClick(at.x, at.y);
}

export async function laptopThePageStaysWhereItIsAsALateLineArrives(ctx) {
  const page = await ctx.newPage({ ...LAPTOP, formTables: 'real' });
  const release = page.holdRequests('/forms/');
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await openCardInTheMiddle(page, 'hablaba');
  await page.waitFor(() => /to speak/.test(window.__e2e.popup()?.textContent ?? ''), { message: 'the definition' });
  await page.settled({ atLeast: 400 });
  const before = await scrolled(page);
  release();
  await page.waitFor(() => /was doing/.test(window.__e2e.popup()?.textContent ?? ''), { message: 'the line on the verb\'s form', timeout: 15_000 });
  await page.settled({ atLeast: 400 });
  assert.equal(await scrolled(page), before, 'the page does not move');
}

export async function laptopThePageMovesSmoothlyForTheSentencesTranslation(ctx) {
  const page = await ctx.newPage(LAPTOP);
  await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: LONG_TRANSLATOR });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await openCardInTheMiddle(page, 'hablaba');
  await page.waitFor(() => /to speak/.test(window.__e2e.popup()?.textContent ?? ''), { message: 'the definition' });
  await page.settled({ atLeast: 600 });
  await page.setReducedMotion(false);
  const button = () => page.evaluate(() => window.__e2e.popup().querySelector('.word-panel-low-translate').getBoundingClientRect().top);
  const before = await button();
  await page.evaluate(() => {
    const scroller = window.__e2e.scroller();
    window.__places = [scroller.scrollTop];
    const look = () => {
      if (window.__places.at(-1) !== scroller.scrollTop) window.__places.push(scroller.scrollTop);
      requestAnimationFrame(look);
    };
    look();
  });
  await page.clickButton('Translate the sentence', { within: '.hl-popup' });
  await page.settled({ atLeast: 1000 });
  const places = await page.evaluate(() => window.__places);
  assert.ok(places.at(-1) > places[0], `the page makes room for the translation: ${places}`);
  const steps = places.slice(1).map((place, i) => place - places[i]);
  assert.ok(Math.max(...steps) < 0.7 * (places.at(-1) - places[0]), `it moves there in several steps, not in one jump: ${places}`);
  assert.ok(Math.abs((await button()) - before) <= 1, 'Translate the sentence stays under the pointer');
  const { bottom, panelTop } = await wordAndPanel(page);
  assert.ok(bottom <= panelTop, `the word ends up clear of the card: ${bottom} and ${panelTop}`);
}

/** Paragraphs with "tratando de pasar" at every place along a line, so that some of them go over two lines. Each is in
 *  a sentence of several lines: the word's card keeps clear of it and goes above, where the phrase's went below. */
function patternBook(ctx) {
  const text = Array.from({ length: 40 }, (_, i) => `${'Luego '.repeat((i % 20) + 1)}seguía tratando de pasar la tarde aquí${', y luego se fue a casa'.repeat(12)}.`);
  const path = join(ctx.tempDir('patterns'), 'patterns.epub');
  writeFileSync(path, epub({ id: 'patterns', title: 'Patrones', author: 'x', lang: 'es', toc: [{ label: 'Uno', href: 'c0.xhtml' }], sections: [{ file: 'c0.xhtml', title: 'Uno', body: `<h2>Uno</h2>\n${paragraphs(text)}` }] }));
  return path;
}

/** Brings a "tratando de pasar", whole on a line or over two, to `share` of the window's height; which one it is. */
const bringPattern = (page, share, overTwoLines) =>
  page.evaluate(
    (at, two) => {
      const h = window.__e2e;
      const ends = h.words('pasar');
      const n = h.words('tratando').findIndex((word, i) => i > 14 && ends[i].getBoundingClientRect().top > word.getBoundingClientRect().bottom === two);
      h.scroller().scrollBy({ top: h.words('tratando')[n].getBoundingClientRect().top - at * innerHeight, behavior: 'instant' });
      return n;
    },
    share,
    overTwoLines,
  );

/** The page's place, the card, and the phrase it is about, on screen. */
const cardAtPattern = (page, n) =>
  page.evaluate((i) => {
    const h = window.__e2e;
    const card = h.popup().getBoundingClientRect();
    const [first, last] = [h.words('tratando')[i], h.words('pasar')[i]].map((word) => word.getBoundingClientRect());
    return { scrolled: h.scroller().scrollTop, left: card.left, top: card.top, bottom: card.bottom, first: { top: first.top, bottom: first.bottom }, last: { top: last.top, bottom: last.bottom }, screen: innerHeight };
  }, n);

export async function laptopWKeepsTheCardOnItsSideOfTheLine(ctx) {
  const page = await ctx.newPage({ ...LAPTOP, height: 900, formTables: 'real' });
  await page.goto(ctx.appUrl);
  await page.openBook(patternBook(ctx));
  await page.settled({ atLeast: 600 });
  const sides = new Set();
  for (const overTwoLines of [false, true]) {
    for (const share of [0.15, 0.45, 0.8]) {
      for (const pressedWith of ['key', 'pointer']) {
        const which = `a phrase ${overTwoLines ? 'over two lines' : 'on one line'} at ${share * 100} % of the window, opened with the ${pressedWith}`;
        const n = await bringPattern(page, share, overTwoLines);
        await page.settled({ atLeast: 300 });
        const at = await page.wordRect('tratando', n);
        await page.rightClick(at.x, at.y);
        await page.waitFor(() => window.__e2e.popup()?.querySelector('button.pattern-card'), { message: `the pattern's card for ${which}`, timeout: 10_000 });
        await page.settled({ atLeast: 500 });
        const word = await cardAtPattern(page, n);
        const above = word.bottom <= word.first.top;
        sides.add(above ? 'above' : 'below');
        if (pressedWith === 'key') await page.key('w');
        else {
          const card = await page.evaluate(() => window.__e2e.rect(window.__e2e.popup().querySelector('button.pattern-card')));
          await page.click(card.x, card.y);
        }
        await page.waitFor(() => window.__e2e.popup()?.querySelector('.pattern-card-head'), { message: `the whole phrase for ${which}`, timeout: 10_000 });
        await page.settled({ atLeast: 500 });
        const phrase = await cardAtPattern(page, n);
        assert.equal(phrase.scrolled, word.scrolled, `the page stays for ${which}`);
        assert.ok(above ? phrase.bottom <= phrase.first.top : phrase.top >= phrase.last.bottom, `the card stays ${above ? 'above' : 'below'} the line, clear of ${which}: ${JSON.stringify({ word, phrase })}`);
        assert.ok(phrase.top >= 0 && phrase.bottom <= phrase.screen, `the card is on the screen for ${which}: ${JSON.stringify(phrase)}`);
        assert.equal(phrase.left, word.left, `the card does not move sideways for ${which}`);
        await page.key('w');
        await page.waitFor(() => window.__e2e.popup()?.querySelector('button.pattern-card'), { message: `back at the word of ${which}`, timeout: 10_000 });
        await page.settled({ atLeast: 500 });
        const back = await cardAtPattern(page, n);
        assert.equal(back.scrolled, word.scrolled, `the page stays on the way back from ${which}`);
        assert.ok(Math.abs(back.top - word.top) <= 1 && Math.abs(back.bottom - word.bottom) <= 1, `the word's card is back where it was from ${which}: ${JSON.stringify({ word, back })}`);
        await page.key('Escape');
        await page.waitFor(() => window.__e2e.popup() === null, { message: 'the card closed' });
      }
    }
  }
  assert.deepEqual([...sides].sort(), ['above', 'below'], 'cards on both sides of the line were tried');
}

/** A definition that came late took the page back 700 px to its word, from what the reader had scrolled on to (27 Dec 2026). */
export async function phoneALateDefinitionLeavesThePageWhereTheReaderScrolled(ctx) {
  const page = await ctx.newPage(PHONE);
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  await page.waitFor(() => !window.__e2e.busy() && window.__e2e.words('puerta').length > 0, { message: 'the book' });
  const definitionArrives = page.holdRequests('wiktionary.org');
  const word = await page.wordRect('puerta', 0, { scroll: true });
  await page.click(word.x, word.y);
  await page.waitFor(() => window.__e2e.popup()?.textContent.includes('Looking up'), { message: 'the word panel, waiting for its definition' });
  await page.settled({ atLeast: 400 });
  const wordInSight = () => page.evaluate(() => window.__e2e.words('puerta')[0].getBoundingClientRect().bottom > 0);
  for (let drags = 0; drags < 6 && (await wordInSight()); drags++) await page.dragFinger(pointsAlong({ x: 180, y: 380 }, { x: 180, y: 100 }, 15));
  await page.settled({ atLeast: 800 });
  assert.equal(await wordInSight(), false, 'scrolled on from the word');
  const scrolledTo = () => page.evaluate(() => window.__e2e.scroller().scrollTop);
  const before = await scrolledTo();
  definitionArrives();
  await page.waitFor(() => !window.__e2e.popup()?.textContent.includes('Looking up'), { message: 'the definition' });
  await page.settled({ atLeast: 800 });
  assert.ok(Math.abs((await scrolledTo()) - before) < 1, `the page stays where the reader scrolled to: ${before}, then ${await scrolledTo()}`);
}
