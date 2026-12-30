/**
 * "Show the definition" in Sort moves nothing back and forth (Ane, 29 Dec 2026: "glitchy"). On an iPhone the sheet rose
 * and the lines of the card went down for a definition not there yet, and back up when it came. What is on screen is
 * read after every picture, with normal motion:
 * - the sheet, the word, the button pressed and the levels never move, whatever the definition, nor from card to card;
 * - a definition that fits beside the word moves nothing at all, whether it comes at once or late;
 * - a longer one, or none, moves the lines under the word once, in the picture where it comes;
 * - a wait too short to read is not shown, and the definitions in the list at the end are there from its first picture.
 */
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';

export const knownDefects = {};

const PHONE = { width: 393, height: 852 };
const SMALL_PHONE = { width: 375, height: 667 };
const PHONE_ON_ITS_SIDE = { width: 812, height: 375 };
const LAPTOP = { width: 1280, height: 800, mobile: false };
const DEFINITION = '/api/rest_v1/page/definition/';
const SHORT = ['house'];
const LONG = ['to carry a thing from one place to another over a long distance', 'to manage', 'to wear something'];
/** What never moves, and what may move once for a long definition. */
const STILL = ['sheet', 'word', 'another', 'levels'];
const PLACES = [...STILL, 'times', 'sentence'];

const translator = (ms) => `Object.defineProperty(globalThis, 'Translator', { configurable: true, value: {
  availability: async () => 'available',
  create: async () => ({ translate: async (text) => { await new Promise((r) => setTimeout(r, ${ms})); return 'In English: ' + text; }, destroy() {} }),
} });`;

/** Sort open on a card of a word of its own (not "la", whose definition is always long), in a page where answers come after `wait` ms. */
async function openCard(ctx, size, { definitions, wait, fromTheFirst = false, words = 12 }) {
  const page = await ctx.newPage(size);
  await page.setReducedMotion(false);
  page.answerOutside(async (request) => {
    const url = new URL(request.url);
    if (url.hostname !== 'en.wiktionary.org') return null;
    if (request.method === 'OPTIONS') return [204, ''];
    await sleep(wait);
    if (!definitions || !url.pathname.startsWith(DEFINITION)) return [404, '{}'];
    return [200, JSON.stringify({ es: [{ partOfSpeech: 'Noun', language: 'Spanish', definitions: definitions.map((definition) => ({ definition })) }] })];
  });
  await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: translator(wait || 60) });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await page.openPlace('Sort words');
  await page.clickButton('In the next pages', { partial: true });
  await page.clickButton(String(words));
  await page.clickButton(`Sort ${words} words`);
  const word = () => page.evaluate(() => document.querySelector('.sort-card:not(.under) .sort-word')?.textContent ?? '');
  await page.waitFor(() => document.querySelector('.sort-card:not(.under) .sort-word'), { message: 'the first card' });
  for (let now = await word(); !fromTheFirst && now.length < 4; now = await word()) {
    await page.clickButton('Known', { within: '.sort-band, .sort-beside' });
    await page.waitFor((w) => document.querySelector('.sort-card:not(.under) .sort-word')?.textContent !== w, { message: 'the next card' }, now);
  }
  // Without a wait the answers are made ahead, as for a reader who looks at the card first.
  await page.settled({ atLeast: wait ? 300 : 1200 });
  return page;
}

/** Notes where everything is after each picture (a message sent from a frame is read once that frame is drawn), when it differs from the last. */
function watch() {
  const card = '.sort-card:not(.under)';
  const parts = { given: '.sort-last-level', sheet: '.modal[open]', word: `${card} .sort-word`, times: `${card} .sort-times-ahead`, sentence: `${card} .sort-sentence`, another: `${card} .sort-another`, levels: '.sort-band .level-band, .sort-beside' };
  const edges = (selector) => {
    const box = document.querySelector(selector)?.getBoundingClientRect();
    return box ? `${Math.round(box.left)},${Math.round(box.top)}` : '-';
  };
  const shownWait = () => [...document.querySelectorAll(`${card} .hl-ph-line, ${card} .hl-wait-words`)].some((e) => getComputedStyle(e).opacity !== '0');
  const pictures = (window.__pictures = []);
  const drawn = new MessageChannel();
  drawn.port1.onmessage = () => {
    const picture = { ...Object.fromEntries(Object.entries(parts).map(([name, selector]) => [name, edges(selector)])), defined: !!document.querySelector(`${card} .practice-def-main, ${card} .sort-note`), translated: !!document.querySelector(`${card} .sentence-translation-text`), waitShown: shownWait() };
    if (JSON.stringify(pictures.at(-1)) !== JSON.stringify(picture)) pictures.push(picture);
    requestAnimationFrame(() => drawn.port2.postMessage(null));
  };
  drawn.port2.postMessage(null);
}

/** Presses "Show the definition" and gives the different pictures seen until everything has come. */
async function picturesOfShowing(page, name) {
  await page.evaluate(watch);
  await page.waitFor(() => window.__pictures.length > 0, { message: 'the first picture' });
  await page.clickButton('Show the definition');
  await page.waitFor(() => window.__pictures.at(-1).defined && window.__pictures.at(-1).translated, { message: 'the definition and the translation' });
  await page.settled({ atLeast: 300 });
  if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/${name}.png`);
  const pictures = await page.evaluate(() => window.__pictures);
  await page.close();
  return pictures;
}

const placesOf = (picture, names = PLACES) => names.map((name) => `${name} ${picture[name]}`).join(', ');

function nothingMoved(pictures) {
  assert.deepEqual([...new Set(pictures.map((picture) => placesOf(picture)))], [placesOf(pictures[0])], 'everything stays where it was');
}

/** The lines under the word went one way at the most, from the picture where the definition came, and nothing else moved. */
function onlyTheLinesMovedOnce(pictures) {
  assert.deepEqual([...new Set(pictures.map((picture) => placesOf(picture, STILL)))], [placesOf(pictures[0], STILL)], 'all but the lines under the word stays where it was');
  const top = (picture) => Number(picture.sentence.split(',')[1]);
  const way = Math.sign(top(pictures.at(-1)) - top(pictures[0]));
  pictures.slice(1).forEach((picture, i) => {
    const step = top(picture) - top(pictures[i]);
    assert.ok(picture.defined || step === 0, 'nothing moves before the definition comes');
    // Places are whole pixels here, so one of them may be a rounding.
    assert.ok(step * way >= -1, `one way:\n${pictures.map((p) => placesOf(p)).join('\n')}`);
  });
}

function noWaitShown(pictures) {
  assert.ok(!pictures.some((picture) => picture.waitShown), 'a wait too short to read is not shown');
}

export async function phoneShortDefinitionMovesNothing(ctx) {
  const pictures = await picturesOfShowing(await openCard(ctx, PHONE, { definitions: SHORT, wait: 0 }), 'phone-short');
  nothingMoved(pictures);
  noWaitShown(pictures);
}

export async function phoneSlowDefinitionMovesNothing(ctx) {
  const pictures = await picturesOfShowing(await openCard(ctx, PHONE, { definitions: SHORT, wait: 2500 }), 'phone-slow');
  nothingMoved(pictures);
  assert.ok(pictures.some((picture) => picture.waitShown), 'a long wait is shown');
}

export async function phoneLongDefinitionMovesTheLinesOnce(ctx) {
  const pictures = await picturesOfShowing(await openCard(ctx, PHONE, { definitions: LONG, wait: 0 }), 'phone-long');
  onlyTheLinesMovedOnce(pictures);
  noWaitShown(pictures);
}

/** A card scrolled to the end of a long definition flies off as it was, not from its top. */
export async function phoneAScrolledCardFliesOffAsItWas(ctx) {
  const page = await openCard(ctx, SMALL_PHONE, { definitions: LONG, wait: 0 });
  await page.clickButton('Show the definition');
  await page.waitFor(() => document.querySelector('.sort-card:not(.under) .practice-def-main'), { message: 'the definition' });
  const at = await page.evaluate(() => {
    const text = document.querySelector('.sort-card:not(.under) .sort-card-text');
    text.scrollTop = 40;
    new MutationObserver((changes) => {
      const copy = changes.flatMap(({ addedNodes }) => [...addedNodes]).find((node) => node.classList?.contains('sort-card'));
      if (copy) window.__copyScrolled ??= copy.querySelector('.sort-card-text').scrollTop;
    }).observe(document.querySelector('.sort-stack'), { childList: true });
    return { ...window.__e2e.rect(text), scrolled: text.scrollTop };
  });
  assert.equal(at.scrolled, 40, 'the text of the card scrolls');
  await page.touch('touchStart', [{ x: at.x - 60, y: at.y }]);
  for (let i = 1; i <= 6; i++) await page.touch('touchMove', [{ x: at.x - 60 + 30 * i, y: at.y }]);
  await page.touch('touchEnd', []);
  await page.waitFor(() => window.__copyScrolled !== undefined, { message: 'the card sent off' });
  assert.equal(await page.evaluate(() => window.__copyScrolled), 40, 'the card flies off as it was scrolled');
  await page.close();
}

/** No letters are cut through where the text of a card goes on out of sight. */
export async function smallPhoneALongDefinitionFadesOutWhereItGoesOn(ctx) {
  const page = await openCard(ctx, SMALL_PHONE, { definitions: LONG, wait: 0 });
  /** How much of the text is seen at its two edges: 0 where it fades out, 1 where it does not. */
  const edges = () => page.evaluate(() => {
    const { maskImage, height } = getComputedStyle(document.querySelector('.sort-card:not(.under) .sort-card-text'));
    return { faded: maskImage !== 'none', above: !maskImage.includes(' 0px'), below: !maskImage.includes('100% - 0px') && !/, rgb\(0, 0, 0\) 100%/.test(maskImage), height };
  });
  const scrollTo = async (share) => {
    await page.evaluate((to) => { const text = document.querySelector('.sort-card:not(.under) .sort-card-text'); text.scrollTop = to * (text.scrollHeight - text.clientHeight); }, share);
    await page.settled({ atLeast: 100 });
  };
  assert.equal((await edges()).faded, false, 'a short text has no fade');
  await page.clickButton('Show the definition');
  await page.waitFor(() => document.querySelector('.sort-card:not(.under) .practice-def-main'), { message: 'the definition' });
  await page.settled({ atLeast: 300 });
  const seen = [];
  for (const share of [0, 0.5, 1]) {
    await scrollTo(share);
    const { faded, above, below } = await edges();
    seen.push({ faded, above, below });
  }
  assert.deepEqual(seen, [{ faded: true, above: false, below: true }, { faded: true, above: true, below: true }, { faded: true, above: true, below: false }]);
  await page.close();
}

export async function phoneTheNextWordIsOnTheCardUnderneath(ctx) {
  const page = await openCard(ctx, PHONE, { definitions: SHORT, wait: 0 });
  const textOf = (card) => page.evaluate((selector) => ['.sort-word', '.sort-times-ahead', '.sort-sentence'].map((name) => {
    const part = document.querySelector(`${selector} ${name}`);
    return part && [part.textContent, Math.round(part.getBoundingClientRect().top)];
  }), card);
  const under = await textOf('.sort-card.under');
  assert.ok(under[0], 'a word on the card underneath');
  await page.clickButton('Known', { within: '.sort-band' });
  await page.waitFor((w) => document.querySelector('.sort-card:not(.under) .sort-word')?.textContent === w, { message: 'the word that was underneath' }, under[0][0]);
  assert.deepEqual(await textOf('.sort-card:not(.under)'), under, 'the text is the same, and where it was underneath');
  await page.close();
}

export async function phoneNoDefinitionMovesTheLinesOnceAtMost(ctx) {
  onlyTheLinesMovedOnce(await picturesOfShowing(await openCard(ctx, PHONE, { definitions: null, wait: 0 }), 'phone-none'));
}

export async function smallPhoneShortDefinitionMovesNothing(ctx) {
  nothingMoved(await picturesOfShowing(await openCard(ctx, SMALL_PHONE, { definitions: SHORT, wait: 0 }), 'small-short'));
}

export async function smallPhoneLongDefinitionMovesTheLinesOnce(ctx) {
  onlyTheLinesMovedOnce(await picturesOfShowing(await openCard(ctx, SMALL_PHONE, { definitions: LONG, wait: 0 }), 'small-long'));
}

export async function laptopShortDefinitionMovesNothing(ctx) {
  nothingMoved(await picturesOfShowing(await openCard(ctx, LAPTOP, { definitions: SHORT, wait: 0 }), 'laptop-short'));
}

export async function laptopLongDefinitionMovesTheLinesOnce(ctx) {
  onlyTheLinesMovedOnce(await picturesOfShowing(await openCard(ctx, LAPTOP, { definitions: LONG, wait: 0 }), 'laptop-long'));
}

/** Ten cards of a sort, the definition shown on every other one: the sheet and the word are in one place all the while. */
async function cardsStandStill(ctx, size, places) {
  const page = await openCard(ctx, size, { definitions: LONG, wait: 0, fromTheFirst: true });
  await page.evaluate(watch);
  for (let card = 0; card < 10; card++) {
    const now = await page.evaluate(() => document.querySelector('.sort-card:not(.under) .sort-word').textContent);
    if (card % 2 === 0) {
      await page.clickButton('Show the definition');
      await page.waitFor(() => document.querySelector('.sort-card:not(.under) .practice-def-main'), { message: 'the definition' });
    }
    await page.clickButton('Known', { within: '.sort-band, .sort-beside' });
    await page.waitFor((w) => document.querySelector('.sort-card:not(.under) .sort-word').textContent !== w, { message: 'the next card' }, now);
    await page.waitFor(() => document.querySelector('.sort-last-definition').textContent !== '', { message: 'the definition above the card' });
  }
  const pictures = await page.evaluate(() => window.__pictures);
  // The line for the word just answered is there from the first answer on.
  const placed = (part) => pictures.map((picture) => picture[part]).filter((place) => part !== 'given' || place !== '-');
  assert.deepEqual(places.map((part) => [part, ...new Set(placed(part))]), places.map((part) => [part, placed(part)[0]]), 'one place on every card, the first too');
  await page.close();
}

export async function phoneCardsStandStill(ctx) {
  await cardsStandStill(ctx, PHONE, ['sheet', 'word', 'levels', 'given']);
}

export async function smallPhoneCardsStandStill(ctx) {
  await cardsStandStill(ctx, SMALL_PHONE, ['sheet', 'word', 'levels', 'given']);
}

export async function laptopCardsStandStill(ctx) {
  await cardsStandStill(ctx, LAPTOP, ['sheet', 'word', 'levels']);
}

/** Ignore ends the row of levels, further from the last level than the levels are from each other, so that neither is pressed for the other. */
export async function laptopIgnoreEndsTheRowOfLevels(ctx) {
  const page = await openCard(ctx, LAPTOP, { definitions: SHORT, wait: 0 });
  const { level, ignore } = await page.evaluate(() => {
    const box = (element) => window.__e2e.rect(element);
    return { level: box([...document.querySelectorAll('.sort-beside .level-band button')].at(-1)), ignore: box(document.querySelector('.sort-beside .sort-side')) };
  });
  assert.ok(ignore.top < level.bottom && level.top < ignore.bottom, 'Ignore is in the row of levels');
  assert.ok(ignore.left - level.right >= 16, `Ignore is ${ignore.left - level.right} px from the last level`);
  await page.close();
}


export async function theListAtTheEndHasItsDefinitionsAtOnce(ctx) {
  const page = await openCard(ctx, PHONE, { definitions: SHORT, wait: 0, fromTheFirst: true, words: 5 });
  await page.evaluate(() => {
    const drawn = new MessageChannel();
    drawn.port1.onmessage = () => {
      const rows = [...document.querySelectorAll('.sort-end-definition')].map((row) => row.textContent);
      if (rows.length > 0) window.__firstList = rows;
      else requestAnimationFrame(() => drawn.port2.postMessage(null));
    };
    drawn.port2.postMessage(null);
  });
  const sheetTop = () => page.evaluate(() => Math.round(document.querySelector('.modal[open]').getBoundingClientRect().top));
  const top = await sheetTop();
  for (let left = 5; left > 0; left--) {
    await page.clickButton('Known', { within: '.sort-band' });
    if (left > 1) await page.waitFor(() => document.querySelector('.sort-last-definition')?.textContent, { message: 'the definition above the card' });
    await page.settled({ atLeast: 200 });
  }
  await page.waitFor(() => window.__firstList, { message: 'the list at the end' });
  const first = await page.evaluate(() => window.__firstList);
  assert.equal(await sheetTop(), top, 'the sheet is as tall for the list as for the cards');
  // The last word had no place above a next card, so its definition may still be looked for.
  assert.ok(first.slice(0, 4).every((text) => text !== ''), `definitions in the first picture: ${JSON.stringify(first)}`);
  await page.close();
}

export async function onItsSideTheWholeOfSortIsOnTheScreen(ctx) {
  const page = await openCard(ctx, PHONE_ON_ITS_SIDE, { definitions: LONG, wait: 0, fromTheFirst: true, words: 5 });
  const foot = (selector) => page.evaluate((s) => Math.round(document.querySelector(s).getBoundingClientRect().bottom), selector);
  await page.clickButton('Show the definition');
  await page.waitFor(() => document.querySelector('.sort-card:not(.under) .practice-def-main'), { message: 'the definition' });
  assert.ok((await foot('.modal[open]')) <= PHONE_ON_ITS_SIDE.height, 'the sheet ends with the screen');
  assert.ok((await foot('.sort-card:not(.under)')) <= PHONE_ON_ITS_SIDE.height, 'and so does the card');
  for (let left = 5; left > 0; left--) {
    await page.clickButton('Known', { within: '.sort-band' });
    await page.settled({ atLeast: 200 });
  }
  await page.waitFor(() => document.querySelector('.sort-end-actions'), { message: 'the list at the end' });
  await page.evaluate(() => { const body = document.querySelector('.modal[open] > .frame-body'); body.scrollTop = body.scrollHeight; });
  await page.settled({ atLeast: 200 });
  assert.ok((await foot('.sort-end-actions')) <= PHONE_ON_ITS_SIDE.height, 'the last button of the list can be reached');
  await page.close();
}
