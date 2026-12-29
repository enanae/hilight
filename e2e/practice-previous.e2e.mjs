/**
 * Previous in Practice (Ane, 10 Dec): no message line or Undo after an answer; instead a short ‹ at the start of the
 * answer band, a quarter of its width as the word panel's ‹ beside Next word, takes the reader back to the card before
 * shown as it was answered: a cross on a wrong pick, the right answer filled, or the button pressed marked (Ane, 10 Dec: "what
 * i picked should be marked"), and Next gives that answer again, so nothing counts twice. Greyed out on the first card, it keeps its room, so the main button beside it stands in
 * the same place on every card (design rule 5).
 */
import assert from 'node:assert/strict';
import { settle } from './lib/full-reader.mjs';
import { chooseDueOrNew } from './lib/practice-start.mjs';

export const knownDefects = {};

const box = (page, selector) =>
  page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom), width: Math.round(r.width), disabled: el.disabled === true };
  }, selector);

async function startPractice(page, ctx) {
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  for (const word of ['casa', 'hablaba', 'río']) {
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
  await page.waitFor(() => document.querySelector('.practice-dots'), { message: 'a session' });
}

/** The card's main button once it is there (its choices' Next, or Show), with Previous and the band beside it. */
async function bandOfTheCard(page) {
  await page.waitFor(() => document.querySelector('.practice-choice:not(:disabled), .practice-show, .practice-knew'), { message: "the card's answers" });
  return { main: await box(page, '.practice-actions .btn-primary'), previous: await box(page, '.practice-actions .practice-prev'), band: await box(page, '.practice-actions') };
}

/** Answers the card shown with the right choice or Knew it, and returns the word it was on. */
async function answer(page) {
  const word = await page.evaluate(() => document.querySelector('.practice-card .practice-word')?.textContent ?? null);
  if (await page.evaluate(() => document.querySelectorAll('.practice-choice').length === 3)) {
    await page.key('1');
    await page.waitFor(() => document.querySelector('.practice-choice.right'), { message: 'picked' });
    await page.key('Enter');
  } else {
    if (await page.evaluate(() => !document.querySelector('.practice-knew'))) await page.clickButton('Show the', { within: '.practice', partial: true });
    await page.clickButton('Knew it', { within: '.practice', partial: true });
  }
  return word;
}

async function previousGoesBack(page) {
  const first = await bandOfTheCard(page);
  assert.ok(first.previous, 'Previous is in the band');
  assert.equal(first.previous.disabled, true, 'Previous is greyed out on the first card');
  assert.ok(first.previous.left < first.main.left, 'Previous is before the main button');
  assert.ok(first.main.left - first.previous.right >= 8, `at least 8 px between Previous and the main button: ${JSON.stringify(first)}`);
  assert.ok(first.previous.width * 2 < first.main.width, `Previous is shorter than the main button: ${JSON.stringify(first)}`);
  assert.ok(first.previous.width >= 44, 'Previous is a finger wide');
  // Did not know and Knew it share the rest of the band equally, each on one line.
  await page.evaluate(() => document.querySelector('.practice-show')?.click());
  const pair = await page.evaluate(() => ['.practice-missed', '.practice-knew'].map((s) => document.querySelector(s)).filter(Boolean).map((b) => ({ width: Math.round(b.getBoundingClientRect().width), fits: (() => {
    // The words' own box inside the button's (its scrollWidth also counts the finger's wider hit area, ::after).
    const range = document.createRange();
    range.selectNodeContents(b);
    const words = range.getBoundingClientRect();
    const own = b.getBoundingClientRect();
    return words.left >= own.left - 0.5 && words.right <= own.right + 0.5;
  })() })));
  if (pair.length === 2) {
    assert.ok(Math.abs(pair[0].width - pair[1].width) <= 1, `Did not know and Knew it are as wide as each other: ${JSON.stringify(pair)}`);
    assert.ok(pair.every((p) => p.fits), `their words fit: ${JSON.stringify(pair)}`);
  }

  const dotsBefore = await page.evaluate(() => [...document.querySelectorAll('.practice-dots .practice-dot')].map((d) => d.className));
  await answer(page);
  const dotsAfter = await page.evaluate(() => [...document.querySelectorAll('.practice-dots .practice-dot')].map((d) => d.className));
  const second = await bandOfTheCard(page);
  assert.equal(await page.evaluate(() => document.querySelector('.message-line')), null, 'no message line after an answer');
  assert.equal(second.previous.disabled, false, 'Previous can go back after an answer');
  assert.deepEqual({ left: second.main.left, bottom: second.main.bottom }, { left: first.main.left, bottom: first.main.bottom }, 'the main button stays in its place');
  assert.deepEqual(second.previous, { ...first.previous, disabled: false }, 'Previous stays in its place');

  await page.clickButton('Previous card', { within: '.practice' });
  await page.waitFor(
    (before) => JSON.stringify([...document.querySelectorAll('.practice-dots .practice-dot')].map((d) => d.className)) === JSON.stringify(before),
    { message: 'the first card again, its dot as it was' },
    dotsBefore,
  );
  const again = await bandOfTheCard(page);
  assert.equal(again.previous.disabled, true, 'Previous greyed out again on the first card');
  // The card shows how it was answered (the first choice picked, or Knew it), and Next is there to go on.
  const shown = await page.evaluate(() => {
    const choices = [...document.querySelectorAll('.practice-choice')];
    if (choices.length === 3) {
      return { kind: 'pick', picked: choices.findIndex((c) => c.getAttribute('aria-pressed') === 'true'), right: choices.some((c) => c.classList.contains('right')), next: document.querySelector('.practice-next')?.disabled === false };
    }
    return { kind: 'recall', knew: !!document.querySelector('.practice-knew.practice-given[aria-pressed="true"]'), missed: !!document.querySelector('.practice-missed.practice-given'), answer: !!document.querySelector('.practice-answer') };
  });
  if (shown.kind === 'pick') assert.deepEqual(shown, { kind: 'pick', picked: 0, right: true, next: true }, 'the pick is marked and Next can go on');
  else assert.deepEqual(shown, { kind: 'recall', knew: true, missed: false, answer: true }, 'the answer shows and Knew it is marked');
  // Going on gives the same answer once: the dots are as they were after the first answer.
  if (shown.kind === 'pick') await page.key('Enter');
  else await page.clickButton('Knew it', { within: '.practice', partial: true });
  await page.waitFor(
    (after) => JSON.stringify([...document.querySelectorAll('.practice-dots .practice-dot')].map((d) => d.className)) === JSON.stringify(after),
    { message: 'the dots as after the first answer' },
    dotsAfter,
  );
}

export async function phonePreviousGoesBackToTheCardBefore(ctx) {
  const page = await ctx.newPage({ gestures: 'ring' });
  await startPractice(page, ctx);
  await previousGoesBack(page);
}

export async function smallPhonePreviousGoesBackToTheCardBefore(ctx) {
  const page = await ctx.newPage({ width: 320, height: 568, gestures: 'ring' });
  await startPractice(page, ctx);
  await previousGoesBack(page);
}

export async function laptopPreviousGoesBackToTheCardBefore(ctx) {
  const page = await ctx.newPage({ width: 1280, height: 800, mobile: false });
  await startPractice(page, ctx);
  await previousGoesBack(page);
}

/**
 * Alone at a session's end, ‹ said nothing to a beginner (walkthrough, 10 Dec): it names the card it goes back to,
 * "Back to hablar", from the place where ‹ stood on every card, and takes the reader back to that card.
 */
export async function phoneLonePreviousAtTheEndNamesItsCard(ctx) {
  const page = await ctx.newPage({ gestures: 'ring' });
  await startPractice(page, ctx);
  let last = null;
  let onCard = null;
  for (let i = 0; i < 12; i++) {
    const kind = await page.waitFor(() => (document.querySelector('.practice-end') ? 'end' : document.querySelector('.practice-choice:not(:disabled), .practice-show') ? 'card' : null), { message: 'a card or the end' });
    if (kind === 'end') break;
    onCard = (await bandOfTheCard(page)).previous;
    last = await answer(page);
  }
  await page.waitFor(() => document.querySelector('.practice-end'), { message: 'the end' });
  const end = await page.evaluate(() => {
    const b = document.querySelector('.practice-end-actions .practice-prev');
    const r = b?.getBoundingClientRect();
    return b && { text: b.textContent.trim(), alone: document.querySelector('.practice-end-actions .btn-primary') === null, left: Math.round(r.left), bottom: Math.round(r.bottom) };
  });
  assert.ok(end, 'Previous at the end');
  if (end.alone) {
    assert.ok(last, 'the last card had a word');
    assert.equal(end.text, `Back to ${last}`, 'it names the card it goes back to');
    assert.deepEqual({ left: end.left, bottom: end.bottom }, { left: onCard.left, bottom: onCard.bottom }, 'it starts where ‹ stood on the cards');
    await shot(page, 'end-named-previous');
    await page.clickButton(`Back to ${last}`, { within: '.practice', partial: true });
    // The word itself: back on a card already answered, its word class ("Verb") shows beside it (#1071).
    await page.waitFor((w) => document.querySelector('.practice-card .practice-word')?.firstElementChild?.textContent === w, { message: 'back on that card' }, last);
  } else assert.equal(end.text, '', 'beside a main button it stays a short ‹');
}

const shot = (page, name) => (process.env.E2E_SHOTS ? page.screenshot(`${process.env.E2E_SHOTS}/${name}.png`) : null);

/**
 * Close in a running session took the reader out of Practice, when they wanted to go on practising (Ane, 10 Dec). While
 * a card is shown, the row where Close was says "‹ Practice" and goes back to Practice's start, which offers to go on
 * with the session; Escape takes the same step. On the start page Close leaves Practice, as before.
 */
export async function phonePracticeStepsBackToItsStart(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  for (const word of ['casa', 'hablaba', 'río']) {
    await page.markWord(word);
    await page.waitFor((w) => window.__e2e.levelsOf(w)[0] === '1', { message: `"${word}" saved` }, word);
  }
  await page.escapeOut();
  await page.key('Escape');
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'the word panel closed' });
  await page.openPlace('Practice');
  await page.waitFor(() => document.querySelector('.practice-content .practice-sources'), { message: 'the start screen' });
  const closeOnStart = await box(page, '.practice-content .frame-last .frame-close');
  assert.ok(closeOnStart, 'Close on the start page');
  await chooseDueOrNew(page);
  await page.clickButton('Start with', { within: '.practice', partial: true });
  await page.waitFor(() => document.querySelector('.practice-dots'), { message: 'a session' });
  await answer(page);
  await bandOfTheCard(page);
  const row = await page.evaluate(() => [...document.querySelectorAll('.practice-content .frame-last button')].map((b) => b.textContent.trim()));
  // One row (Ane, 29 Dec, number 22): ‹ Practice before Close, which ends where it did (back-close.e2e.mjs).
  assert.deepEqual(row, ['Practice', 'Close'], `the last row is ‹ Practice, then Close: ${row}`);
  const back = await box(page, '.practice-content .frame-last .frame-back');
  const close = await box(page, '.practice-content .frame-last .frame-close');
  assert.deepEqual([close.top, close.right, close.bottom], [closeOnStart.top, closeOnStart.right, closeOnStart.bottom], 'Close is on the same row as on the start page');
  assert.deepEqual([back.top, back.right + 16], [close.top, close.left], '‹ Practice is beside Close');
  await shot(page, 'session-back-to-practice');
  await page.clickButton('Practice', { within: '.practice-content .frame-last' });
  await page.waitFor(() => document.querySelector('.practice-content .practice-sources'), { message: 'back at the start' });
  assert.ok(await page.evaluate(() => document.querySelector('.practice-content .practice-resume') !== null), 'the start offers to go on where you stopped');
  await shot(page, 'session-back-at-start');
  // Escape from a card takes the same step.
  await chooseDueOrNew(page);
  await page.clickButton('Start with', { within: '.practice', partial: true });
  await page.waitFor(() => document.querySelector('.practice-dots'), { message: 'a session again' });
  await page.key('Escape');
  await page.waitFor(() => document.querySelector('.practice-content .practice-sources'), { message: 'Escape back at the start' });
  // On the start page Close leaves Practice.
  await page.clickButton('Close', { within: '.practice-content .frame-last' });
  await page.waitFor(() => !document.querySelector('.practice-content'), { message: 'Practice closed' });
}

/**
 * Back to the last card from the session's end, and then ‹ Practice: the answer was lost, and Practice offered the word
 * as not practised yet (29 Dec 2026; nine of ten simulated readers went this way).
 */
export async function phoneTheLastAnswerIsKeptAfterLookingAtItsCard(ctx) {
  const page = await ctx.newPage({ gestures: 'ring' });
  await startPractice(page, ctx);
  const practised = () => page.evaluate(() => new Promise((resolve, reject) => {
    const open = indexedDB.open('hilight-practice');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const read = open.result.transaction('words').objectStore('words').getAll();
      read.onsuccess = () => {
        open.result.close();
        resolve(read.result.map(({ word, record }) => `${word} ${record.answers}`).sort());
      };
    };
  }));
  for (let i = 0; i < 12; i++) {
    const kind = await page.waitFor(() => (document.querySelector('.practice-end') ? 'end' : document.querySelector('.practice-choice:not(:disabled), .practice-show') ? 'card' : null), { message: 'a card or the end' });
    if (kind === 'end') break;
    await answer(page);
  }
  const atTheEnd = await practised();
  assert.equal(atTheEnd.length, 3, `three words practised: ${atTheEnd}`);
  await page.evaluate(() => document.querySelector('.practice-end-actions .practice-prev').click());
  await page.waitFor(() => document.querySelector('.practice-card'), { message: 'back on the last card' });
  await page.clickButton('Practice', { within: '.practice-content .frame-last' });
  await page.waitFor(() => !document.querySelector('.practice-card'), { message: 'the start of Practice' });
  await settle(page);
  assert.deepEqual(await practised(), atTheEnd, 'every answer is kept');
}

const MORE_NOUNS = {
  perro: { es: [{ partOfSpeech: 'Noun', language: 'Spanish', definitions: [{ definition: 'dog', examples: [] }] }] },
  ventana: { es: [{ partOfSpeech: 'Noun', language: 'Spanish', definitions: [{ definition: 'window', examples: [] }] }] },
};

/**
 * Back on a Recognise card with Previous, the card came back blank, "Pick a definition first" and Next greyed out (Ane,
 * 10 Dec: "what i picked should be marked don't you think?"). It now comes back as it was answered: a cross on a wrong pick,
 * the right definition filled, Next ready to go on. New nouns with canned definitions start at Recognise
 * (practice-still.e2e.mjs).
 */
export async function phoneRecognisePickIsMarkedAfterPrevious(ctx) {
  const saved = Object.keys(MORE_NOUNS).map((w) => ctx.fixtures.definitions[w]);
  Object.assign(ctx.fixtures.definitions, MORE_NOUNS);
  try {
    const page = await ctx.newPage({ gestures: 'ring' });
    await page.goto(ctx.appUrl);
    if (process.env.E2E_SHOTS) {
      await page.evaluate(() => localStorage.setItem('hilight-theme', 'dark'));
      await page.reload();
    }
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
    await page.waitFor(() => document.querySelectorAll('.practice-choice:not(:disabled)').length === 3, { message: 'a Recognise card' });
    // The first choice picked, right or wrong.
    const texts = await page.evaluate(() => [...document.querySelectorAll('.practice-choice .practice-choice-text')].map((t) => t.textContent));
    await page.key('1');
    await page.waitFor(() => document.querySelector('.practice-choice.right'), { message: 'picked' });
    const answered = await page.evaluate(() => [...document.querySelectorAll('.practice-choice')].map((c) => c.className.replace('practice-choice', '').trim()));
    await shot(page, 'recognise-answered');
    await page.key('Enter');
    await page.waitFor((before) => JSON.stringify([...document.querySelectorAll('.practice-choice .practice-choice-text')].map((t) => t.textContent)) !== JSON.stringify(before) || !document.querySelector('.practice-choice'), { message: 'the next card' }, texts);
    await page.clickButton('Previous card', { within: '.practice' });
    await page.waitFor((t) => JSON.stringify([...document.querySelectorAll('.practice-choice .practice-choice-text')].map((x) => x.textContent)) === JSON.stringify(t), { message: 'the Recognise card again' }, texts);
    await settle(page);
    await shot(page, 'recognise-after-previous');
    const back = await page.evaluate(() => ({
      classes: [...document.querySelectorAll('.practice-choice')].map((c) => c.className.replace('practice-choice', '').trim()),
      pressed: [...document.querySelectorAll('.practice-choice')].map((c) => c.getAttribute('aria-pressed')),
      reason: document.querySelector('.reason-line')?.textContent.trim() ?? '',
      next: document.querySelector('.practice-next')?.disabled,
    }));
    assert.deepEqual(back.classes, answered, 'the pick and the right answer are marked as they were');
    assert.equal(back.pressed[0], 'true', 'the first choice shows as picked');
    const words = Object.keys(MORE_NOUNS).concat('casa', 'perro', 'ventana').join('|');
    const line = back.classes[0] === 'right' ? /^$/ : new RegExp(`^“${texts[0]}” is (${words})\\.$`, 'u');
    assert.match(back.reason, line, 'the line it had, not "Pick a definition first"');
    assert.equal(back.next, false, 'Next can go on');
  } finally {
    Object.keys(MORE_NOUNS).forEach((w, i) => {
      if (saved[i] === undefined) delete ctx.fixtures.definitions[w];
      else ctx.fixtures.definitions[w] = saved[i];
    });
  }
}
