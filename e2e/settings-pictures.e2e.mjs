/**
 * The pictures of the app in Settings and on the Help page look like the app they picture. Each is drawn with the app's own parts (page-picture.tsx,
 * bottom-bar-parts.tsx, BookLevels.tsx, FocusFill.tsx, the word panel's and the practice card's classes); this reads
 * each part on the reading screen and in Settings and compares how the browser really draws them, so that a style that
 * reaches only one of the two is caught.
 *
 * E2E_SHOTS=<dir> also writes screenshots there; E2E_THEME=sepia|dark takes them in that colour scheme.
 */
import assert from 'node:assert/strict';
import { knowMuchOfTheBook } from './lib/known-book.mjs';
import { openSettingsAt, turnSettingsTo } from './lib/settings.mjs';

export const knownDefects = {};

const LAPTOP = { width: 1280, height: 800, mobile: false };
const STORED = {
  // The low panel covers its definition, so that its Show definition button can be compared.
  'hilight-word-sheet-definition': 'tap',
  'hilight-test-learning-words': 'on',
};

/** The look of the reading screen's top and bottom, inside `scope`: the real one, or a picture of it. */
const edgesOf = (page, scope) =>
  page.evaluate((within) => {
    const find = (selector) => document.querySelector(`${within} ${selector}`);
    const style = (el, pseudo) => (el ? getComputedStyle(el, pseudo) : null);
    const pieces = (selector) => [...document.querySelectorAll(`${within} ${selector} > i`)].map((i) => ({ level: i.dataset.level, colour: style(i).backgroundColor, corners: style(i).borderRadius }));
    const strip = find('.book-strip');
    const name = find('.footline-name');
    const foot = find('.footline');
    return {
      headTone: style(find('.running-head-title')).backgroundColor,
      nameColour: style(name).color,
      nameWeight: style(name).fontWeight,
      house: [...find('.house-mark').querySelectorAll('path')].map((path) => [path.getAttribute('class'), style(path).fill]),
      stripHeight: style(strip).height,
      stripGap: style(strip).columnGap,
      stripPieces: pieces('.book-strip'),
      stripRest: style(strip, '::after').backgroundColor,
      footTone: style(foot, '::before').backgroundColor,
      footShadow: style(foot, '::before').boxShadow,
      footText: style(find('.footline-row')).color,
      footStrong: style(find('.footline-how b'))?.color,
      dots: find('.footline-end svg').innerHTML,
    };
  }, scope);

const saysOf = (page, selector) => page.evaluate((s) => document.querySelector(s)?.textContent ?? null, selector);
/** "2 pages left in this chapter" and "Last page of this chapter" alike: what the bar says, without the book's own numbers, and "Under 1% of the book" at its start. */
const form = (says) => says?.replace(/Last page of|\d+ pages? left in/, 'N pages left in').replace(/^Under (?=\d)/, '').replace(/\d+/g, 'N');

const lookOfButton = (page, selector) =>
  page.evaluate((s) => {
    const el = document.querySelector(s);
    const { backgroundColor, color, borderRadius, fontWeight, minHeight } = getComputedStyle(el);
    return { says: el.textContent, backgroundColor, color, borderRadius, fontWeight, minHeight };
  }, selector);

async function shot(page, name) {
  if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/settings-pictures-${name}.png`);
}

const showAt = (page, selector) => page.evaluate((s) => document.querySelector(s).scrollIntoView({ block: 'center' }), selector);

async function openMarkedBook(ctx, size) {
  const page = await ctx.newPage(size);
  await page.goto(ctx.appUrl);
  const stored = { ...STORED, ...(process.env.E2E_THEME ? { 'hilight-theme': process.env.E2E_THEME } : {}) };
  await page.evaluate((values) => Object.entries(values).forEach(([k, v]) => localStorage.setItem(k, v)), stored);
  await page.reload();
  await page.openBook(ctx.books.spanish);
  await knowMuchOfTheBook(page, { except: ['casa', 'una'] });
  for (const [word, level] of [['casa', 'Learning'], ['una', 'Known']]) await page.markWord(word, level);
  await page.waitFor(() => document.querySelector('.reader-area .book-strip i[data-level="1"]') && document.querySelector('#footline .footline-known'), { timeout: 30_000, message: 'the book counted' });
  return page;
}

async function comparePagePictures(page, name) {
  const real = await edgesOf(page, '.reader-area');
  await openSettingsAt(page, 'text');
  await page.waitFor(() => document.querySelector('.settings-book .book-card .book-strip i'), { message: 'the book card' });
  await page.settled({ atLeast: 300 });
  await shot(page, `${name}-text`);
  // The card at the top shows the open book's own page, so it says the same words too.
  assert.deepEqual(await edgesOf(page, '.settings-book .book-card'), real, "the book card's top and bottom look like the reading screen's");
  assert.equal(await saysOf(page, '.book-card .footline-place'), await saysOf(page, '#footline .footline-place'), 'the card says where the reader is');
  assert.equal(await saysOf(page, '.book-card .footline-known'), await saysOf(page, '#footline .footline-known'), 'the card says how much is known');

  // The drawings under the settings: the same look, with example numbers.
  const drawn = await page.evaluate(() => {
    const colours = (selector) => [...document.querySelectorAll(selector)].map((i) => getComputedStyle(i).backgroundColor);
    const foot = document.querySelector('.bar-thumb .footline');
    return {
      footTone: getComputedStyle(foot, '::before').backgroundColor,
      dots: foot.querySelector('.footline-end svg').innerHTML,
      strip: colours('.book-switch-sample .book-strip > i'),
    };
  });
  const inOrder = (pieces) => ['2', '1', '0'].flatMap((level) => pieces.filter((piece) => piece.level === level).map((piece) => piece.colour));
  assert.deepEqual(drawn, { footTone: real.footTone, dots: real.dots, strip: inOrder(real.stripPieces) }, 'the drawings look like the reading screen');

  // Each choice's drawing says what the bar then says, and the card shows the choice at once.
  const choices = await page.evaluate(() => document.querySelectorAll('.bar-thumb').length);
  for (let i = 0; i < choices; i++) {
    const at = await page.evaluate((n) => {
      const cell = document.querySelectorAll('.bar-thumb')[n];
      cell.scrollIntoView({ block: 'center' });
      return window.__e2e.rect(cell);
    }, i);
    await page.click(at.x, at.y);
    await page.waitFor((n) => document.querySelectorAll('.bar-thumb input')[n].checked, { message: 'the choice made' }, i);
    await page.settled({ atLeast: 100 });
    const said = await page.evaluate((n) => document.querySelectorAll('.bar-thumb')[n].querySelector('.footline-place').textContent, i);
    const real = await saysOf(page, '#footline .footline-how');
    // The last choice shows no number: the bar has the chapter's name alone.
    if (i < choices - 1) assert.equal(form(real), form(said), 'the bar says what the drawing showed');
    else assert.equal(real, null, 'no number in the bar');
    assert.equal(await saysOf(page, '.book-card .footline-place'), await saysOf(page, '#footline .footline-place'), 'the card follows the choice');
  }
  await showAt(page, '.bar-thumbs');
  await shot(page, `${name}-bottom-bar`);
  await page.evaluate(() => [...document.querySelectorAll('.book-switch-sample')].at(-1).scrollIntoView({ block: 'center' }));
  await shot(page, `${name}-strip`);
}

export async function phoneSettingsPicturesLookLikeTheApp(ctx) {
  const page = await openMarkedBook(ctx, {});
  // The word in focus, and the button in its covered definition's place.
  const word = await page.wordRect('casa');
  await page.click(word.x, word.y);
  await page.waitFor(() => document.querySelector('.hl-popup .word-panel-low-show'), { message: 'the covered definition' });
  const button = await lookOfButton(page, '.hl-popup .word-panel-low-show');
  const fill = await page.evaluate(() => {
    const { fill: colour, opacity, mixBlendMode } = getComputedStyle(window.__e2e.root().querySelector('.hl-word-fill svg'));
    return { colour, opacity, mixBlendMode };
  });
  await page.clickButton('Close', { within: '.hl-popup' });
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'the word panel closed' });

  await comparePagePictures(page, 'phone');

  await turnSettingsTo(page, 'marking');
  const drawnFills = await page.evaluate(() =>
    [...document.querySelectorAll('.trace .focus-fill, .after-mark-line .focus-fill:not(.focus-fill-fading)')].map((el) => {
      const { backgroundColor: colour, opacity, mixBlendMode } = getComputedStyle(el, '::after');
      return { colour, opacity, mixBlendMode };
    }),
  );
  await shot(page, 'phone-marking');
  assert.deepEqual(drawnFills, [fill, fill, fill], 'the word in focus, drawn and in the traced sentence, wears the fill it wears in the book');
  const papers = await page.evaluate(() => [document.querySelector('.epub-viewer'), ...document.querySelectorAll('.after-mark-drawing')].map((el) => getComputedStyle(el).backgroundColor));
  assert.deepEqual(papers, [papers[0], papers[0], papers[0]], "the drawn pages are the colour of the book's paper");
  await turnSettingsTo(page, 'opening');
  await showAt(page, '.covered-sample');
  assert.deepEqual(await lookOfButton(page, '.covered-sample .word-panel-low-show'), button, "Show definition is the word panel's button");
  await shot(page, 'phone-covered');
  await page.close();
}

/** The drawn reading screen on the Help page, with its top, its bottom and its marked words. */
export async function phoneHelpDrawingLooksLikeTheReadingScreen(ctx) {
  const page = await openMarkedBook(ctx, {});
  const real = await edgesOf(page, '.reader-area');
  await page.openPlace('Help');
  await page.clickButton('The reading screen', { within: '.help-content' });
  await page.waitFor(() => document.querySelector('.help-map .book-strip i'), { message: 'the drawing' });
  await page.settled({ atLeast: 300 });
  await shot(page, 'phone-help');
  const drawn = await edgesOf(page, '.help-map');
  const colours = (pieces) => Object.fromEntries(pieces.map((piece) => [piece.level, piece.colour]));
  // Its house holds example books, so only the roof and the floor are compared.
  const compared = ({ stripPieces, house, ...look }) => ({ ...look, strip: colours(stripPieces), house: house.filter(([part]) => /roof|floor/.test(part)) });
  assert.deepEqual(compared(drawn), compared(real), 'the drawing looks like the reading screen');
  await page.close();
}

export async function laptopSettingsPicturesLookLikeTheApp(ctx) {
  const page = await openMarkedBook(ctx, LAPTOP);
  await comparePagePictures(page, 'laptop');
  await page.close();
}
