/**
 * "Show the definition" in Sort moves nothing back and forth (Ane, 29 Dec 2026: "glitchy"). On an iPhone the sheet rose
 * and the lines of the card went down for a definition not there yet, and back up when it came. What is on screen is
 * read after every picture, with normal motion:
 * - a definition that fits beside the word moves nothing at all, whether it comes at once or late;
 * - a longer one, or none, moves the lines under the word once, in the picture where it comes;
 * - the button pressed and the levels never move, and a wait too short to read is not shown.
 */
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';

export const knownDefects = {};

const PHONE = { width: 393, height: 852 };
const SMALL_PHONE = { width: 375, height: 667 };
const LAPTOP = { width: 1280, height: 800, mobile: false };
const DEFINITION = '/api/rest_v1/page/definition/';
const SHORT = ['house'];
const LONG = ['to carry a thing from one place to another over a long distance', 'to manage', 'to wear something'];
/** What must stand still, or move once. */
const PLACES = ['sheet', 'word', 'times', 'sentence', 'another', 'levels'];

const translator = (ms) => `Object.defineProperty(globalThis, 'Translator', { configurable: true, value: {
  availability: async () => 'available',
  create: async () => ({ translate: async (text) => { await new Promise((r) => setTimeout(r, ${ms})); return 'In English: ' + text; }, destroy() {} }),
} });`;

/** Sort open on a card of a word of its own (not "la", whose definition is always long), in a page where answers come after `wait` ms. */
async function openCard(ctx, size, { definitions, wait }) {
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
  await page.clickButton('12');
  await page.clickButton('Sort 12 words');
  const word = () => page.evaluate(() => document.querySelector('.sort-card:not(.under) .sort-word')?.textContent ?? '');
  await page.waitFor(() => document.querySelector('.sort-card:not(.under) .sort-word'), { message: 'the first card' });
  for (let now = await word(); now.length < 4; now = await word()) {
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
  const parts = { sheet: '.modal[open]', word: `${card} .sort-word`, times: `${card} .sort-times-ahead`, sentence: `${card} .sort-sentence`, another: `${card} .sort-another`, levels: '.sort-band .level-band, .sort-beside' };
  const top = (selector) => Math.round(document.querySelector(selector)?.getBoundingClientRect().top ?? -1);
  const shownWait = () => [...document.querySelectorAll(`${card} .hl-ph-line, ${card} .hl-wait-words`)].some((e) => getComputedStyle(e).opacity !== '0');
  const pictures = (window.__pictures = []);
  const drawn = new MessageChannel();
  drawn.port1.onmessage = () => {
    const picture = { ...Object.fromEntries(Object.entries(parts).map(([name, selector]) => [name, top(selector)])), defined: !!document.querySelector(`${card} .practice-def-main, ${card} .sort-note`), translated: !!document.querySelector(`${card} .sentence-translation-text`), waitShown: shownWait() };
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

const placesOf = (picture) => PLACES.map((name) => `${name} ${picture[name]}`).join(', ');

function nothingMoved(pictures) {
  assert.deepEqual([...new Set(pictures.map(placesOf))], [placesOf(pictures[0])], 'everything stays where it was');
}

/** The places changed once at the most, in the picture where the definition came. */
function movedOnceAtMost(pictures) {
  const steps = pictures.slice(1).filter((picture, i) => placesOf(picture) !== placesOf(pictures[i]));
  assert.ok(steps.length <= 1, `one step at the most:\n${pictures.map(placesOf).join('\n')}`);
  const first = pictures.find((picture) => picture.defined);
  for (const step of steps) assert.equal(step, first, 'the step is the picture where the definition comes');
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
  movedOnceAtMost(pictures);
  noWaitShown(pictures);
}

export async function phoneNoDefinitionMovesOnceAtMost(ctx) {
  movedOnceAtMost(await picturesOfShowing(await openCard(ctx, PHONE, { definitions: null, wait: 0 }), 'phone-none'));
}

export async function smallPhoneShortDefinitionMovesNothing(ctx) {
  nothingMoved(await picturesOfShowing(await openCard(ctx, SMALL_PHONE, { definitions: SHORT, wait: 0 }), 'small-short'));
}

export async function smallPhoneLongDefinitionMovesTheLinesOnce(ctx) {
  movedOnceAtMost(await picturesOfShowing(await openCard(ctx, SMALL_PHONE, { definitions: LONG, wait: 0 }), 'small-long'));
}

export async function laptopShortDefinitionMovesNothing(ctx) {
  nothingMoved(await picturesOfShowing(await openCard(ctx, LAPTOP, { definitions: SHORT, wait: 0 }), 'laptop-short'));
}

export async function laptopLongDefinitionMovesTheLinesOnce(ctx) {
  movedOnceAtMost(await picturesOfShowing(await openCard(ctx, LAPTOP, { definitions: LONG, wait: 0 }), 'laptop-long'));
}
