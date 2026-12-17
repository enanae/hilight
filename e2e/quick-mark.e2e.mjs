/**
 * Quick tap-to-mark (stories QM1 to QM7, studies 1A, 2B and 3A).
 *
 * - QM1: in the reader's first book ever, the setup page before the book (SP5) also asks "A tap on a word": Shows its
 *   definition | Marks it. Picking changes the setting at once, and nothing moves under the finger.
 * - QM3: when a tap marks, an unmarked word goes to the first level, any level between to Known, and a tap on a Known
 *   word opens its definition. No tap sends a word back to Unknown. A definition open closes when another word is marked.
 * - QM4 to QM6: with more than three levels the words a tap marked wait for their own level: a card at the chapter's
 *   end gives them levels one word at a time, and Sort lists them as "Marked while reading".
 * - QM7: a mouse click keeps its own rule.
 */
import assert from 'node:assert/strict';
import { openSettingsAt } from './lib/settings.mjs';
import { answerSetup, setupButton, setupText, startFromTitlePage, waitForSetup } from './lib/before-reading.mjs';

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
  await waitForSetup(page);
  const text = await setupText(page);
  assert.ok(text.includes('A tap on a word'), 'the question on the setup page');
  // The note "Every word is underlined until you mark it." left the page with the guidelines' Group 2 (PR 416): the
  // drawn sample shows it instead of a sentence of grey text.
  assert.ok(!/\bline/.test(text.replace(/underlined/g, '')), `no "line" for a mark: ${text}`);
  const definition = await setupButton(page, 'Shows its definition');
  assert.equal(definition.pressed, 'true', 'Shows its definition is picked at the start');
  await shot(page, 'qm1-setup-definition');

  // Marks it: the setting changes at once, nothing moves under the finger.
  const marks = await setupButton(page, 'Marks it');
  await page.click(marks.x, marks.y);
  await page.waitFor(() => localStorage.getItem('hilight-touch-gestures') === 'ring', { message: 'Marks it kept' });
  const after = await setupButton(page, 'Marks it');
  assert.equal(after.pressed, 'true');
  assert.ok(Math.abs(after.top - marks.top) <= 1 && Math.abs(after.left - marks.left) <= 1, 'Marks it stays under the finger');
  await shot(page, 'qm1-setup-marks');

  // The book works the picked way once it opens.
  await answerSetup(page, 'New to');
  await startFromTitlePage(page);
  // The page keeps its place while the chapter's rows and fonts settle; a reader's first tap comes after that.
  await page.settled();
  await tapTo(page, 'casa', '1');
  assert.equal(await page.evaluate(() => window.__e2e.popup()), null, 'a tap that marks opens nothing');
  await page.close();
}

export async function phoneIKnowSomeLeavesWhatATapDoes(ctx) {
  // The tap setting stays as the row shows it: I know some does not switch it to Marks it (R18, Q1).
  const page = await openSpanish(ctx, { sortFirst: true, gestures: null });
  await answerSetup(page, 'I know some');
  await page.waitFor(() => document.querySelector('.sort') !== null, { message: 'Sort' });
  assert.equal(await scheme(page), 'hold-menu', 'still Shows its definition');
  await page.close();
}

export async function desktopWithNoTouchIsNotAskedWhatATapDoes(ctx) {
  // A laptop with only a mouse: a tap means nothing there, so the setup page has no tap question (R18).
  const page = await openSpanish(ctx, { size: DESKTOP, sortFirst: true, gestures: null });
  await waitForSetup(page);
  const text = await setupText(page);
  assert.ok(text.includes('How much Spanish'), 'the language question');
  assert.ok(!text.includes('A tap on a word'), 'no tap question');
  await page.close();
}

export async function phoneAReaderWhoChoseIsNotAsked(ctx) {
  // A stored choice (a reader from before, or a later book): the setup page has no tap question.
  const page = await openSpanish(ctx, { sortFirst: true, gestures: 'hold-menu' });
  await waitForSetup(page);
  assert.ok(!(await setupText(page)).includes('A tap on a word'));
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

  // The chapter end has no card of its own for them (Ane, 10 Dec: "Give them levels" meant nothing there): Sort lists them.
  await page.evaluate(() => {
    const s = window.__e2e.scroller();
    s.scrollTop = s.scrollHeight;
  });
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-chapter-end .hl-mark-rest') !== null, { message: 'the chapter end' });
  assert.equal(await page.evaluate(() => window.__e2e.root().querySelector('.hl-give-levels')), null);
  await page.close();
}

export async function phoneSortListsMarkedWhileReadingFirst(ctx) {
  const page = await openSpanish(ctx, { gestures: 'ring', levels: FIVE });
  for (const word of ['casa', 'río']) await tapTo(page, word, '1');
  await page.openPlace('Sort words');
  await page.waitFor(() => document.querySelector('.sort-sources') !== null, { message: 'the start screen' });
  const first = await page.evaluate(() => {
    const b = document.querySelector('.sort-sources button');
    return { text: `${b.innerText} ${document.querySelector('.sort-source-detail').innerText}`, pressed: b.getAttribute('aria-pressed') };
  });
  // The chosen choice says what it takes in the one line under the column (design guidelines 14).
  assert.match(first.text, /Marked New\s+Words you marked New while reading, still waiting for you to choose their level/);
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

/** Give levels steps on with the word panel's own Next word (Ane, 10 Dec: it was "Not now"): same name, size and place across. */
export async function phoneGiveLevelsHasTheWordPanelsNextWord(ctx) {
  const page = await openSpanish(ctx, { gestures: 'ring', levels: FIVE });
  for (const word of ['casa', 'río']) await tapTo(page, word, '1');
  // The word panel's Next word, on a word opened from the keyboard.
  await page.key('Tab');
  await page.waitFor(() => document.querySelector('.panel-nav-next'), { message: 'the word panel' });
  await page.settled({ atLeast: 300 });
  const inPanel = await page.evaluate(() => window.__e2e.rect(document.querySelector('.panel-nav-next')));
  await page.key('Escape');
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'the panel closed' });
  await page.openPlace('Sort words');
  await page.clickButton('Sort 2 words', { partial: true });
  await page.waitFor(() => document.querySelector('.give-levels .panel-nav-next'), { message: 'Give levels' });
  await page.settled({ atLeast: 300 });
  const inSort = await page.evaluate(() => {
    const b = document.querySelector('.give-levels .panel-nav-next');
    return { ...window.__e2e.rect(b), text: b.innerText.trim(), notNow: document.querySelector('.give-not-now') !== null };
  });
  assert.equal(inSort.text, 'Next word');
  assert.equal(inSort.notNow, false, 'no Not now');
  assert.ok(Math.abs(inSort.left - inPanel.left) <= 1 && Math.abs(inSort.width - inPanel.width) <= 1 && Math.abs(inSort.height - inPanel.height) <= 1, `as in the word panel (${JSON.stringify([inSort.left, inSort.width, inSort.height])} vs ${JSON.stringify([inPanel.left, inPanel.width, inPanel.height])})`);
  // Next word leaves casa as it is and goes on to río.
  await page.click(inSort.x, inSort.y);
  await page.waitFor(() => document.querySelector('.give-count')?.textContent === '2 of 2', { message: 'the second card' });
  assert.equal(await levelOf(page, 'casa'), '1');
  await page.close();
}

export async function keysGiveLevelsInSort(ctx) {
  // The cards take the number keys and N (a keyboard on a tablet, or a computer).
  const page = await openSpanish(ctx, { gestures: 'ring', levels: FIVE });
  for (const word of ['casa', 'río']) await tapTo(page, word, '1');
  await page.openPlace('Sort words');
  await page.waitFor(() => /Marked New/.test(document.querySelector('.sort-sources')?.innerText ?? ''), { message: 'the start screen' });
  // Enter presses "Sort 2 words", which comes once the words to sort are counted (a moment after the list of sources).
  await page.waitFor(() => document.querySelector('.sort-begin[data-key="Enter"]'), { message: 'Sort 2 words' });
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
 * the setup page with its question, Settings → Taps, the chapter end, Sort's list.
 */
export async function screensForTheMockupCheck(ctx) {
  if (!process.env.E2E_SHOTS) return;
  for (const [name, size] of [['phone', PHONE], ['desktop', DESKTOP]]) {
    // A device with no touch screen is not asked what a tap does (R18).
    if (name === 'phone') {
      const first = await openSpanish(ctx, { size, sortFirst: true, gestures: null, levels: FIVE });
      await waitForSetup(first);
      await first.settled({ atLeast: 300 });
      await shot(first, `${name}-1-setup`);
      const marks = await setupButton(first, 'Marks it');
      await first.click(marks.x, marks.y);
      await first.settled({ atLeast: 200 });
      await shot(first, `${name}-2-setup-marks`);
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
    await page.settled({ atLeast: 300 });
    await shot(page, `${name}-3-chapter-end`);
    await page.close();

    const sortPage = await openSpanish(ctx, { size, gestures: 'ring', levels: FIVE });
    for (const word of ['casa', 'río']) {
      const at = await sortPage.wordRect(word, 0, { scroll: true });
      await sortPage.click(at.x, at.y, { pointer: 'touch' });
      await sortPage.waitFor((w) => window.__e2e.levelsOf(w)[0] === '1', { message: word }, word);
    }
    await sortPage.openPlace('Sort words');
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
