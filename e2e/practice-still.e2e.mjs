/**
 * Nothing on a Practice card moves when the reader answers it (Ane, 10 Dec: on a Recognise card, picking a definition
 * moved the sentence down by a few pixels, as the Check or fix the definition button came beside the word only then).
 * A session of every word due for the well-used reader, so that it meets each step; on each card the place of every
 * part is taken before the answer (a pick, or Show) and after it, and each part there both times must not have moved.
 * The chosen definition shows by its outline only, with no tick beside it.
 */
import assert from 'node:assert/strict';
import { LAPTOP, openFullReader, openPlace, PHONE, settle } from './lib/full-reader.mjs';
import { chooseDueOrNew } from './lib/practice-start.mjs';

export const knownDefects = {};

export const timeouts = { phonePracticeCardsStayStillWhenAnswered: 240_000, smallPhonePracticeCardsStayStillWhenAnswered: 240_000, laptopPracticeCardsStayStillWhenAnswered: 240_000 };

const CARDS = 14;
const PARTS = [
  '.practice-dots-area',
  '.practice-kind',
  '.practice-word',
  '.practice-check-button',
  '.practice-card .practice-sentence',
  '.practice-meaning',
  '.practice-choice',
  '.practice-actions button',
];

/** Where each part of the card is: its top and left, by selector and place among its kind. */
function placesOf(parts) {
  const out = {};
  for (const selector of parts) {
    [...document.querySelectorAll(`.practice-content ${selector}`)].forEach((el, i) => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 || r.height > 0) out[`${selector} #${i}`] = { top: Math.round(r.top), left: Math.round(r.left) };
    });
  }
  return out;
}

/** In the page: why the first lines of the answer shown are out of sight, or null when they are seen. */
function answerOutOfSight() {
  const answer = document.querySelector('.practice-answer');
  if (!answer) return null;
  const card = answer.closest('.practice-card').getBoundingClientRect();
  const room = answer.parentElement.getBoundingClientRect();
  const seen = Math.min(room.bottom, card.bottom) - Math.max(room.top, card.top);
  return seen >= Math.min(answer.scrollHeight, 60) - 1 ? null : `${Math.round(seen)} of ${answer.scrollHeight} px`;
}

/** What the card asks the reader to do. */
const stepName = () => document.querySelector('.practice-task')?.textContent.trim() ?? '?';

async function cardKind(page) {
  return page.waitFor(
    () => {
      if (document.querySelector('.practice-end')) return 'end';
      if (document.querySelector('.practice-card .hl-placeholder, .practice-choice-waiting')) return null;
      if (document.querySelector('.practice-choice:not(:disabled)')) return 'choice';
      return document.querySelector('.practice-show:not(:disabled)') ? 'recall' : null;
    },
    { timeout: 30_000, message: 'a card or the end' },
  );
}

async function cardsStayStill(page, { needs = [] } = {}) {
  const steps = new Set();
  for (let n = 0; n < CARDS; n++) {
    if ((await cardKind(page)) === 'end') break;
    // Asked again once the card has settled: a card whose choices are still on their way can show Show first.
    await settle(page, 500);
    const kind = await cardKind(page);
    if (kind === 'end') break;
    const step = await page.evaluate(stepName);
    steps.add(step);
    const before = await page.evaluate(placesOf, PARTS);
    if (kind === 'choice') {
      await page.key(n % 3 === 0 ? '3' : '1');
      await page.waitFor(() => document.querySelector('.practice-choice.right'), { message: 'the pick shown' });
    } else {
      await page.key(' ');
      await page.waitFor(() => document.querySelector('.practice-knew'), { message: 'the answer shown' });
    }
    await settle(page, 400);
    const after = await page.evaluate(placesOf, PARTS);
    const cut = await page.evaluate(answerOutOfSight);
    assert.equal(cut, null, `the answer on the ${step} card is in sight (card ${n + 1}): ${cut}`);
    const moved = Object.keys(before)
      .filter((key) => key in after && !key.startsWith('.practice-actions button'))
      .filter((key) => Math.abs(before[key].top - after[key].top) > 1 || Math.abs(before[key].left - after[key].left) > 1)
      .map((key) => `${key}: ${JSON.stringify(before[key])} -> ${JSON.stringify(after[key])}`);
    assert.deepEqual(moved, [], `nothing on the ${step} card moves when it is answered (card ${n + 1})`);
    if (kind === 'choice') {
      const tick = await page.evaluate(() => {
        const right = document.querySelector('.practice-choice.right');
        return [...right.childNodes].some((node) => node.nodeType === Node.ELEMENT_NODE ? !node.classList.contains('visually-hidden') && node.textContent.includes('✓') : node.textContent.includes('✓'));
      });
      assert.equal(tick, false, 'no tick beside the chosen definition: its outline shows it');
      await page.key('Enter');
    } else {
      await page.key(n % 2 === 0 ? '1' : '2');
    }
    await settle(page, 200);
  }
  for (const step of needs) assert.ok(steps.has(step), `the session met ${step}: ${[...steps].join(', ')}`);
}

async function startAllDue(page) {
  await chooseDueOrNew(page);
  await page.clickButton('All', { within: '.practice' });
  await page.clickButton('Start with', { within: '.practice', partial: true });
  await page.waitFor(() => document.querySelector('.practice-dots-area .practice-dot.now'), { message: 'a practice session' });
}

export async function phonePracticeCardsStayStillWhenAnswered(ctx) {
  const page = await openFullReader(ctx, PHONE);
  await openPlace(page, 'Practice', '.practice-content[open]');
  await startAllDue(page);
  await cardsStayStill(page);
}

/** The smallest phones, where a long sentence and a long answer share the least room (Ane's number 20, 29 Dec 2026). */
export async function smallPhonePracticeCardsStayStillWhenAnswered(ctx) {
  const page = await openFullReader(ctx, { width: 320, height: 568 });
  await openPlace(page, 'Practice', '.practice-content[open]');
  await startAllDue(page);
  await cardsStayStill(page);
}

export async function laptopPracticeCardsStayStillWhenAnswered(ctx) {
  const page = await openFullReader(ctx, LAPTOP);
  await openPlace(page, 'Practice', '.practice-content:is([open], .practice-column)');
  await startAllDue(page);
  await cardsStayStill(page);
}

/** Canned nouns besides "casa", so that a Recognise card has two wrong options of its own word class (src/practice/word-class.ts). */
const MORE_NOUNS = {
  perro: { es: [{ partOfSpeech: 'Noun', language: 'Spanish', definitions: [{ definition: 'dog', examples: [] }] }] },
  ventana: { es: [{ partOfSpeech: 'Noun', language: 'Spanish', definitions: [{ definition: 'window', examples: [] }] }] },
};

/**
 * New nouns with canned definitions, saved as Learning: the first card of a new one is Recognise. All three are nouns,
 * since Recognise offers only definitions of the same word class as the answer (Ane, 10 Dec).
 */
export async function phoneRecogniseCardStaysStillWhenADefinitionIsPicked(ctx) {
  const saved = Object.keys(MORE_NOUNS).map((w) => ctx.fixtures.definitions[w]);
  Object.assign(ctx.fixtures.definitions, MORE_NOUNS);
  try {
    await recogniseCardStaysStill(ctx);
  } finally {
    Object.keys(MORE_NOUNS).forEach((w, i) => {
      if (saved[i] === undefined) delete ctx.fixtures.definitions[w];
      else ctx.fixtures.definitions[w] = saved[i];
    });
  }
}

async function recogniseCardStaysStill(ctx) {
  const page = await ctx.newPage({ newReaderDefaults: true, gestures: 'ring' });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  for (const word of ['casa', 'perro', 'ventana']) {
    const rect = await page.wordRect(word, 0, { scroll: true });
    await page.click(rect.x, rect.y);
    await page.waitFor((w) => window.__e2e.levelsOf(w)[0] === '1', { message: `"${word}" saved` }, word);
  }
  await page.escapeOut();
  await page.key('Escape');
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'the word panel closed' });
  await page.openPlace('Practice');
  await page.waitFor(() => document.querySelector('.practice-content:is([open], .practice-column) .practice-sources'), { message: 'the start screen' });
  await chooseDueOrNew(page);
  await page.clickButton('Start with', { within: '.practice', partial: true });
  await page.waitFor(() => document.querySelector('.practice-dots-area .practice-dot.now'), { message: 'a practice session' });
  await cardsStayStill(page, { needs: ['Pick the definition'] });
}
