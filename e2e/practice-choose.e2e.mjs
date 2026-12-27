/**
 * The Choose step (stories CH1 to CH6, F1, F3) with the real Spanish form tables: three Learning verbs saved from
 * the book, hablar set at Choose and the others not due, so the session is one Choose card for "hablaba". The card
 * offers the reader's own verbs in the same form (vivía, miraba); a wrong pick is struck through and the right word
 * drops into the sentence with the tick; on a laptop the book beside Practice shows as plain paper until a word is picked.
 *
 * E2E_SHOTS=<dir> also writes screenshots of each screen there, for the side-by-side audit with the mockups;
 * E2E_THEME=sepia|dark takes them in that colour scheme.
 */
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { openSettingsAt } from './lib/settings.mjs';
import { chooseDueOrNew } from './lib/practice-start.mjs';

export const knownDefects = {};

const shotsDir = process.env.E2E_SHOTS ?? null;
const shot = (page, name) => (shotsDir ? page.screenshot(join(shotsDir, `${process.env.E2E_THEME ? `${process.env.E2E_THEME}-` : ''}${name}.png`)) : Promise.resolve());

const DAY = 24 * 60 * 60 * 1000;

/** Open the Spanish book, save hablaba, vivía and miraba as Learning, and set hablar at Choose (the others not due). */
async function oneChooseCard(page, ctx) {
  await page.goto(ctx.appUrl);
  if (process.env.E2E_THEME) {
    await page.evaluate((theme) => localStorage.setItem('hilight-theme', theme), process.env.E2E_THEME);
    await page.reload();
  }
  await page.openBook(ctx.books.spanish);
  for (const word of ['hablaba', 'vivía', 'miraba']) {
    // The first word's card has a line on its form, which comes with the form table; the others have no definition here.
    await page.markWord(word, 'Learning', { shows: word === 'hablaba' ? 'used to do' : null });
    await page.waitFor((w) => window.__e2e.levelsOf(w)[0] === '1', { message: `"${word}" set to Learning` }, word);
  }
  await page.evaluate((day) => {
    // Choose is stored under code 3 (src/practice/steps.ts, storedStep).
    const later = { box: 3, due: Date.now() + 10 * day, step: 0, level: 1 };
    return window.__e2e.givePractice({ es: { hablar: { box: 1, due: 0, step: 3, level: 1 }, vivir: later, mirar: later } });
  }, DAY);
  await page.openPlace('Practice');
  await page.waitFor(() => document.querySelector('.practice-content:is([open], .practice-column) .practice-sources'), { message: 'the start screen' });
  await chooseDueOrNew(page);
  await page.clickButton('Start with 1 word', { within: '.practice' });
  return page.waitFor(() => {
    const buttons = [...document.querySelectorAll('.practice-choice')];
    return buttons.length === 3 ? buttons.map((b) => b.querySelector('.practice-choice-text').textContent) : null;
  }, { timeout: 15_000, message: 'a Choose card with three words' });
}

const sentence = (page) => page.evaluate(() => document.querySelector('.practice-sentence')?.textContent ?? null);

export async function chooseOnAPhone(ctx) {
  const page = await ctx.newPage({ formTables: 'real' });
  const options = await oneChooseCard(page, ctx);
  assert.deepEqual([...options].sort(), ['hablaba', 'miraba', 'vivía'], `the reader's own verbs in the same form: ${options}`);
  assert.equal(await page.evaluate(() => document.querySelector('.practice-step').textContent), 'Choose');
  // A Choose card looks like one (R21 C): the sentence with its gap leads, the meaning small under it, the three words
  // stacked, one full-width row each, so a long word never breaks in the middle (Ane, 10 Dec).
  // The start only: the list of everyday definitions is still being improved ("to speak, to talk" since 26 Dec 2026).
  assert.match(await page.evaluate(() => document.querySelector('.practice-choose-meaning').textContent), /^to speak\b/);
  assert.match(await sentence(page), /^Su hermano Tomás ___ poco\.$/);
  const layout = await page.evaluate(() => ({
    meaningUnder: document.querySelector('.practice-choose-meaning').getBoundingClientRect().top >= document.querySelector('.practice-sentence').getBoundingClientRect().bottom - 1,
    tops: [...document.querySelectorAll('.practice-choice')].map((b) => Math.round(b.getBoundingClientRect().top)),
    oneLine: [...document.querySelectorAll('.practice-choice-text')].every((t) => t.getClientRects().length === 1),
  }));
  assert.ok(layout.oneLine, 'each word on one line');
  assert.ok(layout.meaningUnder, 'the meaning under the sentence');
  assert.equal(new Set(layout.tops).size, 3, `the three words stacked, one row each: ${layout.tops}`);
  assert.equal(await page.evaluate(() => document.querySelector('.reason-line')?.textContent), 'Choose a word first');
  await shot(page, 'phone-1a-front');

  // A wrong pick (Ane, 10 Dec): an outline shows what the reader picked, a solid fill shows the right answer. The
  // picked word is outlined in the Learning yellow at full strength; the right word is filled green and drops into the
  // sentence. The fill is not the Next button's.
  const wrong = options.find((o) => o !== 'hablaba');
  await page.clickButton(wrong, { within: '.practice-choices', partial: true });
  await page.waitFor(() => document.querySelector('.practice-choice.right'), { message: 'the pick shown' });
  const looks = await page.evaluate(() => {
    const wrongButton = document.querySelector('.practice-choice.wrong');
    const rightButton = document.querySelector('.practice-choice.right');
    const style = getComputedStyle(wrongButton);
    const colour = (name) => { const probe = document.createElement('i'); probe.style.color = `var(${name})`; document.body.append(probe); const c = getComputedStyle(probe).color; probe.remove(); return c; };
    return {
      outline: style.borderTopColor, missed: colour('--missed'), line: getComputedStyle(wrongButton.querySelector('.practice-choice-text')).textDecorationLine,
      fill: getComputedStyle(rightButton).backgroundColor, known: colour('--known'), next: getComputedStyle(document.querySelector('.practice-next')).backgroundColor,
      opacity: style.opacity, right: rightButton.textContent,
    };
  });
  assert.equal(looks.outline, looks.missed, 'the wrong pick is outlined in the Learning yellow');
  assert.equal(looks.line, 'none', 'no line through the wrong pick');
  assert.equal(looks.fill, looks.known, 'the right answer is filled green');
  assert.notEqual(looks.fill, looks.next, 'the right answer does not look like Next');
  assert.equal(looks.opacity, '1', 'a wrong pick is not greyed out');
  // The fill shows the right word, with no tick beside it (Ane, 10 Dec).
  assert.match(looks.right, /hablaba/);
  assert.doesNotMatch(looks.right, /✓/);
  assert.equal(await sentence(page), 'Su hermano Tomás hablaba poco.');
  await shot(page, 'phone-3b-wrong');

  // A miss moves the word one step down, to Remember (stored code 1), and the word comes back later in the session.
  await page.key('Enter');
  await page.waitFor(async () => (await window.__e2e.practiceRecords()).es.hablar.step === 1, { message: 'hablar back at Remember' });
}

export async function chooseOnALaptop(ctx) {
  const page = await ctx.newPage({ width: 1280, height: 800, formTables: 'real' });
  await oneChooseCard(page, ctx);
  const bookShows = () => page.evaluate(() => getComputedStyle(document.querySelector('.epub-scroller')).visibility);
  // F1: the book beside Practice doesn't show the answer while the card asks for it: plain paper, never a blur.
  await page.waitFor(() => getComputedStyle(document.querySelector('.epub-scroller')).visibility === 'hidden', { message: 'the book hidden' });
  assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('.epub-scroller')).filter), 'none', 'no blur');
  await shot(page, 'laptop-1a-front');
  // The buttons' hit areas went 3 px below the panel, so a scrollbar was shown beside a card that fits (27 Dec 2026).
  assert.equal(await page.evaluate(() => { const body = document.querySelector('.practice-content .frame-body'); return body.scrollHeight - body.clientHeight; }), 0, 'nothing to scroll beside a card that fits');
  // The card's keys are listened for once it is in place: under load it can come a moment after its words.
  await page.waitFor(() => document.querySelector('.practice-choice:not(:disabled)'), { message: 'the card in place' });
  await page.settled({ atLeast: 100 });
  const right = await page.evaluate(() => [...document.querySelectorAll('.practice-choice')].findIndex((b) => b.textContent.includes('hablaba')) + 1);
  await page.key(String(right));
  await page.waitFor(() => document.querySelector('.practice-choice.right'), { message: 'the pick shown' });
  // The book stays hidden for the whole session, rather than showing and hiding again between cards (Ane, 18 Dec).
  assert.equal(await bookShows(), 'hidden', 'the book stays hidden once the word is picked');
  await shot(page, 'laptop-1a-picked');
  await page.key('Enter');
  await page.waitFor(() => document.querySelector('.practice-end-title'), { message: 'the end screen' });
  const ladder = await page.evaluate(() =>
    [...document.querySelectorAll('.step-ladder-steps > li')].map((li) => ({ name: li.querySelector('.step-ladder-name').textContent, chips: li.querySelector('.step-ladder-chip')?.textContent ?? '' })),
  );
  assert.deepEqual(ladder.map((column) => column.name), ['Recognise', 'Remember', 'Choose', 'Produce']);
  assert.match(ladder[3].chips, /^hablar ↑/, `hablar moved up into Produce: ${JSON.stringify(ladder)}`);
  assert.equal(await bookShows(), 'hidden', 'the book stays hidden to the end of the session');
  await shot(page, 'laptop-end-row');
  // Out of the session, the book shows again.
  await page.key('Escape');
  await page.waitFor(() => getComputedStyle(document.querySelector('.epub-scroller')).visibility === 'visible', { message: 'the book back once the session is left' });
}

export async function theEndRowFitsAPhone(ctx) {
  const page = await ctx.newPage({ formTables: 'real' });
  await oneChooseCard(page, ctx);
  const right = await page.evaluate(() => [...document.querySelectorAll('.practice-choice')].findIndex((b) => b.textContent.includes('hablaba')) + 1);
  await page.key(String(right));
  await page.waitFor(() => document.querySelector('.practice-choice.right'), { message: 'the pick shown' });
  await shot(page, 'phone-1a-picked');
  await page.clickButton('Next', { within: '.practice', partial: true });
  await page.waitFor(() => document.querySelector('.step-ladder'), { message: 'the ladder' });
  // CH6: four tiles in one row; no step name touches its tile's edges on a 375 px phone.
  const tiles = await page.evaluate(() =>
    [...document.querySelectorAll('.step-ladder-steps > li')].map((li) => {
      const tile = li.getBoundingClientRect();
      const name = li.querySelector('.step-ladder-name').getBoundingClientRect();
      return { top: Math.round(tile.top), room: Math.min(name.left - tile.left, tile.right - name.right) };
    }),
  );
  assert.equal(tiles.length, 4);
  assert.equal(new Set(tiles.map((t) => t.top)).size, 1, 'one row');
  assert.ok(tiles.every((t) => t.room >= 2), `room inside each tile: ${JSON.stringify(tiles)}`);
  await shot(page, 'phone-end-row');
}

export async function chooseIsAStartingStepInSettings(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await openSettingsAt(page, 'practice');
  // CH7, R21 C: the five choices are circles in one joined row, each named for a screen reader, none cut off on a
  // 375 px phone; the sentence above ends with the chosen step's name.
  const rows = await page.waitFor(() => {
    const groups = [...document.querySelectorAll('.level-practice > .joined-row')];
    if (groups.length === 0) return null;
    groups[0].scrollIntoView({ block: 'center' });
    return groups.map((group) => ({
      labels: [...group.querySelectorAll('button')].map((b) => b.textContent),
      circles: group.querySelectorAll('button svg').length,
      tops: new Set([...group.querySelectorAll('button')].map((b) => Math.round(b.getBoundingClientRect().top))).size,
      right: Math.round(group.getBoundingClientRect().right),
      sentence: group.parentElement.querySelector('.book-switch-label').textContent,
      chosen: group.querySelector('[aria-pressed="true"]').textContent,
    }));
  }, { message: 'the starting steps' });
  for (const row of rows) {
    assert.deepEqual(row.labels, ['Recognise', 'Remember', 'Choose', 'Produce', 'Left out']);
    assert.equal(row.circles, 5, 'a circle in each cell');
    assert.equal(row.tops, 1, 'the five in one row');
    assert.ok(row.right <= 375, `inside the screen: ${row.right}`);
    if (row.chosen === 'Left out') assert.match(row.sentence, /words are left out$/);
    else assert.ok(row.sentence.endsWith(`start at ${row.chosen}`), `the sentence ends with the chosen step: ${row.sentence}`);
  }
  await shot(page, 'phone-settings-starting-steps');
}
