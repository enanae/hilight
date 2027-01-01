/**
 * The buttons that practise the words beside them (27 Dec 2026: four of five returning readers had to look for Practice,
 * in Vocabulary first): "Practise 3 words" in Vocabulary and at a chapter's end. Close leads back to where it was pressed,
 * and a round left halfway goes on with its other words.
 */
import assert from 'node:assert/strict';
import { DESKTOP, PHONE, open, shot } from './lib/open-counting-lookups.mjs';

export const knownDefects = {};

const WORDS = ['Marta', 'casa', 'era'];
const CARD = '.practice-content:is([open], .practice-column) .practice-dots, .practice-content:is([open], .practice-column) .practice-choice';

async function openWithWords(ctx, size) {
  const page = await open(ctx, { size });
  for (const word of WORDS) await page.markWord(word);
  return page;
}

const buttonIn = (page, selector) =>
  page.evaluate((sel) => {
    const button = document.querySelector(sel) ?? window.__e2e.root().querySelector(sel);
    if (!button) return null;
    const { top, bottom, height } = button.getBoundingClientRect();
    return { text: button.textContent.trim(), top, bottom, height };
  }, selector);

/** Vocabulary's button says what comes, starts it without the start page, and Close opens Vocabulary again. */
async function vocabularyPractisesWhatItShows(ctx, size, name) {
  const page = await openWithWords(ctx, size);
  await page.openPlace('Vocabulary');
  await page.waitFor(() => document.querySelector('.vt-practise'), { message: 'the button in Vocabulary' });
  await page.settled({ atLeast: 400 });
  await shot(page, `${name}-vocabulary-practise`);
  const before = await buttonIn(page, '.vt-practise');
  assert.match(before.text, /Practise 3 words/);
  assert.ok(before.height >= 44, `the button is ${before.height} px high`);
  await page.evaluate(() => document.querySelector('.vt-practise').click());
  await page.waitFor((card) => document.querySelector(card), { message: 'the first card' }, CARD);
  assert.equal(await page.evaluate(() => document.querySelector('.practice-sources')), null, 'no start page between');
  await shot(page, `${name}-vocabulary-card`);
  // On a computer Close stands in the bar under the book.
  await page.clickButton('Close');
  await page.waitFor(() => document.querySelector('#vocab-panel.open .vt-practise'), { message: 'Vocabulary again' });
  await page.settled({ atLeast: 400 });
  const after = await buttonIn(page, '.vt-practise');
  assert.ok(Math.abs(after.top - before.top) <= 1, `the button is where it was (${before.top} -> ${after.top})`);
  // A search is for one word: no offer over its results.
  await page.evaluate(() => {
    const field = document.querySelector('#vocab-panel input[type="search"], #vocab-panel input[type="text"]');
    field.value = 'casa';
    field.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.waitFor(() => !document.querySelector('.vt-practise'), { message: 'no button while searching' });
  await page.close();
}

export async function phoneVocabularyPractisesWhatItShows(ctx) {
  await vocabularyPractisesWhatItShows(ctx, PHONE, 'phone');
}

export async function laptopVocabularyPractisesWhatItShows(ctx) {
  await vocabularyPractisesWhatItShows(ctx, DESKTOP, 'laptop');
}


/** The chapter's end shows the words marked in this reading and one button for them; Close leads back to the same place. */
export async function phoneAChapterEndPractisesTheWordsMarked(ctx) {
  const page = await openWithWords(ctx, PHONE);
  // An earlier chapter end was seen open: this one shows its first step (chapter-end.e2e.mjs).
  await page.evaluate(() => localStorage.setItem('hilight-chapter-end-seen', 'an earlier chapter'));
  await page.reload();
  await page.waitFor(() => !window.__e2e.busy() && window.__e2e.words().length > 0, { message: 'the book again' });
  await page.settled({ atLeast: 500 });
  await page.evaluate(() => {
    const scroller = window.__e2e.scroller();
    scroller.scrollTop = scroller.scrollHeight;
  });
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-end-practise'), { message: 'the button at the chapter end' });
  await page.settled({ atLeast: 500 });
  await shot(page, 'phone-chapter-end-practise');
  const shown = await page.evaluate(() => ({
    words: [...window.__e2e.root().querySelectorAll('.hl-end-words .panel-word')].map((word) => word.textContent),
    buttons: window.__e2e.root().querySelectorAll('.hl-end-practise').length,
    scrolled: window.__e2e.scroller().scrollTop,
  }));
  assert.deepEqual([...shown.words].sort(), ['casa', 'marta', 'ser'], 'the words marked in this reading');
  assert.equal(shown.buttons, 1);
  assert.match((await buttonIn(page, '.hl-end-practise')).text, /Practise 3 words/);
  await page.evaluate(() => window.__e2e.root().querySelector('.hl-end-practise').click());
  await page.waitFor((card) => document.querySelector(card), { message: 'the first card' }, CARD);
  await page.clickButton('Close', { within: '.practice-content' });
  await page.waitFor(() => !document.querySelector('.practice-content'), { message: 'Practice closed' });
  await page.settled({ atLeast: 500 });
  assert.ok(Math.abs((await page.evaluate(() => window.__e2e.scroller().scrollTop)) - shown.scrolled) <= 1, 'the same place in the book');
  await page.close();
}

/** A round left after one of three cards: the button offers the other two (a reader took the answers given for lost). */
export async function phoneARoundLeftHalfwayGoesOnWithItsOtherWords(ctx) {
  const page = await openWithWords(ctx, PHONE);
  await page.openPlace('Vocabulary');
  await page.waitFor(() => document.querySelector('.vt-practise'), { message: 'the button in Vocabulary' });
  await page.evaluate(() => document.querySelector('.vt-practise').click());
  await page.waitFor((card) => document.querySelector(card), { message: 'the first card' }, CARD);
  await page.settled({ atLeast: 400 });
  await page.clickButton('Show the definition', { within: '.practice-content', partial: true });
  await page.clickButton('Knew it', { within: '.practice-content', partial: true });
  await page.settled({ atLeast: 400 });
  await page.clickButton('Close', { within: '.practice-content' });
  await page.waitFor(() => /Practise the other 2 words/.test(document.querySelector('#vocab-panel.open .vt-practise')?.textContent), { message: 'the other two words offered' });
  await shot(page, 'phone-vocabulary-other-words');
  await page.close();
}

/** Marking the last word to practise Known, or the first one Learning, moves nothing in the list: the word stays under the pointer. */
export async function laptopMarkingInTheListKeepsTheButtonAndTheRow(ctx) {
  const page = await open(ctx, { size: DESKTOP });
  await page.markWord('casa');
  await page.openPlace('Vocabulary');
  await page.waitFor(() => document.querySelector('.vt-practise'), { message: 'the button in Vocabulary' });
  await page.settled({ atLeast: 500 });
  const word = '#vocab-panel .vb-row[data-key="casa"] .vb-row-word';
  const at = () => page.evaluate((sel) => window.__e2e.rect(document.querySelector(sel)), word);
  const before = await at();
  const pressUntil = async (level) => {
    await page.click(before.x, before.y, { pointer: 'mouse' });
    await page.waitFor(([sel, wanted]) => document.querySelector(sel)?.dataset.level === wanted, { message: `level ${level}` }, [word, level]);
    await page.settled({ atLeast: 300 });
    assert.ok(Math.abs((await at()).y - before.y) <= 1, `the word is where it was at level ${level}`);
  };
  await pressUntil('2');
  assert.deepEqual(await page.evaluate(() => { const b = document.querySelector('.vt-practise'); return [b.textContent.trim(), b.disabled]; }), ['No words to practise', true]);
  await shot(page, 'laptop-vocabulary-none-left');
  await pressUntil('0');
  await pressUntil('1');
  assert.match((await buttonIn(page, '.vt-practise')).text, /Practise 1 word/);
  await page.close();
}
