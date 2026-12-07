/**
 * Quick tap-to-mark (stories QM1 to QM7, studies 1A, 2B and 3A).
 *
 * - QM1: in the reader's first book ever, the box above the first page also asks "A tap on a word": Shows its
 *   definition | Marks it. Picking changes the setting at once, in the box, and nothing moves under the finger.
 * - QM3: when a tap marks, an unmarked word goes to the first level, any level between to Known, and a tap on a Known
 *   word opens its definition. No tap sends a word back to Unknown. A definition open closes when another word is marked.
 * - QM4 to QM6: with more than three levels the words a tap marked wait for their own level: a card at the chapter's
 *   end gives them levels one word at a time, and Sort lists them as "Marked while reading".
 * - QM7: a mouse click keeps its own rule.
 */
import assert from 'node:assert/strict';
import { openSettingsAt } from './lib/settings.mjs';

/** These tests were written for the settings that tests started with before 7 Dec 2026 (a tap changes the level; move-on and the bottom toolbar off), not a new reader's: see newPage in run.mjs. */
export const startsWithOldSettings = true;

export const knownDefects = {};

const PHONE = {};
const DESKTOP = { width: 1280, height: 800, mobile: false };
/** A screenshot for the mockup check, when E2E_SHOTS names a folder. */
const shot = (page, name) => (process.env.E2E_SHOTS ? page.screenshot(`${process.env.E2E_SHOTS}/${name}.png`) : null);

/** Unknown, New, Seen, Almost, Known (the studies' five levels). */
const FIVE = [
  { id: 0, name: 'Unknown', color: 'violet', style: 'underline' },
  { id: 1, name: 'New', color: 'amber', style: 'highlight' },
  { id: 3, name: 'Seen', color: 'teal', style: 'highlight' },
  { id: 4, name: 'Almost', color: 'blue', style: 'highlight' },
  { id: 2, name: 'Known', color: 'green', style: 'none' },
];

async function openSpanish(ctx, { size = PHONE, theme = process.env.E2E_THEME ?? null, levels = null, ...options } = {}) {
  const page = await ctx.newPage({ ...size, ...options });
  const before = [];
  if (theme) before.push(`localStorage.setItem('hilight-theme', ${JSON.stringify(theme)});`);
  if (levels) before.push(`if (localStorage.getItem('hilight-levels') === null) localStorage.setItem('hilight-levels', ${JSON.stringify(JSON.stringify(levels))});`);
  if (before.length > 0) await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: `try { ${before.join(' ')} } catch {}` });
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  await page.waitFor(() => !window.__e2e.busy() && window.__e2e.words().length > 0, { message: 'the book' });
  return page;
}

/** The box above the first page, in its own shadow root inside the book's. */
const LEAD = () => window.__e2e.root().querySelector('.hl-lead-row')?.shadowRoot ?? null;
const leadButton = (page, name) =>
  page.evaluate(`(() => {
    const button = [...((${LEAD})()?.querySelectorAll('button') ?? [])].find((b) => b.textContent.trim().startsWith(${JSON.stringify(name)}));
    if (!button) return null;
    const r = button.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, top: r.top, left: r.left, pressed: button.getAttribute('aria-pressed') };
  })()`);
const leadText = (page) => page.evaluate(`(${LEAD})()?.querySelector('section')?.textContent ?? ''`);
const scheme = (page) => page.evaluate(() => localStorage.getItem('hilight-touch-gestures'));
const levelOf = (page, word) => page.evaluate((w) => window.__e2e.levelsOf(w)[0], word);

/** Tap a word with a finger and wait until its level is `level`. */
async function tapTo(page, word, level) {
  const at = await page.wordRect(word, 0, { scroll: true });
  await page.click(at.x, at.y);
  await page.waitFor((w, l) => window.__e2e.levelsOf(w)[0] === l, { message: `${word} at level ${level}` }, word, level);
}

export async function phoneFirstBookAsksWhatATapDoes(ctx) {
  const page = await openSpanish(ctx, { sortFirst: true, gestures: null });
  await page.waitFor(`(${LEAD})()?.textContent.includes('A tap on a word')`, { message: 'the question in the box' });
  const text = await leadText(page);
  assert.match(text, /Every word is underlined until you tell HiLight you know it\./);
  assert.ok(!/\bline/.test(text.replace(/underlined/g, '')), `no "line" for a mark in the box: ${text}`);
  assert.match(text, /Tap a word for its definition, then pick a level under it\. Try it on the text below\./);
  const definition = await leadButton(page, 'Shows its definition');
  assert.equal(definition.pressed, 'true', 'Shows its definition is picked at the start');
  await shot(page, 'qm1-box-definition');

  // Marks it: the setting changes at once, the box stays, nothing moves under the finger.
  const marks = await leadButton(page, 'Marks it');
  const boxHeight = await page.evaluate(() => window.__e2e.root().querySelector('.hl-lead-row').getBoundingClientRect().height);
  await page.click(marks.x, marks.y);
  await page.waitFor(`(${LEAD})()?.textContent.includes('Tap it again: Known')`, { message: 'the Marks it hint' });
  const after = await leadButton(page, 'Marks it');
  assert.equal(after.pressed, 'true');
  assert.ok(Math.abs(after.top - marks.top) <= 1 && Math.abs(after.left - marks.left) <= 1, 'Marks it stays under the finger');
  const heightAfter = await page.evaluate(() => window.__e2e.root().querySelector('.hl-lead-row').getBoundingClientRect().height);
  assert.ok(Math.abs(heightAfter - boxHeight) <= 1, `the box keeps its height (${boxHeight}, ${heightAfter})`);
  assert.match(await leadText(page), /Tap a word you don't know: Learning\. Tap it again: Known\. Long-press a word for its definition\./);
  assert.equal(await scheme(page), 'ring');
  await shot(page, 'qm1-box-marks');

  // The text under the box works the picked way at once.
  await tapTo(page, 'casa', '1');
  assert.equal(await page.evaluate(() => window.__e2e.popup()), null, 'a tap that marks opens nothing');

  // Back to Shows its definition: a tap opens the definition.
  const back = await leadButton(page, 'Shows its definition');
  await page.click(back.x, back.y);
  assert.equal(await scheme(page), 'hold-menu');
  const rio = await page.wordRect('río', 0, { scroll: true });
  await page.click(rio.x, rio.y);
  await page.waitFor(() => window.__e2e.popup() !== null, { message: 'the definition' });
  await page.close();
}

export async function phoneIKnowSomeLeavesWhatATapDoes(ctx) {
  // The tap setting stays as the row shows it: I know some no longer switches it to Marks it (R18, Q1).
  const page = await openSpanish(ctx, { sortFirst: true, gestures: null });
  await page.waitFor(`(${LEAD})()?.textContent.includes('A tap on a word')`, { message: 'the question in the box' });
  const some = await leadButton(page, 'I know some');
  await page.click(some.x, some.y);
  await page.waitFor(() => document.querySelector('.sort') !== null, { message: 'Sort' });
  assert.equal(await scheme(page), 'hold-menu', 'still Shows its definition');
  await page.close();
}

export async function desktopWithNoTouchIsNotAskedWhatATapDoes(ctx) {
  // A laptop with only a mouse: a tap means nothing there, so the box says what a click does instead (R18).
  const page = await openSpanish(ctx, { size: DESKTOP, sortFirst: true, gestures: null });
  await page.waitFor(`(${LEAD})()?.textContent.includes('How much Spanish')`, { message: 'the box' });
  const text = await leadText(page);
  assert.ok(!text.includes('A tap on a word'), 'no tap question');
  assert.ok(text.includes('Click a word'), 'says what a click does');
  await page.close();
}

export async function phoneAReaderWhoChoseIsNotAsked(ctx) {
  // A stored choice (a reader from before, or a later book): the box has no question.
  const page = await openSpanish(ctx, { sortFirst: true, gestures: 'hold-menu' });
  await page.waitFor(`(${LEAD})()?.textContent.includes('How much Spanish')`, { message: 'the box' });
  assert.ok(!(await leadText(page)).includes('A tap on a word'));
  await page.close();
}

export async function phoneATapMarksThenKnownThenOpensTheDefinition(ctx) {
  const page = await openSpanish(ctx, { gestures: 'ring' });
  await tapTo(page, 'casa', '1');
  await tapTo(page, 'casa', '2');
  const casa = await page.wordRect('casa', 0, { scroll: true });
  await page.click(casa.x, casa.y);
  await page.waitFor(() => window.__e2e.popup() !== null, { message: 'a tap on a Known word opens its definition' });
  await page.settled({ atLeast: 200 });
  assert.equal(await levelOf(page, 'casa'), '2', 'Known stays Known');

  // With the definition open, a tap on another word marks it and closes the panel.
  await tapTo(page, 'río', '1');
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'the panel closes' });
  await page.close();
}

export async function phoneWithFiveLevelsTheTapMarksWaitForTheirLevels(ctx) {
  const page = await openSpanish(ctx, { gestures: 'ring', levels: FIVE });
  for (const word of ['casa', 'río', 'ventana']) await tapTo(page, word, '1');
  // A second tap makes a word Known: it no longer waits.
  await tapTo(page, 'ventana', '2');
  const waiting = await page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('hilight-quick-marks')))[0].map((m) => [m.word, m.section, m.sentence.length > 10]));
  assert.deepEqual(waiting, [
    ['casa', 0, true],
    ['río', 0, true],
  ]);
  // "casa" was tapped in the chapter's title: the note keeps a sentence of the text instead, never the heading.
  const casaSentence = await page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('hilight-quick-marks')))[0][0].sentence);
  assert.ok(!casaSentence.startsWith('Capítulo') && casaSentence.includes('casa'), `a sentence of the text: ${casaSentence}`);

  // The chapter end: Mark the rest, then the card, then the warm-up.
  await page.evaluate(() => {
    const s = window.__e2e.scroller();
    s.scrollTop = s.scrollHeight;
  });
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-give-levels') !== null, { message: 'the card' });
  const card = await page.evaluate(() => {
    const end = window.__e2e.root().querySelector('.hl-chapter-end');
    return { text: end.querySelector('.hl-give-levels').innerText, order: [...end.querySelectorAll('.hl-end-card')].map((c) => c.className) };
  });
  assert.match(card.text, /You marked 2 words New in this chapter\./);
  assert.match(card.text, /Give them levels/);
  assert.match(card.text, /Or later, from Sort\./);
  const at = card.order.findIndex((c) => c.includes('hl-give-levels'));
  assert.ok(card.order[at - 1]?.includes('hl-mark-rest'), `after Mark the rest: ${card.order}`);
  await shot(page, 'qm5-chapter-end');

  // Give them levels: one word at a time, its sentence, the levels and Not now, Close.
  const give = await page.evaluate(() => window.__e2e.rect([...window.__e2e.root().querySelectorAll('.hl-give-levels button')][0]));
  await page.click(give.x, give.y);
  await page.waitFor(() => document.querySelector('.give-levels') !== null, { message: 'the first word' });
  const first = await page.evaluate(() => ({
    title: document.querySelector('.modal-header h2, .practice-column-header h2')?.textContent,
    count: document.querySelector('.give-count')?.textContent,
    word: document.querySelector('.give-word b')?.textContent,
    sentence: document.querySelector('.give-card .sort-sentence')?.textContent ?? '',
    cells: [...document.querySelectorAll('.give-levels .level-band-row button')].map((b) => b.getAttribute('aria-label')),
    notNow: document.querySelector('.give-not-now')?.textContent.replace(/N$/, '').trim(),
    closes: [...document.querySelectorAll('.sort button')].filter((b) => /^Close/.test(b.textContent.trim())).length,
  }));
  assert.equal(first.title, 'Give levels');
  assert.equal(first.count, '1 of 2');
  assert.equal(first.word, 'casa');
  assert.match(first.sentence, /casa/);
  // The word panel's level row, then Not now; the frame's one Close (Ane, 6 Dec: this screen had a grid and two).
  assert.deepEqual(first.cells, ['Unknown', 'New', 'Seen', 'Almost', 'Known']);
  assert.equal(first.notNow, 'Not now');
  assert.ok(first.closes <= 1, `one Close at most in the screen (${first.closes})`);
  await shot(page, 'qm5-give-levels');

  // Seen: saved, the next word at once, the cells where they were.
  const seen = await page.evaluate(() => window.__e2e.rect([...document.querySelectorAll('.give-levels .level-band-row button')][2]));
  await page.click(seen.x, seen.y);
  await page.waitFor(() => document.querySelector('.give-count')?.textContent === '2 of 2', { message: 'the second word' });
  const seenAgain = await page.evaluate(() => window.__e2e.rect([...document.querySelectorAll('.give-levels .level-band-row button')][2]));
  assert.ok(Math.abs(seenAgain.y - seen.y) <= 1 && Math.abs(seenAgain.x - seen.x) <= 1, 'the levels stay under the finger');
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('hilight-quick-marks')).es?.length ?? 0), 1, 'casa no longer waits');

  // Not now: río stays New and still waits.
  const notNow = await page.evaluate(() => window.__e2e.rect(document.querySelector('.give-not-now')));
  await page.click(notNow.x, notNow.y);
  await page.waitFor(() => document.querySelector('.give-done-line') !== null, { message: 'the end' });
  assert.equal(await page.evaluate(() => document.querySelector('.give-done-line').textContent), '1 of 2 have a level.');
  const back = await page.evaluate(() => window.__e2e.rect([...document.querySelectorAll('.give-done button')][0]));
  assert.ok(back.top <= notNow.y && back.bottom >= notNow.y - 30, `Back to the chapter end where the last pressed button was (${back.top}-${back.bottom}, ${notNow.y})`);
  await shot(page, 'qm5-done');
  await page.click(back.x, back.y);
  await page.waitFor(() => document.querySelector('.sort') === null, { message: 'back to the chapter end' });
  assert.equal(await levelOf(page, 'río'), '1');
  await page.waitFor(() => /You marked 1 word New/.test(window.__e2e.root().querySelector('.hl-give-levels')?.innerText ?? ''), { message: 'the card counts what is left' });
  await page.close();
}

export async function phoneSortListsMarkedWhileReadingFirst(ctx) {
  const page = await openSpanish(ctx, { gestures: 'ring', levels: FIVE });
  for (const word of ['casa', 'río']) await tapTo(page, word, '1');
  await page.openPlace('Sort');
  await page.waitFor(() => document.querySelector('.sort-sources') !== null, { message: 'the start screen' });
  const first = await page.evaluate(() => {
    const b = document.querySelector('.sort-sources button');
    return { text: b.innerText, pressed: b.getAttribute('aria-pressed') };
  });
  assert.match(first.text, /Marked while reading\s+Words you tapped New, still to get a level/);
  assert.equal(first.pressed, 'true');
  await shot(page, 'qm6-sort');
  await page.clickButton('Sort 2 words', { partial: true });
  await page.waitFor(() => document.querySelector('.give-levels') !== null, { message: 'straight to the cards' });
  for (let i = 0; i < 2; i++) {
    const known = await page.evaluate(() => window.__e2e.rect([...document.querySelectorAll('.give-levels button')][4]));
    await page.click(known.x, known.y);
    await page.settled({ atLeast: 100 });
  }
  await page.waitFor(() => document.querySelector('.sort-end-rows') !== null, { message: "Sort's usual end" });
  assert.equal(await levelOf(page, 'casa'), '2');
  await page.close();
}

export async function phoneThreeLevelsShowNothingToGive(ctx) {
  const page = await openSpanish(ctx, { gestures: 'ring' });
  await tapTo(page, 'casa', '1');
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('hilight-quick-marks')).es.length), 1, 'noted with three levels too');
  await page.evaluate(() => {
    const s = window.__e2e.scroller();
    s.scrollTop = s.scrollHeight;
  });
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-chapter-end .hl-mark-rest') !== null, { message: 'the chapter end' });
  assert.equal(await page.evaluate(() => window.__e2e.root().querySelector('.hl-give-levels')), null);
  await page.close();
}

export async function desktopAClickKeepsItsRule(ctx) {
  const page = await openSpanish(ctx, { size: DESKTOP, gestures: 'ring', levels: FIVE });
  // A click: one level along, and from Known back to Unknown, as before (QM7); nothing is noted.
  const casa = await page.wordRect('casa', 0, { scroll: true });
  for (const level of ['1', '3', '4', '2', '0']) {
    await page.click(casa.x, casa.y);
    await page.waitFor((l) => window.__e2e.levelsOf('casa')[0] === l, { message: `casa at ${level}` }, level);
  }
  assert.equal(await page.evaluate(() => localStorage.getItem('hilight-quick-marks')), null);
  await page.close();
}

export async function keysGiveLevelsInSort(ctx) {
  // The cards take the number keys and N (a keyboard on a tablet, or a computer).
  const page = await openSpanish(ctx, { gestures: 'ring', levels: FIVE });
  for (const word of ['casa', 'río']) await tapTo(page, word, '1');
  await page.openPlace('Sort');
  await page.waitFor(() => /Marked while reading/.test(document.querySelector('.sort-sources')?.innerText ?? ''), { message: 'the start screen' });
  await page.key('Enter');
  await page.waitFor(() => document.querySelector('.give-count')?.textContent === '1 of 2', { message: 'the first card' });
  await page.key('3');
  await page.waitFor(() => document.querySelector('.give-count')?.textContent === '2 of 2', { message: 'the second card' });
  await page.key('n');
  await page.waitFor(() => document.querySelector('.sort-end-rows') !== null, { message: "Sort's end" });
  assert.equal(await levelOf(page, 'casa'), '3');
  assert.equal(await levelOf(page, 'río'), '1');
  await page.close();
}

/**
 * Only with E2E_SHOTS: the screens of the mockup check (QM8) at phone and desktop size, in the theme E2E_THEME names:
 * the box with its question, Settings → Taps, the chapter end's card, a card of Give levels and its end, Sort's list.
 */
export async function screensForTheMockupCheck(ctx) {
  if (!process.env.E2E_SHOTS) return;
  for (const [name, size] of [['phone', PHONE], ['desktop', DESKTOP]]) {
    // A device with no touch screen is not asked what a tap does (R18).
    if (name === 'phone') {
      const first = await openSpanish(ctx, { size, sortFirst: true, gestures: null, levels: FIVE });
      await first.waitFor(`(${LEAD})()?.textContent.includes('A tap on a word')`, { message: 'the question in the box' });
      await page.settled({ atLeast: 300 });
      await shot(first, `${name}-1-box`);
      await first.evaluate(`(${LEAD})().querySelectorAll('.tap-question button')[1].click()`);
      await page.settled({ atLeast: 200 });
      await shot(first, `${name}-2-box-marks`);
      await first.close();
    }

    const page = await openSpanish(ctx, { size, gestures: 'ring', levels: FIVE });
    for (const word of ['casa', 'río', 'ventana', 'agua']) {
      const at = await page.wordRect(word, 0, { scroll: true });
      await page.click(at.x, at.y, { pointer: 'touch' });
      await page.waitFor((w) => window.__e2e.levelsOf(w)[0] === '1', { message: word }, word);
    }
    await page.evaluate(() => {
      const s = window.__e2e.scroller();
      s.scrollTop = s.scrollHeight;
    });
    await page.waitFor(() => window.__e2e.root().querySelector('.hl-give-levels') !== null, { message: 'the card' });
    await page.evaluate(() => window.__e2e.root().querySelector('.hl-give-levels').scrollIntoView({ block: 'center' }));
    await page.settled({ atLeast: 300 });
    await shot(page, `${name}-3-chapter-end`);
    await page.evaluate(() => window.__e2e.root().querySelector('.hl-give-levels button').click());
    await page.waitFor(() => document.querySelector('.give-levels') !== null, { message: 'the first word' });
    await page.settled({ atLeast: 600 });
    await shot(page, `${name}-4-give-levels`);
    for (let i = 0; i < 4; i++) {
      await page.evaluate(() => document.querySelectorAll('.give-levels button')[2].click());
      await page.settled({ atLeast: 150 });
    }
    await page.waitFor(() => document.querySelector('.give-done-line') !== null, { message: 'the end' });
    await shot(page, `${name}-5-give-done`);
    await page.evaluate(() => document.querySelector('.give-done button').click());
    await page.close();

    const sortPage = await openSpanish(ctx, { size, gestures: 'ring', levels: FIVE });
    for (const word of ['casa', 'río']) {
      const at = await sortPage.wordRect(word, 0, { scroll: true });
      await sortPage.click(at.x, at.y, { pointer: 'touch' });
      await sortPage.waitFor((w) => window.__e2e.levelsOf(w)[0] === '1', { message: word }, word);
    }
    await sortPage.openPlace('Sort');
    await sortPage.waitFor(() => document.querySelector('.sort-sources') !== null, { message: 'the start screen' });
    await page.settled({ atLeast: 300 });
    await shot(sortPage, `${name}-6-sort`);
    await sortPage.close();

    const settings = await openSpanish(ctx, { size, gestures: 'ring' });
    await openSettingsAt(settings, 'try', 'taps');
    await page.settled({ atLeast: 300 });
    await shot(settings, `${name}-7-settings-taps`);
    await settings.close();
  }
}
