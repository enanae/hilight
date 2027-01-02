/**
 * A finished (perfective) Ukrainian verb says so under its line, with the ongoing verb it is a form of (Ane, 28 Dec
 * 2026: пити and випити are one verb, and what differs is grammar). The ongoing verb wears its own level and opens its
 * page, from which the reader comes back to the card. With E2E_SHOTS=<dir>, pictures of the panel and the page.
 */
import assert from 'node:assert/strict';
import { UNREACHABLE } from './lib/network.mjs';
import { storeDictionary } from './lib/stored-dictionary.mjs';

export const knownDefects = {};

const LINES = {
  випила: 'ви- finished (perfective) + пити',
  сховався: 'с- finished (perfective) + ховати + -ся yourself',
  взяла: 'взяти finished (perfective) form of брати',
};

const lineIn = (page, place) => page.evaluate((selector) => document.querySelector(`${selector} .verb-parts`)?.innerText.replace(/\s+/g, ' ').trim() ?? null, place);

async function openBookIn(ctx, language, book, size, panel = null) {
  const page = await ctx.newPage({ ...size, formTables: 'real' });
  // The definitions come from the downloaded dictionary, as for a reader without internet.
  page.answerOutside((request) => (new URL(request.url).hostname === 'en.wiktionary.org' ? UNREACHABLE : null));
  await page.goto(ctx.appUrl);
  await storeDictionary(page, language);
  await page.evaluate((stored) => stored && localStorage.setItem('hilight-word-panel', stored), panel && JSON.stringify({ all: { now: panel } }));
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(book, { timeout: 30_000 });
  return page;
}

async function openCard(page, word) {
  const rect = await page.wordRect(word, 0, { scroll: true });
  await page.longPress(rect.x, rect.y);
  await page.waitFor(() => document.querySelector('.word-panel-low .verb-parts') || null, { message: `the line of ${word}`, timeout: 15_000 });
  await page.settled({ atLeast: 500 });
}

async function picture(page, name) {
  if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/${name}.png`);
}

export async function phoneFinishedVerbSaysWhatItIsMadeOf(ctx) {
  const page = await openBookIn(ctx, 'uk', ctx.books.ukrainianFinished, { width: 393, height: 852, mobile: true });
  await page.markWord('пити');
  for (const [word, line] of Object.entries(LINES)) {
    await openCard(page, word);
    assert.equal(await lineIn(page, '.word-panel-low'), line);
    await picture(page, `panel-${word}`);
    await page.tapOutsidePopup();
  }

  await openCard(page, 'випила');
  assert.equal(await page.evaluate(() => document.querySelector('.verb-parts .panel-word')?.dataset.level), '1', 'пити wears its own level');
  const height = await page.evaluate(() => document.querySelector('.verb-parts button').getBoundingClientRect().height);
  assert.ok(height >= 32, `the ongoing verb is ${height} px tall to press`);
  await page.clickButton('Open пити', { within: '.verb-parts' });
  await page.waitFor(() => document.querySelector('#vocab-panel .vt-word-word')?.textContent === 'пити' || null, { message: 'the page of пити' });
  assert.equal(await lineIn(page, '#vocab-panel'), null, 'an ongoing verb has no line');
  await page.settled({ atLeast: 500 });
  await picture(page, 'page-пити');
  await page.close();
}

export async function laptopFinishedVerbOnItsVocabularyPage(ctx) {
  const page = await openBookIn(ctx, 'uk', ctx.books.ukrainianFinished, { width: 1280, height: 800, mobile: false });
  await openCard(page, 'сховався');
  await picture(page, 'laptop-card');
  await page.clickButton('Open in Vocabulary', { within: '.hl-popup' });
  await page.waitFor(() => document.querySelector('#vocab-panel .vt-word-head .verb-parts') || null, { message: 'the line on the page of сховатися' });
  assert.equal(await lineIn(page, '#vocab-panel'), LINES['сховався']);
  await page.settled({ atLeast: 500 });
  await picture(page, 'laptop-page');
  const openTab = () => page.evaluate(() => document.querySelector('#vocab-panel [role="tab"][aria-selected="true"]')?.textContent.trim());
  const before = await openTab();
  await page.clickButton('Open ховати', { within: '#vocab-panel .verb-parts' });
  await page.waitFor(() => document.querySelector('#vocab-panel .vt-word-word')?.textContent === 'ховати' || null, { message: 'the page of ховати' });
  await page.settled({ atLeast: 400 });
  await page.key('Escape');
  await page.waitFor(() => document.querySelector('#vocab-panel .verb-parts') || null, { message: 'the page of сховатися again' });
  assert.ok(before);
  assert.equal(await openTab(), before, 'Back comes to the tab that was open');
  await page.close();
}

export async function phonePolishFinishedVerbStandsWithItsPronoun(ctx) {
  const page = await openBookIn(ctx, 'pl', ctx.books.polishFinished, { width: 320, height: 640, mobile: true });
  await openCard(page, 'rozejrzała');
  assert.equal(await lineIn(page, '.word-panel-low'), 'rozejrzeć się finished (perfective) form of rozglądać się');
  assert.doesNotMatch(await page.evaluate(() => document.querySelector('.word-panel-low-row').innerText), /imperfective/, 'the ongoing verb is told once');
  await picture(page, 'panel-rozejrzała');
  await page.close();
}

/** As on the ready-made panels: under the word on Standard, and behind "More about this word" on Small (Ane, 28 Dec 2026). */
export async function phoneFinishedVerbOnTheReadersOwnPanel(ctx) {
  const as = (look, ...ids) => ids.map((id) => ({ id, look }));
  const rows = [as('name', 'levels'), [...as('icon', 'previous', 'next'), ...as('name', 'more', 'close')]];
  const standard = { letters: 1, line: as('line', 'word', 'definition', 'wordParts'), shown: [], rows, more: { line: [], shown: ['forms'], rows: [] } };
  const small = { ...standard, line: as('line', 'word', 'definition'), more: { line: [], shown: ['wordParts'], rows: [] } };
  const phone = { width: 393, height: 852, mobile: true };

  const first = await openBookIn(ctx, 'uk', ctx.books.ukrainianFinished, phone, standard);
  await openCard(first, 'випила');
  assert.equal(await lineIn(first, '.hl-popup'), LINES.випила);
  await picture(first, 'own-standard');
  await first.close();

  const second = await openBookIn(ctx, 'uk', ctx.books.ukrainianFinished, phone, small);
  const rect = await second.wordRect('випила', 0, { scroll: true });
  await second.longPress(rect.x, rect.y);
  await second.waitFor(() => window.__e2e.popup()?.textContent.includes('More about this word') || null, { message: 'the small panel' });
  await second.settled({ atLeast: 500 });
  assert.equal(await lineIn(second, '.hl-popup'), null);
  await second.clickButton('More about this word', { within: '.hl-popup' });
  await second.waitFor(() => document.querySelector('.hl-popup .verb-parts') || null, { message: 'the line under More' });
  assert.equal(await lineIn(second, '.hl-popup'), LINES.випила);
  await second.settled({ atLeast: 500 });
  await picture(second, 'own-small-more');
  await second.close();
}
