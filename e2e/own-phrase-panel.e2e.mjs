/** A phrase on the word panel the reader has put together: the same panel as for words, with what there is to say about a phrase. */
import assert from 'node:assert/strict';
import { close, markPattern, NO_TRANSLATOR, openBook, openWord, TRANSLATOR } from './lib/marked-phrase.mjs';
import { pointsAlong } from './lib/points.mjs';

export const knownDefects = {};

const LAPTOP = { width: 1280, height: 800, mobile: false };
const as = (look, ...ids) => ids.map((id) => ({ id, look }));
const PANEL = {
  letters: 1,
  line: [...as('line', 'word'), ...as('icon', 'listen'), ...as('line', 'definition')],
  shown: ['inPhrase'],
  rows: [as('name', 'examples', 'wordByWord'), as('name', 'forms', 'sentence', 'more'), as('name', 'levels'), [...as('icon', 'previous', 'next'), ...as('name', 'ignore', 'close')]],
  more: { line: [], shown: ['definitions', 'phraseTimes', 'pattern'], rows: [as('name', 'lists', 'vocabulary')] },
};
const withPanel = (panel, script) => `localStorage.setItem('hilight-word-panel', ${JSON.stringify(JSON.stringify({ all: { now: panel } }))});${script}`;

const buttons = (page) =>
  page.evaluate(() => Object.fromEntries([...window.__e2e.popup().querySelectorAll('button')].map((el) => [el.getAttribute('aria-label') ?? el.textContent.trim(), Math.round(el.getBoundingClientRect().bottom)])));
const read = (page) => page.evaluate(() => (window.__e2e.popup().querySelector('.own-panel-info')?.textContent ?? '').replace(/[\s\u2060]+/g, ' ').trim());

async function opensInPlace(page, name, expected) {
  const before = await buttons(page);
  await page.clickButton(name, { within: '.hl-popup' });
  await page.waitFor((text) => (window.__e2e.popup()?.querySelector('.own-panel-info')?.textContent ?? '').includes(text), { message: `${name}: ${expected}` }, expected);
  await page.settled({ atLeast: 300 });
  const after = await buttons(page);
  for (const label of [name, 'Next word', 'Learning']) assert.ok(Math.abs(after[label] - before[label]) <= 1, `${label} stays where it is when ${name} opens: ${before[label]} and ${after[label]}`);
}

async function eachPartOfAMarkedPhrase(ctx, size) {
  const page = await openBook(ctx, withPanel(PANEL, TRANSLATOR), size);
  await markPattern(page);
  await openWord(page, 'volvió');
  await page.waitFor(() => window.__e2e.button('More examples', '.hl-popup'), { message: 'the phrase on the panel' });
  await page.settled({ atLeast: 400 });
  const there = await buttons(page);
  assert.ok(!('Word forms' in there), 'what is only for words leaves its place to the others');
  assert.ok('Forget phrase' in there, 'Ignore word is Forget phrase for a phrase that is marked');
  await opensInPlace(page, 'More examples', 'Nobody spoke of the journey again.');
  await opensInPlace(page, 'Word by word', 'leer');
  await opensInPlace(page, 'Sentence in English', 'Marta read the letter again.');
  await opensInPlace(page, 'More about this phrase', 'volver a + infinitive');
  assert.match(await read(page), /3 times in this book/);
  assert.ok(!/All definitions/.test(await read(page)), 'nor is there anything about words under More');
}

export async function phoneEachPartOfAMarkedPhraseOpensInPlace(ctx) {
  await eachPartOfAMarkedPhrase(ctx, {});
}

export async function laptopEachPartOfAMarkedPhraseOpensInPlace(ctx) {
  await eachPartOfAMarkedPhrase(ctx, LAPTOP);
}

export async function aPhraseWithNoDefinitionCanBeGivenOne(ctx) {
  const page = await openBook(ctx, withPanel(PANEL, NO_TRANSLATOR));
  await page.dragFinger(pointsAlong(await page.wordRect('en', 0, { scroll: true }), await page.wordRect('cocina', 0)));
  await page.waitFor(() => window.__e2e.popupLabel() === 'Phrase: en la cocina', { message: 'the phrase chosen' });
  await page.settled({ atLeast: 300 });
  assert.ok('Ignore phrase' in (await buttons(page)), 'a phrase that is not marked can be ignored');
  await page.clickButton('Learning', { within: '.hl-popup' });
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-chunk'), { message: 'the phrase marked' });
  await close(page);
  await openWord(page, 'cocina');
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.marked-phrase-parts')?.textContent.includes('kitchen'), { message: 'its words say what they mean' });
  await page.clickButton('Add a definition', { within: '.hl-popup' });
  await page.waitFor(() => document.activeElement?.getAttribute('aria-label') === 'Your definition', { message: 'the box' });
  await page.session.send('Input.insertText', { text: 'in the kitchen' });
  await page.key('Enter');
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.word-panel-low-definition')?.textContent === 'in the kitchen', { message: "the reader's own definition" });
}
