/**
 * The keyboard only, on a laptop (R23 daniel): a step inside Settings keeps the focus on screen, the focus ring never
 * looks like a chosen cell, the arrow keys move along a pick-one row, Z undoes a mark in the book, and the digits that
 * set a level in Vocabulary are shown on its level row.
 */
import assert from 'node:assert/strict';
import { openSettingsAt } from './lib/settings.mjs';

const LAPTOP = { width: 1440, height: 900, mobile: false };
const RATON = new URL('../tests/fixtures/raton-perez.epub', import.meta.url).pathname;

/** What has focus: its tag, class and words. */
const focused = (page) =>
  page.evaluate(() => {
    const a = document.activeElement;
    return a ? { tag: a.tagName, cls: a.className, text: a.textContent.trim(), visible: a.matches(':focus-visible') } : null;
  });

export async function settingsStepKeepsTheFocus(ctx) {
  const page = await ctx.newPage(LAPTOP);
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await openSettingsAt(page, 'reading');
  // From the keyboard: the Text row, then Enter.
  await page.evaluate(() => [...document.querySelectorAll('.modal .settings-row-page')].find((b) => /^Page and text/.test(b.textContent.trim())).focus());
  await page.key('Enter');
  await page.waitFor(() => document.querySelector('.book-page[data-page="text"]'), { message: 'the Text page' });
  const inside = await focused(page);
  assert.equal(inside?.tag, 'H2', `focus is on the page's title, not the body (${JSON.stringify(inside)})`);
  assert.equal(inside.text, 'Page and text');
  assert.ok(inside.visible, 'and its ring shows');
  // Escape goes back to the tabs, with focus on the row the step was taken from.
  await page.key('Escape');
  await page.waitFor(() => document.querySelector('.book-page[data-page="reading"]'), { message: 'back on the Reading tab' });
  const back = await focused(page);
  assert.match(back?.text ?? '', /^Page and text/, `focus is back on the Text row (${JSON.stringify(back)})`);
  assert.ok(back.visible, 'with its ring');
  // "‹ Settings" works the same as Escape.
  await page.key('Enter');
  await page.waitFor(() => document.querySelector('.book-page[data-page="text"]'), { message: 'the Text page again' });
  await page.evaluate(() => document.querySelector('.modal .frame-back')?.focus());
  await page.key('Enter');
  await page.waitFor(() => document.querySelector('.book-page[data-page="reading"]'), { message: 'back by ‹ Settings' });
  assert.match((await focused(page))?.text ?? '', /^Page and text/, 'focus is back on the Text row after ‹ Settings');
}

export async function focusRingIsNotTheChosenLine(ctx) {
  const page = await ctx.newPage(LAPTOP);
  await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: `try { localStorage.setItem('hilight-theme', 'dark'); } catch {}` });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await openSettingsAt(page, 'marking');
  const LEVEL_BUTTONS = '.modal .level-names-choice > button';
  await page.waitFor((s) => document.querySelectorAll(s).length === 2, { message: 'With names and Without names' }, LEVEL_BUTTONS);
  const cells = () =>
    page.evaluate(
      (s) =>
        [...document.querySelectorAll(s)].map((b) => {
          const style = getComputedStyle(b);
          return { text: b.textContent.trim(), pressed: b.getAttribute('aria-pressed'), focus: b === document.activeElement, outline: style.outlineStyle === 'none' ? null : `${style.outlineWidth} ${style.outlineOffset}`, shadow: style.boxShadow };
        }),
      LEVEL_BUTTONS,
    );
  // Tab to the first choice (as a reader does), then Space picks it.
  await page.evaluate((s) => document.querySelector(s).focus(), LEVEL_BUTTONS);
  await page.key(' ');
  // The arrow moves to the next choice and picks it (R23 daniel-4).
  await page.key('ArrowRight');
  let row = await cells();
  assert.deepEqual(row.map((c) => [c.pressed, c.focus]), [['false', false], ['true', true]], `the arrow moved and picked: ${JSON.stringify(row)}`);
  await page.key('ArrowLeft');
  row = await cells();
  assert.deepEqual(row.map((c) => [c.pressed, c.focus]), [['true', true], ['false', false]], 'and back');
  // The ring stands outside the cell, 3 px wide and 2 px off it; the chosen cell's line is 2 px on its own edge.
  // Picked by the arrow, then Shift+Tab back to the other cell: the ring and the chosen line side by side.
  await page.key('ArrowRight');
  await page.key('Tab', { shift: true });
  row = await cells();
  assert.equal(row[0].outline, '3px 2px', `the ring on the cell in focus: ${JSON.stringify(row[0])}`);
  assert.match(row[1].shadow, /0px 0px 0px 2px inset|inset 0px 0px 0px 2px/, 'the chosen cell keeps its 2 px inner line');
  assert.equal(row[1].outline, null, 'and no ring');
}

export async function aMarkInTheBookOffersNoUndoAndZLeavesIt(ctx) {
  const page = await ctx.newPage(LAPTOP);
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await page.startStepping();
  const at = await page.waitFor(() => {
    const f = window.__e2e.root().querySelector('.hl-pressed');
    return f && window.__e2e.popup() ? { index: window.__e2e.words().indexOf(f), level: f.dataset.level } : null;
  }, { message: 'Tab opened the first word' });
  await page.key('3');
  await page.waitFor((i) => window.__e2e.words()[i].dataset.level === '2', { message: '3 made the word known' }, at.index);
  // No message and no Undo after one word's level (Ane, 9 Dec).
  await page.settled({ atLeast: 300 });
  assert.equal(await page.evaluate(() => document.querySelector('.panel-message-line')), null, 'no message after the mark');
  assert.equal(await page.evaluate(() => [...document.querySelectorAll('button.undo-button')].some((b) => b.getClientRects().length > 0)), false, 'no Undo is offered');
  await page.key('z');
  await page.settled({ atLeast: 200 });
  assert.equal(await page.evaluate((i) => window.__e2e.words()[i].dataset.level, at.index), '2', 'Z leaves the mark');
  assert.ok(await page.evaluate(() => window.__e2e.popup() !== null), 'the word panel is still open');
}

export async function vocabularyShowsTheLevelKeys(ctx) {
  const page = await ctx.newPage(LAPTOP);
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await page.startStepping();
  await page.waitFor(() => window.__e2e.popup() !== null, { message: 'the first word' });
  await page.key('2');
  await page.key('Escape');
  await page.key('v');
  await page.waitFor(() => document.querySelector('#vocab-panel.open .vb-row-btn'), { message: 'Vocabulary with a word' });
  await page.evaluate(() => document.querySelector('#vocab-panel .vb-row-btn').click());
  await page.evaluate(() => document.querySelector('#vocab-panel .vb-row-btn')?.click());
  await page.waitFor(() => document.querySelector('.vt-word-levels'), { message: "the word's page" });
  const keys = await page.evaluate(() => [...document.querySelectorAll('.vt-word-levels > button')].map((b) => [b.querySelector('kbd.key-chip')?.textContent ?? null, b.getAttribute('aria-keyshortcuts')]));
  assert.deepEqual(keys, [['1', '1'], ['2', '2'], ['3', '3']]);
}

/**
 * The warm-up for the next pages is read a moment after Practice opens and is then the choice Enter starts: the ring goes
 * with it. It stayed on the words to practise today (walkthrough of 29 Dec 2026).
 */
export async function theRingInPracticeGoesWithTheChoice(ctx) {
  const page = await ctx.newPage(LAPTOP);
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  for (const word of ['Marta', 'casa', 'jardín', 'hermano', 'pequeña']) await page.markWord(word, 'Learning');
  await page.key('Escape');
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'the word panel closed' });
  await page.key('l');
  await page.waitFor(() => /Warm up/.test(document.querySelector('#practice-column .practice-start')?.textContent ?? ''), { message: 'the warm-up chosen' });
  await page.settled({ atLeast: 300 });
  assert.match(await page.evaluate(() => document.activeElement.textContent), /^Warm up for the next pages/, 'the ring is on the choice that Enter starts');
  await page.close();
}

/**
 * From the book to each place's task with keys alone (Ane, 17 Dec: "when i press l to practice i can't choose in the
 * menu with my keyboard directly"): a place opened by a key starts on its chosen choice, the arrows change it, and
 * Enter goes on with it. The comma opens Settings.
 */
export async function aPlaceOpenedByAKeyStartsOnItsChoice(ctx) {
  const page = await ctx.newPage(LAPTOP);
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  // Two words, so that one is left to practise when the other has been answered.
  for (const word of ['casa', 'hablaba']) await page.markWord(word, 'Learning');
  await page.key('Escape');
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'the word panel closed' });
  const chosenCell = () => page.evaluate(() => {
    const a = document.activeElement;
    return a?.parentElement?.classList.contains('joined-row') ? { text: a.textContent.trim(), pressed: a.getAttribute('aria-pressed'), ring: a.matches(':focus-visible') } : null;
  });

  // Practice: L, then the arrows choose what to practise, and Enter starts it.
  await page.key('l');
  // Shown once the pages ahead are read (PracticeView, startReady): before that, their row can still come in.
  await page.waitFor(() => document.querySelector('#practice-column:not(.not-ready) .practice-start'), { message: 'L opened Practice' });
  let cell = await chosenCell();
  assert.ok(cell && cell.pressed === 'true' && cell.ring, `focus starts on the chosen choice, with its ring (${JSON.stringify(cell)})`);
  const firstChoice = cell.text;
  await page.key('ArrowDown');
  cell = await chosenCell();
  assert.ok(cell && cell.pressed === 'true' && cell.text !== firstChoice, `↓ chose the next row (${JSON.stringify(cell)})`);
  await page.key('ArrowUp');
  assert.equal((await chosenCell())?.text, firstChoice, '↑ chose it back');
  await page.key('Enter');
  await page.waitFor(() => document.querySelector('#practice-column .practice-start') === null && document.querySelector('#practice-column .practice')?.textContent.match(/casa|hablaba/) !== null, { message: 'Enter started the session' });
  // The card's keys are the map's (action-keys.ts): Space shows the answer, → Knew it, as Sort's → is Know it, and P
  // goes back to the card before, as P goes to the word before in the word panel.
  await page.waitFor(() => document.querySelector('#practice-column .practice-hint-button kbd, #practice-column .practice-show'), { message: 'the card waits for its answer' });
  await page.key(' ');
  await page.waitFor(() => document.querySelector('#practice-column .practice-knew'), { message: 'Space showed the answer' });
  assert.match(await page.evaluate(() => document.querySelector('#practice-column .practice-knew').textContent), /Knew it\s*→/, 'Knew it shows its key, →');
  await page.key('ArrowRight');
  await page.waitFor(() => document.querySelector('#practice-column .practice-knew') === null, { message: '→ answered Knew it' });
  await page.key('p');
  await page.waitFor(() => document.querySelector('#practice-column .practice-knew[aria-pressed="true"]'), { message: 'P went back to the card, its answer marked' });
  await page.key('Escape');
  await page.waitFor(() => document.querySelector('#practice-column .practice-start'), { message: 'Escape went back to the start' });
  // The answer P went back to is kept (29 Dec 2026), so the session is there to go on with, before the choices.
  assert.match(await page.evaluate(() => document.activeElement?.closest('.practice-resume')?.textContent ?? ''), /1 of 2 words done/, 'back at the start, the keys are on going on with the session');
  await page.key('Escape');
  await page.waitFor(() => document.querySelector('#practice-column') === null, { message: 'Escape closed Practice' });

  // Sort: the same.
  await page.key('s');
  await page.waitFor(() => document.querySelector('.sort .btn-primary'), { message: 'S opened Sort' });
  cell = await chosenCell();
  assert.ok(cell && cell.pressed === 'true', `Sort starts on its chosen choice (${JSON.stringify(cell)})`);
  await page.key('ArrowDown');
  assert.notEqual((await chosenCell())?.text, cell.text, '↓ chose the other words');
  await page.key('Enter');
  await page.waitFor(() => document.querySelector('.sort') && !document.querySelector('.sort .joined-row'), { message: 'Enter started sorting' });
  await page.key('Escape');
  await page.waitFor(() => document.querySelector('.sort') === null, { message: 'Escape closed Sort' });

  // Settings: the comma, onto its first row.
  await page.key(',');
  await page.waitFor(() => document.querySelector('.modal .settings-row-page, .modal .settings-row'), { message: 'the comma opened Settings' });
  assert.ok(await page.evaluate(() => document.activeElement?.matches('.settings-row, .settings-row-page') && document.activeElement.matches(':focus-visible')), 'focus is on its first row, with its ring');
  await page.key('Escape');
  await page.waitFor(() => document.querySelector('dialog[open]') === null, { message: 'Escape closed Settings' });
  assert.ok(await page.evaluate(() => document.activeElement?.matches('.epub-scroller')), 'and the keys are back in the book');
}

/** Every row of the menu shows its key, and the keys without a place of their own before 25 Dec open theirs: Text, Reading log, Backups. */
export async function everyMenuRowHasAKey(ctx) {
  const page = await ctx.newPage(LAPTOP);
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await page.openDesk();
  const chips = await page.evaluate(() => [...document.querySelectorAll('#desk .desk-place')].map((row) => row.querySelector('kbd')?.dataset.key ?? null));
  assert.deepEqual(chips, ['V', 'L', 'S', 'A', 'E', 'T', 'G', 'B', ',', '?', 'H'], 'a key on every row');

  // From the open menu, as a reader who has just read the key there.
  await page.key('a');
  await page.waitFor(() => document.querySelector('#text-sheet') && !document.querySelector('#desk'), { message: 'A opened Text and closed the menu' });
  await page.key('Escape');
  await page.waitFor(() => document.querySelector('#text-sheet') === null, { message: 'Escape closed Text' });
  for (const [key, title] of [['g', 'Reading log'], ['b', 'Backups']]) {
    await page.key(key);
    await page.waitFor((t) => [...document.querySelectorAll('h1, h2')].some((h) => h.textContent.trim() === t && h.getClientRects().length > 0), { message: `${key} opened ${title}` }, title);
    await page.key('Escape');
    await page.waitFor((t) => ![...document.querySelectorAll('h1, h2')].some((h) => h.textContent.trim() === t && h.getClientRects().length > 0), { message: `Escape closed ${title}` }, title);
    assert.ok(await page.evaluate(() => document.activeElement?.matches('.epub-scroller')), `and the keys are back in the book after ${title}`);
  }
}

/**
 * M switches Next and Previous into every word, Known words too, from the book or the word panel; by default they go to
 * the Unknown and highlighted words (Ane, 18 Dec: "m means all words including known and unknown and levels"). Shift
 * and a letter runs the book's key while a word is open ("shift is a good backup option").
 */
export async function mGoesIntoEveryWordAndShiftReachesTheBooksKeys(ctx) {
  const page = await ctx.newPage(LAPTOP);
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await page.markWord('vivía', 'Known');
  await page.key('Escape');
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'the word panel closed' });
  const openWord = () => page.evaluate(() => window.__e2e.root().querySelector('.hl-pressed')?.textContent ?? null);
  const pressAndWait = async (key, expected, message) => {
    const before = await openWord();
    await page.key(key);
    const now = await page.waitFor((b) => { const t = window.__e2e.root().querySelector('.hl-pressed')?.textContent ?? null; return t !== null && t !== b && t; }, { message }, before);
    assert.equal(now, expected, message);
  };

  await page.key('m');
  await page.waitFor(() => /every word, Known words too/.test(document.body.innerText), { message: 'a message says Next goes to every word' });
  const rect = await page.wordRect('Marta', 0, { scroll: true });
  await page.longPress(rect.x, rect.y);
  await page.waitFor(() => window.__e2e.popup() !== null && document.querySelector('.panel-nav[data-stops="every"]'), { message: "Marta's card, stepping through every word" });
  await pressAndWait('n', 'vivía', 'N went into vivía, a Known word');
  await pressAndWait('n', 'en', 'and on to en');
  await pressAndWait('p', 'vivía', 'P went back into vivía');

  // M in the panel switches back: Next passes over the Known word.
  await page.key('m');
  await page.waitFor(() => document.querySelector('.panel-nav') && !document.querySelector('.panel-nav[data-stops]'), { message: 'M switched back' });
  await page.key('Escape');
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'the card closed' });
  await page.longPress(rect.x, rect.y);
  await page.waitFor(() => window.__e2e.popupLabel() === 'Definition of Marta', { message: "Marta's card again" });
  await pressAndWait('n', 'en', 'N from Marta passed over vivía, which is Known');

  // Shift+T: Contents, though T translates while a word is open.
  await page.key('T', { shift: true });
  await page.waitFor(() => document.querySelector('#toc-panel .toc-link') && window.__e2e.popup() === null, { message: 'Shift+T opened Contents and closed the word' });
}

/**
 * After Text, the menu, or the list of books under the book's name is closed, Page Down and the down arrow scroll the
 * book again with no click on the text first (24 Dec 2026: focus was left on the page's own body, or on the button the
 * place was opened with, and the keys did nothing).
 */
export async function scrollKeysMoveTheBookAfterAMenuIsClosed(ctx) {
  const page = await ctx.newPage(LAPTOP);
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.large);
  await page.goToChapter('La parte larga');
  const pressButton = async (selector) => {
    const at = await page.evaluate((s) => {
      const box = document.querySelector(s).getBoundingClientRect();
      return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
    }, selector);
    await page.click(at.x, at.y);
  };
  const places = [
    ['Text', '#text-sheet.open', () => page.openPlace('Text')],
    ['the menu', '#desk', () => pressButton('#btn-desk')],
    ['the list of books', '#shelf:not([hidden])', () => pressButton('#btn-shelf')],
  ];
  for (const [name, shown, open] of places) {
    await open();
    await page.waitFor((s) => document.querySelector(s), { message: `${name} open` }, shown);
    await page.key('Escape');
    await page.waitFor((s) => !document.querySelector(s), { message: `${name} closed` }, shown);
    await page.settled({ atLeast: 300 });
    for (const key of ['PageDown', 'ArrowDown']) {
      const before = await page.evaluate(() => window.__e2e.scroller().scrollTop);
      await page.key(key);
      await page.waitFor((top) => window.__e2e.scroller().scrollTop > top + 10, { message: `${key} scrolls the book after ${name} is closed` }, before);
      await page.settled({ atLeast: 300 });
    }
  }
}

/** Space pressed in the very moment Practice's first card is there shows its answer: the card's keys work from then on. */
export async function spaceAsTheFirstCardComesShowsItsAnswer(ctx) {
  const page = await ctx.newPage(LAPTOP);
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await page.markWord('casa', 'Learning');
  await page.key('Escape');
  await page.key('l');
  await page.waitFor(() => document.querySelector('#practice-column .practice-start'), { message: 'L opened Practice' });
  await page.evaluate(() => {
    const card = '#practice-column .practice-hint-button kbd, #practice-column .practice-show';
    window.__spacePressed = false;
    new MutationObserver((_, observer) => {
      if (!document.querySelector(card)) return;
      observer.disconnect();
      document.body.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space', bubbles: true, cancelable: true }));
      window.__spacePressed = true;
    }).observe(document.body, { childList: true, subtree: true });
  });
  await page.key('Enter');
  await page.waitFor(() => window.__spacePressed, { message: 'Space was pressed as the first card came' });
  await page.waitFor(() => document.querySelector('#practice-column .practice-knew'), { message: 'Space showed the answer' });
}

/** The Enter that starts Practice only starts it: the first card, which takes Enter too, still waits for its answer. */
export async function enterStartsPracticeAndLeavesTheFirstCardUnanswered(ctx) {
  const page = await ctx.newPage(LAPTOP);
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await page.markWord('casa', 'Learning');
  await page.key('Escape');
  await page.key('l');
  await page.waitFor(() => document.querySelector('#practice-column .practice-start'), { message: 'L opened Practice' });
  // From the page itself, not from a choice: there the listener on the document starts Practice (useEnterStarts).
  await page.evaluate(() => document.activeElement.blur());
  await page.key('Enter');
  await page.waitFor(() => document.querySelector('#practice-column .practice-hint-button kbd, #practice-column .practice-show'), { message: 'Enter started Practice' });
  await page.evaluate(() => new Promise((r) => setTimeout(r, 300)));
  assert.equal(await page.evaluate(() => document.querySelector('#practice-column .practice-knew')), null, 'the first card still waits for its answer');
}
