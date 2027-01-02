/**
 * The practice warm-up (stories P1 to P7) on a phone: four words of chapter
 * two saved, the warm-up offered under the last line of chapter one, a
 * session started from there with its dots, cards at Recognise and Remember,
 * a missed word coming back, the end screen with the share known grown, and
 * "Start El puente" opening the next chapter. Then practice from the menu,
 * with its two choices. The answer buttons stay in one place from card to
 * card and are at least 44 px tall.
 *
 * E2E_SHOTS=<dir> also writes screenshots of each screen there.
 */
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { DUE_OR_NEW, chooseDueOrNew } from './lib/practice-start.mjs';

export const knownDefects = {};

const shotsDir = process.env.E2E_SHOTS ?? null;
const shot = (page, name) => (shotsDir ? page.screenshot(join(shotsDir, `${name}.png`)) : Promise.resolve());

/** Tap each word once, to learning. */
async function markLearning(page, words) {
  for (const word of words) {
    await page.markWord(word);
    await page.waitFor((w) => window.__e2e.levelsOf(w)[0] === '1', { message: `"${word}" set to learning` }, word);
  }
  // The word panel, gone on to the next word, is closed: back on the page, as a reader is before Practice.
  await page.key('Escape');
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'the word panel closed' });
}

/** The card shown: its kind, the word (null while hidden) and the answer buttons with their places. */
function cardState(page) {
  return page.evaluate(() => {
    const dialog = document.querySelector('.practice-content');
    if (!dialog) return null;
    const label = (b) => b.textContent.replace(/\s+/g, ' ').trim();
    return {
      end: dialog.querySelector('.practice-end-title') !== null,
      word: dialog.querySelector('.practice-card .practice-word')?.textContent ?? null,
      choices: [...dialog.querySelectorAll('.practice-choice')].map(label),
      buttons: [...dialog.querySelectorAll('.practice-actions button')].map((b) => ({ label: label(b), ...(({ top, bottom, height }) => ({ top, bottom, height }))(b.getBoundingClientRect()) })),
      dots: [...dialog.querySelectorAll('.practice-dots .practice-dot')].map((d) => d.className.replace('practice-dot ', '')),
    };
  });
}

export async function warmUpFromAChaptersEnd(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  // Chapter two: save four of its words.
  await page.evaluate(() => window.__e2e.root().querySelector('.hl-end-banner').click());
  await page.waitFor(() => window.__e2e.words('sombrero').length > 0 && !window.__e2e.busy(), { message: 'chapter two' });
  await markLearning(page, ['abrigo', 'sombrero', 'puente', 'bronce']);
  // Back to the end of chapter one: the warm-up is offered under its last line.
  await page.evaluate(() => window.__e2e.root().querySelector('.hl-start-banner').click());
  await page.waitFor(() => window.__e2e.words('casa').length > 0 && !window.__e2e.busy(), { message: 'chapter one' });
  const offer = await page.waitFor(
    () => {
      const section = window.__e2e.root().querySelector('.hl-warmup');
      if (!section) return null;
      section.scrollIntoView({ block: 'center' });
      return section.textContent;
    },
    { timeout: 10_000, message: 'the warm-up offered at the chapter end' },
  );
  assert.match(offer, /^Next: El puenteAa\d+% Known[\s\S]*4 words to warm up/);
  await shot(page, 'phone-01-chapter-end-offer');

  await page.evaluate(() => window.__e2e.root().querySelector('.hl-warmup-go').click());
  await page.waitFor(() => document.querySelector('.practice-content:is([open], .practice-column) .practice-dots'), { message: 'the warm-up started' });
  let state = await cardState(page);
  assert.equal(state.dots.length, 4, `four dots: ${state.dots}`);
  await shot(page, 'phone-02-first-card');

  // Answer every card: the first one wrong once, the others right.
  let missed = null;
  const places = [];
  for (let i = 0; i < 12 && !state.end; i++) {
    const answer = missed === null;
    if (state.choices.length === 3) {
      const word = state.word;
      // Without the dictionary's meanings the choices are not known to the test: pick by the key.
      await page.key('1');
      await page.waitFor(() => document.querySelector('.practice-choice.right'), { message: 'the right meaning shown' });
      if (i === 0) await shot(page, 'phone-03-recognise-picked');
      // Motion round 6, study 2C: the definitions neither right nor picked step back; the right one and a wrong pick stay whole.
      const strengths = await page.evaluate(() => [...document.querySelectorAll('.practice-choice')].map((b) => ({ kept: b.matches('.right, .wrong'), opacity: Number(getComputedStyle(b).opacity) })));
      assert.ok(strengths.every((c) => (c.kept ? c.opacity === 1 : c.opacity < 1 && c.opacity >= 0.7)), `the others step back, readable: ${JSON.stringify(strengths)}`);
      places.push((await cardState(page)).buttons.at(-1));
      await page.key('Enter');
      if (missed === null) missed = word;
    } else {
      if (i === 0 || i === 1) await shot(page, `phone-03-card-${i}`);
      await page.clickButton('Show the', { within: '.practice', partial: true }).catch(() => page.key(' '));
      places.push((await cardState(page)).buttons.at(-1));
      await page.clickButton(answer ? 'Did not know' : 'Knew it', { within: '.practice', partial: true });
      if (missed === null) missed = state.word ?? 'first';
    }
    await page.waitFor(() => !document.querySelector('.practice-choice.right'), { message: 'the next card' });
    state = await cardState(page);
  }
  assert.ok(state.end, 'the session ended');
  assert.ok(places.every((p) => p.height >= 44), 'answer buttons are at least 44 px tall');
  assert.equal(new Set(places.map((p) => Math.round(p.bottom))).size, 1, `the answer buttons stay in one place: ${places.map((p) => p.bottom)}`);
  const end = await page.evaluate(() => document.querySelector('.practice-content').textContent);
  assert.match(end, /Ready for El puente/);
  assert.match(end, /El puente\d+%( → \d+%)?/);
  assert.match(end, /\d+% Known/);
  // Practise more on a row of its own over Start (Ane, 10 Dec); Start names no chapter, so it keeps to one line.
  const band = await page.evaluate(() => {
    const box = (s) => document.querySelector(s)?.getBoundingClientRect() ?? null;
    const start = box('.practice-end-actions .btn-primary');
    const more = box('.practice-end-actions .practice-more');
    return { start: start && { top: start.top, height: start.height, text: document.querySelector('.practice-end-actions .btn-primary').textContent }, more: more && { bottom: more.bottom } };
  });
  assert.ok(band.more && band.start && band.more.bottom <= band.start.top, `Practise more over Start: ${JSON.stringify(band)}`);
  assert.equal(band.start.text, 'Start the chapter');
  assert.ok(band.start.height <= 56, `Start on one line: ${band.start.height} px`);
  await shot(page, 'phone-04-end');
  await page.clickButton('Start the chapter', { within: '.practice' });
  await page.waitFor(() => !document.querySelector('.modal') && window.__e2e.words('sombrero').length > 0, { message: 'chapter two opened' });
}

export async function practiceFromTheMenu(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await markLearning(page, ['casa', 'hablaba', 'río']);
  await page.openPlace('Practice');
  await page.waitFor(() => document.querySelector('.practice-content:is([open], .practice-column) .practice-sources'), { message: 'the start screen' });
  const text = await page.evaluate(() => document.querySelector('.practice-sources').textContent);
  assert.match(text, DUE_OR_NEW);
  assert.doesNotMatch(await page.evaluate(() => document.querySelector('.practice-content').textContent), /\d[\d,]*\s*(words?\s*)?(ready|due|overdue)\b/);
  await shot(page, 'phone-05-start-from-menu');
  await chooseDueOrNew(page);
  await page.clickButton('Start with 3 words', { within: '.practice' });
  await page.waitFor(() => document.querySelector('.practice-dots'), { message: 'a session' });
  const box = await page.evaluate(() => {
    const r = document.querySelector('.practice-content').getBoundingClientRect();
    const head = document.querySelector('.running-head-title').getBoundingClientRect();
    return { width: r.width, top: r.top, bottom: r.bottom, below: head.bottom };
  });
  // A page in round E's frame: under the book's name, down to the screen's foot.
  assert.equal(box.width, 375, 'the page fills the width');
  assert.ok(box.top <= box.below + 1 && box.top >= 0 && box.bottom === 812, `the page reaches from the book's name to the foot (${JSON.stringify(box)})`);
}

export async function warmUpOnADesktop(ctx) {
  const page = await ctx.newPage({ width: 1280, height: 800 });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await markLearning(page, ['casa', 'hablaba', 'río']);
  await page.key('l');
  await page.waitFor(() => document.querySelector('.practice-content:is([open], .practice-column) .practice-sources'), { message: 'the start screen' });
  await shot(page, 'desktop-01-start');
  await chooseDueOrNew(page);
  await page.clickButton('Start with 3 words', { within: '.practice' });
  await page.waitFor(() => document.querySelector('.practice-dots'), { message: 'a session' });
  await shot(page, 'desktop-02-card');
  // The card's keys are listened for once it is in place: under load it can come a moment after the session's dots.
  await page.waitFor(() => document.querySelector('.practice-show:not(:disabled)'), { message: 'the card in place' });
  await page.settled({ atLeast: 100 });
  const first = (await cardState(page)).buttons.at(-1);
  await page.key(' ');
  await page.waitFor(() => document.querySelector('.practice-knew'), { message: 'the answer shown' });
  await page.key('2');
  await page.waitFor(() => document.querySelector('.practice-end-title') || document.querySelectorAll('.practice-dots .done').length === 1, { message: 'the next card' });
  const second = (await cardState(page)).buttons.at(-1);
  if (second) assert.equal(Math.round(second.bottom), Math.round(first.bottom), 'the buttons stay in place on a desktop');
  // No message line names the answer (Ane, 10 Dec): Previous, at the band's start, goes back to the card.
  await page.settled({ atLeast: 300 });
  assert.equal(await page.evaluate(() => document.querySelector('.message-line')), null, 'no message line after an answer');
  assert.equal(await page.evaluate(() => document.querySelector('#practice-column .practice-prev')?.disabled), false, 'Previous can go back');
  await shot(page, 'desktop-03-after-answer');
  // On a computer practice sits in the column beside the book, with no darkened dialog, and the Close beside its card closes it (practice-round.e2e.mjs).
  assert.ok(await page.evaluate(() => document.querySelector('#practice-column[open]') !== null && document.querySelector('dialog:modal') === null), 'practice in the column, no modal dialog');
  await page.clickButton('Close', { within: '.practice-round' });
  await page.waitFor(() => !document.querySelector('#practice-column'), { message: 'Close closed practice' });
}

/**
 * R22 (Ruth): a word's example on a card is never a page of the book's glossary saved as one sentence, and what
 * "Show the ..." shows comes into view under the sentence.
 */
export async function cardsLeaveOutAGlossaryPage(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await markLearning(page, ['casa', 'hablaba', 'río']);
  // A page of a glossary, kept as one sentence where each word was looked up before the fix.
  const glossary = Array.from({ length: 40 }, (_, i) => `palabra${String.fromCharCode(97 + (i % 26))}, word.`).join(' ');
  await page.evaluate((text) => {
    const at = Date.now() + 60_000;
    const words = Object.fromEntries(['casa', 'hablaba', 'río'].map((word) => [word, { sentence: `Glosario: ${word}, house. ${text}`, book: 'Libro', at }]));
    localStorage.setItem('hilight-encounters', JSON.stringify({ es: words }));
  }, glossary);
  await page.openPlace('Practice');
  await page.waitFor(() => document.querySelector('.practice-content:is([open], .practice-column) .practice-sources'), { message: 'the start screen' });
  await chooseDueOrNew(page);
  await page.clickButton('Start with 3 words', { within: '.practice' });
  await page.waitFor(() => document.querySelector('.practice-dots'), { message: 'a session' });
  let state = await cardState(page);
  for (let i = 0; i < 12 && !state.end; i++) {
    const sentence = await page.waitFor(() => document.querySelector('.practice-card .practice-sentence')?.textContent ?? null, { message: 'the card sentence' });
    assert.doesNotMatch(sentence, /Glosario|palabra/, `the card's sentence is a sentence of the story: ${sentence}`);
    assert.ok(sentence.length <= 202, `the card's sentence is of readable length (${sentence.length})`);
    if (state.choices.length === 3) {
      await page.key('1');
      await page.waitFor(() => document.querySelector('.practice-choice.right'), { message: 'the right meaning shown' });
      await page.key('Enter');
    } else {
      await page.clickButton('Show the', { within: '.practice', partial: true }).catch(() => page.key(' '));
      const inView = await page.waitFor(() => {
        const card = document.querySelector('.practice-card');
        const answer = card?.querySelector('.practice-answer');
        if (!card || !answer) return null;
        const c = card.getBoundingClientRect();
        const a = answer.getBoundingClientRect();
        return { inView: a.top < c.bottom && a.bottom > c.top };
      }, { message: 'the answer shown' });
      assert.ok(inView.inView, 'the answer is in view in the card');
      await page.clickButton('Knew it', { within: '.practice', partial: true });
    }
    await page.waitFor(() => !document.querySelector('.practice-choice.right'), { message: 'the next card' });
    state = await cardState(page);
  }
}

/** After a warm-up the end offers another round as well as the chapter (Ane, 10 Dec): Practise more goes back to the start screen. */
export async function practiseMoreAfterAWarmUp(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await page.evaluate(() => window.__e2e.root().querySelector('.hl-end-banner').click());
  await page.waitFor(() => window.__e2e.words('sombrero').length > 0 && !window.__e2e.busy(), { message: 'chapter two' });
  await markLearning(page, ['abrigo', 'sombrero', 'puente', 'bronce']);
  await page.evaluate(() => window.__e2e.root().querySelector('.hl-start-banner').click());
  await page.waitFor(() => window.__e2e.words('casa').length > 0 && !window.__e2e.busy(), { message: 'chapter one' });
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-warmup-go'), { timeout: 10_000, message: 'the warm-up offered' });
  await page.evaluate(() => window.__e2e.root().querySelector('.hl-warmup-go').click());
  await page.waitFor(() => document.querySelector('.practice-content:is([open], .practice-column) .practice-dots'), { message: 'the warm-up started' });
  for (let i = 0; i < 20; i++) {
    const kind = await page.waitFor(
      () => (document.querySelector('.practice-end') ? 'end' : document.querySelector('.practice-card .hl-placeholder') ? null : document.querySelector('.practice-choice') ? 'choice' : document.querySelector('.practice-show, .practice-knew') ? 'recall' : null),
      { timeout: 15_000, message: 'a card or the end' },
    );
    if (kind === 'end') break;
    if (kind === 'choice') {
      await page.key('1');
      await page.waitFor(() => document.querySelector('.practice-choice.right, .practice-choice.wrong'), { message: 'the pick shown' });
      await page.key('Enter');
    } else {
      await page.key(' ');
      await page.waitFor(() => document.querySelector('.practice-knew'), { message: 'the answer shown' });
      await page.key('2');
    }
    await page.settled({ atLeast: 150 });
  }
  await page.waitFor(() => document.querySelector('.practice-end-title'), { message: 'the end' });
  await page.clickButton('Practise more', { within: '.practice' });
  await page.waitFor(() => document.querySelector('.practice-content .practice-make'), { message: 'the start screen, for another round' });
}

/** A key of a French (AZERTY) keyboard: the key marked 1 gives "&" without Shift, the one marked 2 gives "é". */
async function azertyKey(page, digit) {
  const key = { 1: '&', 2: 'é' }[digit];
  const common = { key, code: `Digit${digit}`, windowsVirtualKeyCode: 48 + digit, nativeVirtualKeyCode: 48 + digit };
  await page.session.send('Input.dispatchKeyEvent', { type: 'keyDown', ...common, text: key, unmodifiedText: key });
  await page.session.send('Input.dispatchKeyEvent', { type: 'keyUp', ...common });
}

/**
 * On a French keyboard the digit keys give "&", "é" and so on without Shift: Practice's 1 and 2 count by the key's
 * place, as the level keys do. They did nothing there (red team, 21 Dec 2026).
 */
export async function laptopPracticeKeysWorkOnAFrenchKeyboard(ctx) {
  const page = await ctx.newPage({ width: 1280, height: 800 });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await markLearning(page, ['casa', 'hablaba']);
  await page.key('l');
  await page.waitFor(() => document.querySelector('.practice-content:is([open], .practice-column) .practice-sources'), { message: 'the start screen' });
  await chooseDueOrNew(page);
  await page.clickButton('Start with 2 words', { within: '.practice' });
  await page.waitFor(() => document.querySelector('.practice-show:not(:disabled)'), { message: 'the card in place' });
  await page.settled({ atLeast: 100 });
  await azertyKey(page, 1);
  await page.waitFor(() => document.querySelector('.practice-knew'), { timeout: 3000, message: 'the key marked 1 showed the answer' });
  // The answer's keys are listened for once the shown card is drawn, as after any key (page.key).
  await page.settled({ atLeast: 100 });
  await azertyKey(page, 2);
  await page.waitFor(() => document.querySelectorAll('.practice-dots .done').length === 1 || document.querySelector('.practice-end-title'), {
    timeout: 3000,
    message: 'the key marked 2 answered Knew it',
  });
  // D answers Knew it, as → does (Ane, 27 Dec).
  await page.waitFor(() => document.querySelector('.practice-show:not(:disabled)'), { message: 'the second card in place' });
  await page.settled({ atLeast: 100 });
  await azertyKey(page, 1);
  await page.waitFor(() => document.querySelector('.practice-knew'), { message: 'the second answer shown' });
  await page.settled({ atLeast: 100 });
  await page.key('d');
  await page.waitFor(() => document.querySelector('.practice-end-title'), { timeout: 3000, message: 'D answered Knew it' });
}
