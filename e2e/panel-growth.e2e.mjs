/**
 * The word panel growing while it is open, as four simulated readers met it (25 Dec 2026): on a laptop the page jumped
 * up under it, on a phone it came to stand over the word it was opened for, and a line of grammar too long for it was cut.
 */
import assert from 'node:assert/strict';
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
