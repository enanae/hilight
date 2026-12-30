/**
 * The most used actions on a phone, with every picture of them looked at (lib/every-picture.mjs): nothing jumps, turns
 * back or flashes, from the press until everything rests.
 */
import assert from 'node:assert/strict';
import { openBook, pause, PHONE } from './lib/drawn-frames.mjs';
import { glitchesDuring } from './lib/every-picture.mjs';

export const knownDefects = {
  phoneSort: 'the height of the sheet jumps, and waits are shown for one picture (thread "Stop Sort from jumping on iPhone", 29 Dec 2026)',
  phoneMenuAndHome: 'Home first says the language of the other books and then this book\'s, and the loading page of a book is there for one picture (corrected in pull request 1754)',
};

/** The book, with the way back to the place before the chapter put away: it lies over what is watched. */
async function openBookAlone(ctx) {
  const page = await openBook(ctx, PHONE);
  await page.clickButton('Dismiss', { within: '.message-line' });
  await page.settled({ atLeast: 300 });
  return page;
}

/** Does each of the actions, and says all that went wrong in them. */
async function assertSmooth(page, actions) {
  const wrong = [];
  for (const [name, action, rest] of actions) for (const glitch of await glitchesDuring(page, action, rest)) wrong.push(`${name}: ${glitch}`);
  assert.deepEqual(wrong, []);
}

async function tapWord(page, below) {
  const at = await page.evaluate((y) => window.__e2e.rect(window.__e2e.words().find((word) => word.getBoundingClientRect().top > y)), below);
  await page.click(at.x, at.y);
}
const press = (page, name, within) => () => page.clickButton(name, { within, partial: true });
const PANEL = '.hl-popup';

export async function phoneWordPanel(ctx) {
  const page = await openBookAlone(ctx);
  await assertSmooth(page, [
    ['a tap on a word', () => tapWord(page, 500)],
    ...Array.from({ length: 6 }, () => ['Next word', press(page, 'Next word', PANEL), 700]),
    ['Learning', press(page, 'Learning', PANEL), 500],
    ['Open in Vocabulary', press(page, 'Open in Vocabulary', PANEL)],
  ]);
}

export async function phoneSort(ctx) {
  const page = await openBookAlone(ctx);
  const card = [
    ['Show the definition', press(page, 'Show the definition')],
    ['Known', press(page, 'Known', '.sort-band, .sort-beside')],
  ];
  await assertSmooth(page, [['opening Sort', () => page.openPlace('Sort words')], ['starting', press(page, 'Sort ', '.sort')], ...card, ...card, ...card]);
}

export async function phonePractice(ctx) {
  const page = await openBookAlone(ctx);
  await tapWord(page, 250);
  for (let i = 0; i < 5; i++) {
    await page.key('2');
    await pause(150);
    await page.clickButton('Next word', { within: PANEL, partial: true });
    await pause(250);
  }
  await page.key('Escape');
  await page.settled({ atLeast: 300 });
  await assertSmooth(page, [
    ['opening Practice', () => page.openPlace('Practice')],
    ['starting', press(page, 'Warm up with')],
    ['Show the definition', () => page.key(' ')],
    ['Knew it', () => page.key('2')],
    ['an answer', () => page.key('1')],
    ['the next card', () => page.key('Enter')],
  ]);
}

export async function phoneMenuAndHome(ctx) {
  const page = await openBookAlone(ctx);
  await page.waitForBookKept();
  await page.waitForPlaceKept();
  await assertSmooth(page, [
    ['the menu', press(page, 'Menu', '#footline')],
    ['closing the menu', press(page, 'Close', '#footline')],
    ['the menu again', press(page, 'Menu', '#footline')],
    ['Home', press(page, 'Home', '#desk'), 1500],
    ['the book from Home', press(page, 'Continue'), 1500],
  ]);
}

export async function phonePlaces(ctx) {
  const page = await openBookAlone(ctx);
  await assertSmooth(
    page,
    ['Contents', 'Text', 'Vocabulary', 'Settings'].flatMap((place) => [
      [`opening ${place}`, () => page.openPlace(place)],
      [`closing ${place}`, () => page.key('Escape'), 700],
    ]),
  );
}
