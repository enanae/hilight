/**
 * The panel of a phrase the reader has marked (src/app/components/word-panel/MarkedPhrase.tsx). Ane, 25 Dec 2026: a
 * phrase already marked is not offered again as something new; it opens whole, and the reader picks single words of it.
 */
import assert from 'node:assert/strict';
import { pointsAlong } from './lib/points.mjs';
import { pressPhraseCard } from './lib/phrase-card.mjs';

export const knownDefects = {};

const LAPTOP = { width: 1280, height: 800, mobile: false };

/** A translator in the browser that knows the book's sentences and says which words the phrase turned into. */
const TRANSLATOR = `Object.defineProperty(globalThis, 'Translator', { configurable: true, value: {
  availability: async () => 'available',
  create: async () => ({ translate: async (text) => ({
    'Marta volvió a leer la carta.': 'Marta read the letter again.',
    'Nadie volvió a hablar del viaje.': 'Nobody spoke of the journey again.',
    'Al final su hermana volvió a cantar en la cocina.': 'In the end her sister sang in the kitchen again.',
  })[text] ?? 'something else', destroy() {} }),
} });`;
const NO_TRANSLATOR = `Object.defineProperty(globalThis, 'Translator', { value: undefined, configurable: true });`;

async function openBook(ctx, script, size = {}) {
  const page = await ctx.newPage({ newReaderDefaults: true, formTables: 'real', ...size });
  await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: script });
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanishVolvioA);
  await page.waitForBook();
  return page;
}

async function openWord(page, text, nth = 0) {
  const at = await page.wordRect(text, nth, { scroll: true });
  await page.longPress(at.x, at.y);
  await page.waitFor(() => window.__e2e.popup(), { message: `the panel of ${text}` });
}

async function close(page) {
  await page.key('Escape');
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'the panel closed' });
}

/** Marks the pattern "volvió a" from the card the word's panel offers it on. */
async function markPattern(page) {
  await openWord(page, 'volvió');
  await page.waitFor(() => window.__e2e.popup()?.querySelector('button.pattern-card'), { message: "the pattern's card", timeout: 10_000 });
  await pressPhraseCard(page);
  await page.waitFor(() => window.__e2e.button('Learning', '.hl-popup') && !window.__e2e.popup().querySelector('button.pattern-card'), { message: "the pattern's own panel" });
  await page.settled({ atLeast: 200 });
  await page.clickButton('Learning', { within: '.hl-popup' });
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-chunk[data-level="1"]'), { message: 'the pattern marked' });
  await close(page);
}

const text = (page, selector) => page.evaluate((s) => window.__e2e.popup()?.querySelector(s)?.textContent.replace(/[\s\u2060]+/g, ' ').trim() ?? null, selector);
const place = (page, label) => page.evaluate((l) => window.__e2e.rect(window.__e2e.button(l, '.hl-popup')), label);

async function pressInPlace(page, label) {
  const before = await place(page, label);
  await page.click(before.x, before.y);
  await page.settled({ atLeast: 300 });
  const after = await place(page, label);
  assert.ok(Math.hypot(after.x - before.x, after.y - before.y) < 2, `${label} stays under the finger (${JSON.stringify({ before, after })})`);
}

async function opensWholeWithExamples(page) {
  await markPattern(page);
  await openWord(page, 'volvió');
  await page.waitFor(() => { const translate = window.__e2e.button('Translate the sentence', '.hl-popup'); return translate && getComputedStyle(translate).visibility === 'visible'; }, { message: 'the marked phrase, where this device translates', timeout: 10_000 });
  assert.equal(await text(page, 'button.pattern-card'), null, 'the phrase is not offered again');
  assert.equal(await text(page, '.marked-phrase-line .book-lang'), 'volvió a leer', 'the phrase with the word it leads to');
  assert.equal(await text(page, '.marked-phrase-line .level-mark'), 'volvió a', 'only its own words wear its level');
  assert.match(await text(page, '.marked-phrase-definition'), /again/);
  assert.equal(await text(page, '.marked-phrase-english'), null, 'the sentence in English waits for its button (Ane, 28 Dec 2026)');
  await page.settled({ atLeast: 300 });
  await pressInPlace(page, 'Translate the sentence');
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.marked-phrase-english'), { message: 'the sentence in English' });
  assert.equal(await text(page, '.marked-phrase-english'), 'Marta read the letter again. Translation');
  await pressInPlace(page, 'Translate the sentence');
  assert.equal(await text(page, '.marked-phrase-english'), null, 'pressed again, it is hidden');

  await page.waitFor(() => { const more = window.__e2e.button('More examples', '.hl-popup'); return more && getComputedStyle(more).visibility === 'visible'; }, { message: 'the other sentences found', timeout: 10_000 });
  await page.settled({ atLeast: 300 });
  await pressInPlace(page, 'More examples');
  const examples = await page.waitFor(() => {
    const all = [...window.__e2e.popup().querySelectorAll('.marked-phrase-example')].map((el) => [...el.querySelectorAll('p')].map((p) => p.textContent));
    return all.length > 0 && all;
  }, { message: 'other sentences of the book' });
  assert.deepEqual(examples[0], ['Nadie volvió a hablar del viaje.', 'Nobody spoke of the journey again.']);
  await pressInPlace(page, 'More examples');
  assert.equal(await text(page, '.marked-phrase-example'), null, 'pressed again, they are closed');
}

export async function phoneAMarkedPatternOpensWholeWithMoreExamples(ctx) {
  await opensWholeWithExamples(await openBook(ctx, TRANSLATOR));
}

export async function laptopAMarkedPatternOpensWholeWithMoreExamples(ctx) {
  await opensWholeWithExamples(await openBook(ctx, TRANSLATOR, LAPTOP));
}

async function wordByWordAndBack(page) {
  await markPattern(page);
  await openWord(page, 'volvió');
  await page.waitFor(() => window.__e2e.button('Word by word', '.hl-popup'), { message: 'the marked phrase' });
  await page.settled({ atLeast: 300 });
  await pressInPlace(page, 'Word by word');
  assert.deepEqual(await page.evaluate(() => [...window.__e2e.popup().querySelectorAll('.marked-phrase-word .book-lang')].map((el) => el.textContent)), ['volvió', 'a', 'leer']);
  const word = await page.evaluate(() => window.__e2e.rect(window.__e2e.popup().querySelector('.marked-phrase-word')));
  await page.click(word.x, word.y);
  await page.waitFor(() => window.__e2e.popupLabel() === 'Definition of volvió', { message: "the word's own panel" });
  const card = await page.waitFor(() => {
    const el = window.__e2e.popup()?.querySelector('button.marked-phrase-card');
    return el && { words: el.querySelector('.marked-phrase-card-words').textContent, level: el.querySelector('.marked-phrase-card-level').textContent };
  }, { message: 'the marked phrase with its level' });
  assert.deepEqual(card, { words: 'volvió a leer', level: 'Learning' });
  assert.equal(await text(page, 'button.pattern-card'), null, 'and not offered as something new');
  await page.settled({ atLeast: 300 });
  const back = await page.evaluate(() => window.__e2e.rect(window.__e2e.popup().querySelector('button.marked-phrase-card')));
  await page.click(back.x, back.y);
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.marked-phrase-line'), { message: 'back on the whole phrase' });
}

export async function phoneAWordOfAMarkedPhraseIsOpenedAndLeadsBack(ctx) {
  await wordByWordAndBack(await openBook(ctx, NO_TRANSLATOR));
}

export async function laptopAWordOfAMarkedPhraseIsOpenedAndLeadsBack(ctx) {
  await wordByWordAndBack(await openBook(ctx, NO_TRANSLATOR, LAPTOP));
}

/** Ane, 26 Dec 2026: "Definitions under the words", in place of a line that says there is none. */
export async function phoneAMarkedPhraseWithNoDefinitionShowsItsWords(ctx) {
  const page = await openBook(ctx, NO_TRANSLATOR);
  const from = await page.wordRect('en', 0, { scroll: true });
  const to = await page.wordRect('cocina', 0);
  await page.dragFinger(pointsAlong(from, to));
  await page.waitFor(() => window.__e2e.popupLabel() === 'Phrase: en la cocina', { message: 'the phrase chosen' });
  await page.settled({ atLeast: 200 });
  await page.clickButton('Learning', { within: '.hl-popup' });
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-chunk'), { message: 'the phrase marked' });
  await close(page);
  await openWord(page, 'cocina');
  const words = await page.waitFor(() => {
    const parts = [...(window.__e2e.popup()?.querySelectorAll('.marked-phrase-part') ?? [])];
    return parts.length > 0 && parts.map((el) => el.querySelector('.marked-phrase-part-word').textContent);
  }, { message: 'the words of the phrase', timeout: 10_000 });
  assert.deepEqual(words, ['en', 'la', 'cocina']);
  assert.ok(await page.evaluate(() => Boolean(window.__e2e.button('Add a definition', '.hl-popup'))), 'the reader can add one');
  assert.doesNotMatch(await text(page, '.marked-phrase'), /No definition/);
  await page.clickButton('Add a definition', { within: '.hl-popup' });
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.phrase-low-box textarea, .phrase-low-box input'), { message: 'the box for it' });
}
