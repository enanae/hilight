/**
 * The word panel drawn from what the reader has put together (Ane, 27 Dec 2026): the parts stand in the reader's order,
 * what a button opens comes above the buttons so that none of them moves, and what is not on the panel is under
 * "More about this word".
 */
import assert from 'node:assert/strict';
import { openCasa } from './low-sheet.e2e.mjs';

export const knownDefects = {};

const LAPTOP = { width: 1280, height: 800, mobile: false };

const as = (look, ...ids) => ids.map((id) => ({ id, look }));

const PANEL = {
  letters: 2,
  line: [...as('line', 'word', 'definition', 'article'), { id: 'dictionaryForm', look: 'line', side: 'under' }, { id: 'vocabulary', look: 'icon', side: 'end' }, { id: 'listen', look: 'icon', side: 'end' }],
  shown: [],
  rows: [as('name', 'sentence', 'more'), as('name', 'levels'), [...as('icon', 'previous', 'next'), ...as('name', 'ignore', 'close')]],
  more: { line: [], shown: ['definitions'], rows: [as('name', 'lists', 'fix')] },
};

/** Above the first line of the chapter, where no word is. */
const EMPTY_PAPER = { x: 90, y: 50 };

const openOwn = (ctx, panel, settings = {}, alsoStored = '') =>
  openCasa(ctx, { ...settings, setup: `${alsoStored}localStorage.setItem('hilight-word-panel', ${JSON.stringify(JSON.stringify({ all: { now: panel } }))})` });

const wait = (page, ms) => page.evaluate((t) => new Promise((resolve) => setTimeout(resolve, t)), ms);

/** Where every button and the word stand, by what a reader hears them called. */
const places = (page) =>
  page.evaluate(() => {
    const popup = window.__e2e.popup();
    const at = (el) => {
      const { left, right, top, bottom, width, height } = el.getBoundingClientRect();
      return { left, right, top, bottom, width, height };
    };
    const buttons = [...popup.querySelectorAll('button')].filter((button) => button.getClientRects().length > 0);
    return {
      panel: at(popup),
      word: at(popup.querySelector('.word-panel-low-word')),
      buttons: buttons.map((button) => ({ name: window.__e2e.labelOf(button) || button.textContent.trim(), cut: button.scrollWidth > button.clientWidth + 1, ...at(button) })),
    };
  });

const named = ({ buttons }, name) => {
  const found = buttons.find((button) => button.name.startsWith(name));
  assert.ok(found, `${name} is on the panel (${buttons.map((button) => button.name).join(', ')})`);
  return found;
};

function assertNothingIsCutOrCovered({ panel, buttons }) {
  for (const button of buttons) {
    assert.ok(!button.cut, `all of "${button.name}" is in its button`);
    assert.ok(button.left >= panel.left && button.right <= panel.right + 1, `"${button.name}" is inside the panel`);
  }
  buttons.forEach((a, index) =>
    buttons.slice(index + 1).forEach((b) => {
      const covered = a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
      assert.ok(!covered, `"${a.name}" and "${b.name}" do not cover each other`);
    }),
  );
}

export async function thePartsStandWhereTheReaderPutThem(ctx) {
  const page = await openOwn(ctx, PANEL);
  const now = await places(page);
  assertNothingIsCutOrCovered(now);
  const [listen, wordPage] = [named(now, 'Listen'), named(now, 'Vocabulary page')];
  assert.ok(wordPage.right <= listen.left && listen.right > now.panel.right - 40, 'Listen is last, at the right edge of the line');
  assert.ok(Math.abs(listen.top + listen.height / 2 - now.word.top - now.word.height / 2) < 14, 'level with the word');
  assert.ok(named(now, 'More about this word').bottom <= named(now, 'Next').top, 'the first row is above the last');
  assert.ok(Math.abs(named(now, 'Close').top - named(now, 'Next').top) <= 1, 'Close is in the row with Next');
}

export async function whatAButtonOpensMovesNoButton(ctx) {
  const page = await openOwn(ctx, PANEL);
  const before = await places(page);
  await page.clickButton('More about this word', { within: '.hl-popup' });
  await page.waitFor(() => window.__e2e.popup().querySelector('.own-panel-more') !== null, { message: 'what is not on the panel' });
  await wait(page, 400);
  const open = await places(page);
  for (const name of ['More about this word', 'Next', 'Previous', 'Ignore', 'Close']) {
    assert.ok(Math.abs(named(open, name).top - named(before, name).top) <= 1, `${name} is where it was`);
  }
  assert.ok(named(open, 'Add to').bottom <= named(open, 'More about this word').top + 1, 'what was opened is above the buttons');
  await page.clickButton('More about this word', { within: '.hl-popup' });
  await page.waitFor(() => window.__e2e.popup().querySelector('.own-panel-more') === null, { message: 'the panel as it was' });
}

export async function ignoreStaysOnTheWordAndBecomesUndo(ctx) {
  for (const device of [{}, LAPTOP]) {
    const page = await openOwn(ctx, PANEL, device, "localStorage.setItem('hilight-word-mode-move-on', 'off');");
    const before = named(await places(page), 'Ignore');
    await page.clickButton('Ignore word', { within: '.hl-popup' });
    await page.waitFor(() => window.__e2e.popup()?.querySelector('.word-panel-ignored')?.textContent.startsWith('This word is not counted'), { message: 'what ignoring does' });
    await wait(page, 400);
    const ignored = await places(page);
    assertNothingIsCutOrCovered(ignored);
    const undo = named(ignored, 'Undo');
    assert.ok(Math.abs(undo.top - before.top) <= 2 && Math.abs(undo.left - before.left) <= 1, `Undo is where Ignore was (${before.left}, ${before.top}; now ${undo.left}, ${undo.top})`);
    if (process.env.SHOT) await page.screenshot(process.env.SHOT + (device.width ?? 393) + '.png');
    await page.clickButton('Undo', { within: '.hl-popup' });
    await page.waitFor(() => window.__e2e.popup() && !window.__e2e.popup().querySelector('.word-panel-ignored'), { message: 'counted again' });
    named(await places(page), 'Ignore');
    await page.close();
  }
}

export async function aPanelWithoutCloseIsClosedBesideIt(ctx) {
  const rows = PANEL.rows.map((row) => row.filter((button) => button.id !== 'close'));
  const page = await openOwn(ctx, { ...PANEL, rows });
  const now = await places(page);
  assert.ok(!now.buttons.some((button) => button.name.startsWith('Close')), 'no Close');
  await page.click(EMPTY_PAPER.x, EMPTY_PAPER.y);
  await page.waitFor(() => !window.__e2e.popup(), { message: 'the panel is closed' });
}

export async function theDefinitionWaitsUntilItIsAskedFor(ctx) {
  const line = PANEL.line.map((part) => (part.id === 'definition' ? { ...part, look: 'name' } : part));
  const page = await openOwn(ctx, { ...PANEL, line });
  const shown = () => page.evaluate(() => window.__e2e.popup().textContent.includes('house'));
  assert.equal(await shown(), false, 'the definition waits');
  await page.clickButton('Show definition', { within: '.hl-popup' });
  await page.waitFor(() => window.__e2e.popup().textContent.includes('house'), { message: 'the definition' });
}

/** What has the answer in it waits too, wherever it stands, and nothing waits where no definition can be asked for. */
export async function theAnswerWaitsWithTheDefinitionInARowToo(ctx) {
  const rows = [...PANEL.rows.slice(0, 1), as('full', 'definitions'), ...PANEL.rows.slice(1)];
  const waits = `localStorage.setItem('hilight-word-sheet-definition', 'tap');`;
  const isRead = (page) => page.evaluate(() => /household/.test(window.__e2e.popup().innerText));
  const covered = await openOwn(ctx, { ...PANEL, shown: [], rows }, {}, waits);
  assert.equal(await isRead(covered), false);
  await covered.clickButton('Show definition', { within: '.hl-popup' });
  await covered.waitFor(() => /household/.test(window.__e2e.popup().innerText), { message: 'all definitions' });
  await covered.close();
  const line = PANEL.line.filter(({ id }) => id !== 'definition');
  const without = await openCasa(ctx, { setup: `${waits}localStorage.setItem('hilight-word-panel', ${JSON.stringify(JSON.stringify({ all: { now: { ...PANEL, line, shown: ['definitions'] } } }))})` });
  assert.equal(await isRead(without), true, 'nothing could uncover it');
}

export async function choicesInSettingsHoldWithAPanelOfTheReadersOwn(ctx) {
  const chosen = "localStorage.setItem('hilight-word-sheet-definition', 'tap'); localStorage.setItem('hilight-level-names', 'samples-chosen');";
  const rows = [as('name', 'more'), ...PANEL.rows.slice(1)];
  const page = await openOwn(ctx, { ...PANEL, shown: ['sentence'], rows }, {}, chosen);
  named(await places(page), 'More about this word');
  const popupHas = (selector) => page.evaluate((s) => window.__e2e.popup().querySelector(s) !== null, selector);
  assert.equal(await page.evaluate(() => window.__e2e.popup().textContent.includes('house')), false, 'the definition waits');
  assert.equal(await popupHas('.own-panel-part'), false, 'and so does the sentence, which has the answer in it');
  assert.equal(await popupHas('.level-band-names'), false, 'the levels are without names');
  await page.clickButton('Show definition', { within: '.hl-popup' });
  await page.waitFor(() => window.__e2e.popup().querySelector('.own-panel-part') !== null, { message: 'the sentence, with the definition' });
}

export async function theCardOnAComputerHasTheSameParts(ctx) {
  const page = await openOwn(ctx, PANEL, LAPTOP);
  const now = await places(page);
  assertNothingIsCutOrCovered(now);
  for (const name of ['Listen', 'More about this word', 'Next', 'Ignore', 'Close']) named(now, name);
}

/** From the menu in the book, where nothing has been chosen yet. */
async function openChoices(ctx, settings = {}) {
  const page = await openCasa(ctx, settings);
  await page.clickButton('Close', { within: '.hl-popup' });
  await page.waitFor(() => !window.__e2e.popup(), { message: 'the panel is closed' });
  await page.clickButton('Menu');
  await page.clickButton('Word panel');
  await page.clickButton('Panel and text size', { within: '.edit-panel-bar' });
  await page.waitFor(() => document.querySelector('.edit-panel-choices .panel-choices-steps') !== null, { message: 'the choices' });
  await wait(page, 500);
  return page;
}

const stored = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('hilight-word-panel')));
const choiceShown = (page) => page.evaluate(() => document.querySelector('.panel-choices-steps b').textContent);

/** Presses the arrow to the next panel until this one is shown. The arrow stays under the finger all the way. */
async function goToPanel(page, name) {
  const arrow = () => page.evaluate(() => window.__e2e.rect([...document.querySelectorAll('.panel-choices-steps button')].at(-1)));
  const { x, y } = await arrow();
  for (let press = 0; press < 5 && (await choiceShown(page)) !== name; press++) {
    await page.click(x, y);
    await wait(page, 500);
    const now = await arrow();
    assert.ok(Math.hypot(now.x - x, now.y - y) <= 1, `the arrow is where it was after ${await choiceShown(page)}`);
  }
  assert.equal(await choiceShown(page), name);
}

export async function aReadyMadePanelIsChosenWithTheChoicesUnderTheFinger(ctx) {
  const page = await openChoices(ctx);
  const isWhole = async (name) => {
    const now = await places(page);
    assertNothingIsCutOrCovered(now);
    assert.ok(now.panel.top >= 0, `all of the panel is on the screen with ${name}`);
  };
  for (const name of ['Full', 'Small']) {
    await goToPanel(page, name);
    await isWhole(name);
  }
  await page.clickButton('Largest', { within: '.edit-panel-choices', partial: true });
  await wait(page, 500);
  await isWhole('the largest letters');
  await goToPanel(page, 'Standard');
  await isWhole('Standard');
  assert.equal((await stored(page)).all.now.letters, 3, 'the size of the letters stays with another panel');
  await page.clickButton('Done', { within: '.edit-panel-bar' });
  await page.waitFor(() => window.__e2e.popup() && !document.querySelector('.edit-panel-bar'), { message: 'the panel without the choices' });
  named(await places(page), 'More about this word');
}

export async function undoGivesBackThePanelFromBefore(ctx) {
  const page = await openChoices(ctx);
  await goToPanel(page, 'Full');
  await page.clickButton('Undo', { within: '.edit-panel-bar' });
  await wait(page, 300);
  assert.deepEqual(await stored(page), {}, 'nothing is chosen, as before');
}

/** Ane, 29 Dec 2026: who already uses HiLight keeps the panel they have, until they change it themselves. */
export async function withoutAChangeTheWordPanelIsHiLightsOwn(ctx) {
  const choices = `localStorage.setItem('hilight-word-sheet-definition', 'tap')`;
  const page = await openCasa(ctx, { formTables: 'real', setup: choices });
  const drawn = () => page.evaluate(() => window.__e2e.popup().innerText.replace(/\s*Definition loaded\.$/, ''));
  const isOwn = () => page.evaluate(() => document.querySelector('.hl-popup .own-panel, .hl-popup [data-panel-part]') !== null);
  // The article is written out once the tables of word forms have come.
  const withArticle = () => page.waitFor(() => /^la\s+casa\s+Show definition/.test(window.__e2e.popup()?.innerText ?? ''), { message: 'the panel of la casa' });
  await withArticle();
  const before = await drawn();
  assert.equal(await isOwn(), false);
  assert.match(before, /Show definition/, 'what was chosen in Settings holds');
  await page.clickButton('Close', { within: '.hl-popup' });
  await page.clickButton('Menu');
  await page.clickButton('Word panel');
  await page.clickButton('Done', { within: '.edit-panel-bar' });
  await page.key('Escape');
  await page.waitFor(() => !window.__e2e.popup(), { message: 'the panel is closed' });
  const word = await page.wordRect('casa', 0, { scroll: true });
  await page.longPress(word.x, word.y);
  await withArticle();
  assert.equal(await isOwn(), false, 'only looking at the editor changes nothing');
  assert.equal(await drawn(), before);
}

/** The question is only there for those who have books in several languages. */
export async function aPanelCanBeForOneLanguage(ctx) {
  const page = await openChoices(ctx, { otherBook: ctx.books.german });
  await page.clickButton('Only Spanish books', { within: '.edit-panel-choices' });
  await goToPanel(page, 'Full');
  const kept = await stored(page);
  assert.ok(kept.only.es && kept.all === undefined, 'only for Spanish');
}

export async function theChoicesStandClearOfTheCardOnAComputer(ctx) {
  const page = await openChoices(ctx, LAPTOP);
  await goToPanel(page, 'Full');
  const now = await places(page);
  assertNothingIsCutOrCovered(now);
  assert.ok(now.panel.top >= 0, 'all of the card is on the screen');
  const choices = await page.evaluate(() => window.__e2e.rect(document.querySelector('.edit-panel-choices')));
  assert.ok(now.panel.right <= choices.x - choices.width / 2 || now.panel.left >= choices.x + choices.width / 2, 'the choices cover no part of it');
}

export async function thePanelSaysHowOftenTheWordIsInTheBook(ctx) {
  const page = await openOwn(ctx, { ...PANEL, shown: ['times'] });
  const said = await page.waitFor(() => /^(\d+) times in this book$/.exec(document.querySelector('.own-panel-times')?.textContent ?? '')?.[1] ?? null, { message: 'how often' });
  const inChapter = await page.evaluate(() => window.__e2e.words().filter((word) => word.textContent.toLowerCase() === 'casa').length);
  assert.ok(Number(said) >= inChapter && inChapter > 1, `${said} times in the book, ${inChapter} in this chapter`);
  // The key the book's words are counted by, not the word as printed: a capital letter makes no other word of it.
  await page.key('Escape');
  const capital = await page.wordRect('La', 0, { scroll: true });
  await page.longPress(capital.x, capital.y);
  await page.waitFor(() => /^\d+ times in this book$/.test(document.querySelector('.own-panel-times')?.textContent ?? ''), { message: 'how often “La” is in the book' });
}

/** Ane, 31 Dec: "favorece" and "favoreciera" were each said to be in the book once. */
export async function everyFormOfTheWordIsCounted(ctx) {
  const page = await openOwn(ctx, { ...PANEL, shown: ['times'] }, { formTables: 'real' });
  const timesOf = async (form) => {
    await page.key('Escape');
    const word = await page.wordRect(form, 0, { scroll: true });
    await page.longPress(word.x, word.y);
    await page.waitFor((text) => window.__e2e.popup()?.querySelector('.word-panel-low-word')?.textContent === text, { message: `the panel of "${form}"` }, form);
    return page.waitFor(() => document.querySelector('.own-panel-times')?.textContent, { message: `how often "${form}" is in the book` });
  };
  const one = await timesOf('piedra');
  assert.match(one, /^\d+ times in this book$/);
  assert.equal(await timesOf('piedras'), one, 'both forms are said to be there as often');
  await page.close();
}

export async function formsFamilyAndHistoryAreOpenedWithTheirButtons(ctx) {
  const rows = [as('name', 'forms', 'family', 'history'), ...PANEL.rows];
  const page = await openOwn(ctx, { ...PANEL, letters: 1, rows }, { formTables: 'real' });
  const before = named(await places(page), 'Word family');
  const read = async (name, expected) => {
    await page.clickButton(name, { within: '.hl-popup' });
    await page.waitFor((text) => (document.querySelector('.own-panel-info')?.textContent ?? '').includes(text), { message: `${name}: ${expected}` }, expected);
    await wait(page, 300);
    assert.ok(Math.abs(named(await places(page), 'Word family').top - before.top) <= 1, 'the buttons stay where they are');
  };
  await read('Word forms', 'casas');
  await read('Word family', 'casero');
  await read('Word history', 'No history of this word was found.');
}

export async function whatIsLongScrollsInThePanel(ctx) {
  const more = { ...PANEL.more, shown: ['definitions', 'forms', 'family', 'times', 'note'], rows: [as('name', 'lists'), as('name', 'fix')] };
  const page = await openOwn(ctx, { ...PANEL, letters: 3, shown: ['sentence'], more }, { formTables: 'real', height: 600 });
  await page.clickButton('More about this word', { within: '.hl-popup' });
  await page.waitFor(() => document.querySelector('[data-below="button"]') !== null, { message: 'the button that says there is more' });
  for (let press = 0; press < 6; press++) {
    if (!(await page.evaluate(() => document.querySelector('[data-below="button"]') !== null))) break;
    await page.clickButton('Scroll down to see more of the panel', { within: '.hl-popup' });
    await wait(page, 400);
  }
  assert.equal(await page.evaluate(() => document.querySelector('[data-below="button"]')), null, 'at the end the button is gone');
  const end = await page.evaluate(() => [...document.querySelectorAll('.own-panel-info button')].at(-1).getBoundingClientRect().bottom - document.querySelector('.own-panel-info').getBoundingClientRect().bottom);
  assert.ok(end <= 1, `the last button is whole at the end: ${end} px under the edge`);
}

export async function theWordStaysInSightInACardWithLittleRoom(ctx) {
  const more = { ...PANEL.more, shown: ['definitions', 'forms', 'family', 'times', 'note'] };
  const page = await openOwn(ctx, { ...PANEL, more }, { ...LAPTOP, formTables: 'real', height: 640 });
  await page.clickButton('More about this word', { within: '.hl-popup' });
  await page.waitFor(() => document.querySelector('[data-below="button"]') !== null, { message: 'the button that says there is more' });
  await wait(page, 300);
  const { body, card, info } = await page.evaluate(() => {
    const at = (selector) => document.querySelector(selector);
    return { body: at('.hl-popup-body').scrollHeight - at('.hl-popup-body').clientHeight, card: at('.hl-popup').getBoundingClientRect().bottom - innerHeight, info: at('.own-panel-info').clientHeight };
  });
  assert.ok(body <= 1, `only what is read under the word scrolls, not the whole card: ${body}`);
  assert.ok(card <= 0, 'the card is whole in the window');
  assert.ok(info >= 60, `there is room to read: ${info}`);
}

/** From a long word that was scrolled down to a shorter one, the word's line was not drawn until the panel's edge had come down (30 Dec 2026). */
export async function theWordIsThereAtOnceAtNextFromAScrolledPanel(ctx) {
  const texts = ['family', 'forms', 'sentence', 'history', 'note', 'definitions'];
  const page = await openOwn(ctx, { ...PANEL, shown: texts, more: { ...PANEL.more, shown: [] } }, { formTables: 'real', motion: true, height: 740 });
  await page.waitFor(() => document.querySelector('.own-panel-info').scrollHeight > document.querySelector('.own-panel-info').clientHeight + 20, { message: 'more to read than fits' });
  await page.evaluate(() => void (document.querySelector('.own-panel-info').scrollTop = 400));
  await wait(page, 200);
  const pictures = await page.evaluate(
    () =>
      new Promise((resolve) => {
        const popup = window.__e2e.popup();
        const seen = [];
        const look = () => {
          if ('edgeMoves' in popup.dataset) {
            const { x, y, width, height } = popup.querySelector('.word-panel-low-word').getBoundingClientRect();
            seen.push({ y, drawn: document.elementFromPoint(x + width / 2, y + height / 2)?.closest('.word-panel-low-line') !== null });
          }
          if (performance.now() < until) requestAnimationFrame(look);
          else resolve(seen);
        };
        const until = performance.now() + 900;
        [...popup.querySelectorAll('button')].find((button) => window.__e2e.labelOf(button)?.startsWith('Next')).click();
        requestAnimationFrame(look);
      }),
  );
  assert.ok(pictures.length > 0, 'the panel goes to another height');
  assert.ok(pictures.every(({ drawn }) => drawn), `the word can be seen in every picture: ${JSON.stringify(pictures)}`);
}

/** 30 Dec 2026, on an iPhone: at Next the button "Scroll down" was drawn higher at once, and slid down with an empty gap under it. */
export async function whatIsReadEndsAtTheLevelsAtNextAndPrevious(ctx) {
  const texts = ['family', 'forms', 'sentence', 'history', 'note', 'definitions'];
  const [, ...levelsFirst] = PANEL.rows;
  const page = await openOwn(ctx, { ...PANEL, rows: levelsFirst, shown: texts, more: { ...PANEL.more, shown: [] } }, { formTables: 'real', motion: true, height: 740 });
  await page.waitFor(() => document.querySelector('[data-below="button"]') !== null, { message: 'the button that says there is more' });
  await wait(page, 400);
  const picturesAt = (name) =>
    page.evaluate(
      (label) =>
        new Promise((resolve) => {
          const popup = window.__e2e.popup();
          const pictures = [];
          const until = performance.now() + 900;
          const look = () => {
            const [read, button, levels] = ['.own-panel-info', '.own-panel-below', '.word-panel-controls-low'].map((one) => popup.querySelector(one).getBoundingClientRect());
            const seen = document.elementFromPoint(button.left + 20, (button.top + button.bottom) / 2)?.closest('.own-panel-below') != null;
            if ('edgeMoves' in popup.dataset) pictures.push({ seen, text: Math.round(levels.top - read.bottom), button: button.height > 0 ? Math.round(levels.top - button.bottom) : null, line: Math.round(popup.querySelector('.own-line').getBoundingClientRect().top), levels: levels.top });
            if (performance.now() < until) requestAnimationFrame(look);
            else resolve(pictures);
          };
          [...popup.querySelectorAll('button')].find((one) => window.__e2e.labelOf(one)?.startsWith(label)).click();
          requestAnimationFrame(look);
        }),
      name,
    );
  let withMore = 0;
  for (const name of ['Next', 'Next', 'Next', 'Previous', 'Previous', 'Previous']) {
    const seen = await picturesAt(name);
    assert.ok(new Set(seen.map(({ levels }) => levels)).size <= 1, `${name}: the levels stay in their place`);
    assert.ok(seen.every(({ text }) => text >= 0), `${name}: no text is under the levels: ${JSON.stringify(seen)}`);
    const said = seen.filter(({ button }) => button !== null);
    assert.ok(said.every(({ button }) => button >= 0 && button <= 12), `${name}: the button stays at the levels: ${JSON.stringify(seen)}`);
    assert.ok(said.every((one) => one.seen), `${name}: and nothing is over it: ${JSON.stringify(said)}`);
    if (new Set(said.map(({ line }) => line)).size > 3) withMore++;
  }
  assert.ok(withMore > 0, 'the panel went to another height with more to read');
}

/** On a slow phone the next word takes long to draw, and a text that came just after it made the panel jump to where it ought to have been (2 Jan 2027). */
export async function theEdgeGoesOnFromWhereItIsDrawnOnASlowPhone(ctx) {
  const [, ...levelsFirst] = PANEL.rows;
  const page = await openOwn(ctx, { ...PANEL, rows: levelsFirst, shown: ['family'], more: { ...PANEL.more, shown: [] } }, { formTables: 'real', motion: true, height: 1000 });
  await whenFull(page, ['family']);
  // Until every text has come and the panel rests.
  await wait(page, 1200);
  const { jump, way, short } = await page.evaluate(async () => {
    const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
    const top = () => document.querySelector('.own-line').getBoundingClientRect().top;
    const family = document.querySelector('.own-panel-info [data-panel-part="family"]');
    const before = top();
    family.style.paddingBottom = '90px';
    // The panel has its new height, and nothing of its way there is drawn while the phone is busy.
    await new Promise((resolve) => {
      const watcher = new MutationObserver(() => resolve(watcher.disconnect()));
      watcher.observe(window.__e2e.popup(), { attributeFilter: ['data-edge-moves'] });
    });
    const busyUntil = performance.now() + 80;
    while (performance.now() < busyUntil);
    family.style.paddingBottom = '100px';
    await frame();
    await frame();
    const jump = before - top();
    const height = () => window.__e2e.popup().offsetHeight;
    const soon = height();
    await new Promise((resolve) => setTimeout(resolve, 900));
    return { jump, way: before - top(), short: height() - soon };
  });
  assert.ok(way > 50, `the panel gets higher: ${way}`);
  assert.equal(short, 0, 'it has its last height at once, also for a text that comes while it is on its way');
  assert.ok(jump < way / 5, `it goes on from where it was drawn: a jump of ${jump} of ${way} px`);
}

/** One press with a finger, a slip of `by` px while it is down, and the time after it in which a second press belongs to it. */
async function tap(page, { x, y }, by = 0) {
  await page.touch('touchStart', [{ x, y }]);
  if (by) for (const step of [0.5, 1]) await page.touch('touchMove', [{ x, y: y + by * step }]);
  await page.touch('touchEnd', []);
  await wait(page, 500);
}

const LINE_WITH_BUTTONS = [...as('line', 'word'), ...as('icon', 'listen'), ...as('line', 'definition'), { id: 'edit', look: 'icon', side: 'end' }, { id: 'close', look: 'icon', side: 'end' }];
const WITHOUT_MORE = { ...PANEL, letters: 1, line: LINE_WITH_BUTTONS, rows: [as('name', 'levels'), as('icon', 'previous', 'next', 'ignore')], more: { line: [], shown: ['times', 'note'], rows: [as('name', 'lists', 'fix')] } };

/** Where the line's things are, and an empty place on it. */
const topOf = (page) =>
  page.evaluate(() => {
    const box = (selector) => window.__e2e.popup().querySelector(selector).getBoundingClientRect();
    const middle = ({ left, right, top, bottom }) => ({ x: (left + right) / 2, y: (top + bottom) / 2, left, right, top, bottom });
    const [word, listen, edit, close] = ['.word-panel-low-word', '.word-panel-low-listen', '[data-panel-part="edit"] button', '[data-panel-part="close"] button'].map((one) => middle(box(one)));
    const definition = middle(box('.own-definition .word-panel-low-gloss'));
    return { word, listen, edit, close, definition, empty: { x: edit.left - 40, y: edit.y }, panel: box('.own-line').top };
  });
const isMoreOpen = (page) => page.evaluate(() => document.querySelector('.own-panel-more') !== null);

/** Ane, 29 Dec 2026: "just by pressing the top bar area ... and it opens and closes the more panel ... if the user wants to remove it then it's still possible". */
export async function aPressOnTheTopOpensMoreAndClosesItAgain(ctx) {
  const page = await openOwn(ctx, WITHOUT_MORE);
  for (const name of ['word', 'definition', 'empty']) {
    await tap(page, (await topOf(page))[name]);
    assert.ok(await isMoreOpen(page), `a press on ${name} opens More`);
    await tap(page, (await topOf(page))[name]);
    assert.ok(!(await isMoreOpen(page)), `and one more closes it`);
  }
  await page.evaluate(() => window.__e2e.popup().querySelector('.own-more-by-key').focus());
  await page.key('Enter');
  await wait(page, 300);
  assert.ok(await isMoreOpen(page), 'a key opens it too, with no button for it on the panel');
  assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-expanded')), 'true');
}

export async function whatIsNoPressOnTheTopOpensNothing(ctx) {
  const page = await openOwn(ctx, WITHOUT_MORE);
  const { empty } = await topOf(page);
  await tap(page, empty, -30);
  assert.ok(!(await isMoreOpen(page)), 'a finger that moves up opens nothing');
  await page.touch('touchStart', [empty]);
  for (const y of [15, 25, 15, 0]) await page.touch('touchMove', [{ x: empty.x, y: empty.y + y }]);
  await page.touch('touchEnd', []);
  await wait(page, 600);
  assert.ok(!(await isMoreOpen(page)), 'nor one that pulls the panel down and back');
  // Two quick presses in one place: what has come under the finger in between is not pressed.
  const stood = await page.evaluate(() => window.__e2e.popupLabel());
  for (let press = 0; press < 2; press++) {
    await page.touch('touchStart', [empty]);
    await page.touch('touchEnd', []);
  }
  await wait(page, 600);
  assert.ok(await isMoreOpen(page), 'a double press opens More and leaves it open');
  assert.equal(await page.evaluate(() => window.__e2e.popupLabel()), stood);
}

/** A thumb misses a button of 36 px often, and with a press beside it that did nothing no reader noticed. Now it would open More. */
export async function aPressThatMissesAButtonOnTheTopIsForThatButton(ctx) {
  const page = await openOwn(ctx, WITHOUT_MORE);
  const { listen, edit, close } = await topOf(page);
  await page.evaluate(() => {
    window.pressed = [];
    for (const button of window.__e2e.popup().querySelectorAll('.own-line button')) button.addEventListener('click', (event) => (window.pressed.push(window.__e2e.labelOf(button)), event.stopImmediatePropagation(), event.preventDefault()), { capture: true });
  });
  const misses = [{ x: listen.x, y: listen.top - 9 }, { x: listen.x, y: listen.top - 4 }, { x: edit.left - 10, y: edit.y }, { x: close.x, y: close.top - 9 }, { x: close.right + 6, y: close.y }];
  for (const at of misses) await tap(page, at);
  const pressed = await page.evaluate(() => window.pressed.map((name) => name.split(' ')[0]));
  assert.deepEqual(pressed, ['Listen', 'Listen', 'Edit', 'Close', 'Close']);
  assert.ok(!(await isMoreOpen(page)), 'and More stays closed');
}

/** Code review, 30 Dec 2026: the panel's lower rows counted as its top, and so did what had come under the finger after the first of two presses. */
export async function onlyAPressOnTheTopItselfOpensMore(ctx) {
  const page = await openOwn(ctx, WITHOUT_MORE);
  const between = await page.evaluate(() => {
    const [previous, next] = ['previous', 'next'].map((id) => window.__e2e.popup().querySelector(`[data-panel-part="${id}"]`).getBoundingClientRect());
    return { x: (previous.right + next.left) / 2, y: (next.top + next.bottom) / 2 };
  });
  await tap(page, between);
  assert.ok(!(await isMoreOpen(page)), 'a press between the arrows opens nothing');
  const line = [...as('line', 'word'), ...as('name', 'definition')];
  const covered = await openOwn(ctx, { ...WITHOUT_MORE, line });
  const button = await covered.evaluate(() => (({ left, top, height }) => ({ x: left + 20, y: top + height / 2 }))(window.__e2e.popup().querySelector('[data-panel-part="definition"] button').getBoundingClientRect()));
  for (let press = 0; press < 2; press++) {
    await covered.touch('touchStart', [button]);
    await covered.touch('touchEnd', []);
    await wait(covered, 120);
  }
  await wait(covered, 500);
  assert.equal(await covered.evaluate(() => window.__e2e.popup().querySelector('[data-panel-part="definition"] button')), null, 'the definition is shown');
  assert.ok(!(await isMoreOpen(covered)), 'and the second of two quick presses opens nothing more');
}

/** On a busy computer the family and the forms came after the press on More, and moved what it had opened (30 Dec 2026). */
const whenFull = (page, texts = ['family', 'forms']) =>
  page.waitFor((ids) => ids.every((id) => document.querySelector(`.own-panel-info [data-panel-part="${id}"]`)?.offsetHeight > 0), { message: `${texts} on the panel` }, texts);
const whenMoreIsOpen = (page) => page.waitFor(() => document.querySelector('.own-panel-more') !== null, { message: 'More open' });

/** What is on its way is measured where it will stand. */
export async function whatMoreOpensIsMeasuredWhereItWillStand(ctx) {
  const more = { line: [], shown: ['times'], rows: [as('name', 'definitions'), as('name', 'lists')] };
  const page = await openOwn(ctx, { ...PANEL, shown: ['family', 'forms', 'sentence', 'history'], more }, { formTables: 'real', width: 402, height: 600, motion: true });
  await whenFull(page);
  const now = () =>
    page.evaluate(() => {
      const info = document.querySelector('.own-panel-info');
      return { below: info.parentElement.dataset.below, scrolled: info.scrollTop, end: info.scrollHeight - info.clientHeight };
    });
  const press = async (name) => {
    const { left, top, height } = named(await places(page), name);
    await tap(page, { x: left + 20, y: top + height / 2 });
    await wait(page, 700);
    return Math.abs(named(await places(page), name).top - top);
  };
  const tops = page.evaluate(
    () =>
      new Promise((resolve) => {
        const seen = [];
        const look = () => (seen.push(document.querySelector('.own-panel-info').scrollTop) < 60 ? requestAnimationFrame(look) : resolve(seen));
        look();
      }),
  );
  await press('More');
  const seen = await tops;
  await whenMoreIsOpen(page);
  // A text that arrives on the way makes the panel higher, and then it has less far to go.
  assert.ok(seen.find((top) => top > 0) < seen.at(-1) / 2 && new Set(seen).size > 4, `it scrolls there, and is not at the end first: ${seen}`);
  const opened = await now();
  assert.ok(opened.scrolled > 0, JSON.stringify(opened));
  assert.equal(opened.below, opened.end - opened.scrolled <= 6 ? 'nothing' : 'button', `whether there is more below is right when it has come to rest: ${JSON.stringify(opened)}`);
  // The texts under More can come once it is open, and then its last button is further down.
  await page.evaluate(() => void (document.querySelector('.own-panel-info').scrollTop = 9999));
  await wait(page, 200);
  assert.ok((await press('Add to a list')) <= 1, 'a button under More stays under the finger');
  const { top } = named(await places(page), 'Add to a list');
  await page.evaluate(() => void (document.querySelector('.own-panel-more').previousElementSibling.style.paddingBottom = '40px'));
  await wait(page, 300);
  assert.ok(Math.abs(named(await places(page), 'Add to a list').top - top) <= 1, 'also when a text above it gets longer');
}

/** On a slow phone More can be pressed before the family and the forms have arrived, and they pushed what it opened out of sight (30 Dec 2026). */
export async function whatMoreOpenedStaysInSightAsTextsArrive(ctx) {
  const more = { line: [], shown: ['definitions', 'times', 'note'], rows: [as('name', 'lists')] };
  const page = await openOwn(ctx, { ...PANEL, shown: ['family', 'forms', 'history'], more }, { formTables: 'real', width: 402, height: 560, motion: true });
  await whenFull(page);
  const { left, top, height } = named(await places(page), 'More');
  await tap(page, { x: left + 20, y: top + height / 2 });
  await whenMoreIsOpen(page);
  await wait(page, 700);
  const longer = (px) => page.evaluate((padding) => void (document.querySelector('.own-panel-info [data-panel-part="family"]').style.paddingBottom = `${padding}px`), px);
  const under = () => page.evaluate(() => ['.own-panel-more', '.own-panel-info'].map((one) => document.querySelector(one).getBoundingClientRect().top).reduce((opened, edge) => opened - edge));
  await longer(120);
  await wait(page, 700);
  const seen = await under();
  assert.ok(seen >= 0 && seen < 60, `what was opened is still seen from its beginning: ${seen}`);
  const isLeftAfter = async (what, does, px) => {
    const before = await under();
    await page.evaluate(does);
    await wait(page, 200);
    const read = await under();
    await longer(px);
    await wait(page, 700);
    assert.ok(Math.abs((await under()) - read - 40) <= 1, `the panel is left where it is once the reader has ${what}: ${[before, read, await under()]}`);
  };
  // As "Show all 41 forms" is, which makes the forms longer.
  await isLeftAfter('pressed something that is read', () => document.querySelector('.own-panel-info [data-panel-part="forms"]').click(), 160);
  await page.clickButton('More about this word', { within: '.hl-popup' });
  await wait(page, 700);
  await page.clickButton('More about this word', { within: '.hl-popup' });
  await wait(page, 700);
  const scroll = () => {
    const info = document.querySelector('.own-panel-info');
    info.dispatchEvent(new WheelEvent('wheel', { bubbles: true, deltaY: -30 }));
    info.scrollTop -= 30;
  };
  await isLeftAfter('scrolled', scroll, 200);
}

/** 30 Dec 2026, on an iPhone: "Show all 41 forms" was cut at its foot, and nothing showed that there was more. */
export async function whatIsCutAtTheFootIsSaidToGoOn(ctx) {
  const page = await openOwn(ctx, { ...PANEL, shown: ['family', 'forms'] }, { height: 852, formTables: 'real' });
  const said = (hidden) =>
    page.evaluate(async (px) => {
      const info = document.querySelector('.own-panel-info');
      info.style.maxHeight = `${info.scrollHeight - px}px`;
      await new Promise((resolve) => setTimeout(resolve, 100));
      const last = Math.max(...[...info.querySelectorAll('button, span')].map((one) => one.getBoundingClientRect().bottom));
      return { below: info.parentElement.dataset.below, isCut: last > info.getBoundingClientRect().bottom - 1 };
    }, hidden);
  for (const hidden of [6, 8, 10, 12, 20]) {
    const { below, isCut } = await said(hidden);
    assert.ok(below !== 'nothing' || !isCut, `${hidden} px are out of sight, and the last thing is cut`);
  }
}

/** 30 Dec 2026, on an iPhone: a panel with the parts of the word on it fell into two halves side by side, and the right one was cut off. */
export async function aFullPanelIsOneColumn(ctx) {
  const line = [...as('line', 'word', 'wordParts', 'definition'), ...as('icon', 'edit', 'close').map((one) => ({ ...one, side: 'end' }))];
  const rows = [as('name', 'levels'), as('icon', 'previous', 'next', 'ignore'), as('name', 'fix', 'lists'), as('name', 'vocabulary'), as('name', 'more')];
  const page = await openOwn(ctx, { ...PANEL, line, rows, shown: ['family', 'forms', 'sentence', 'history', 'note'] }, { formTables: 'real', width: 402, height: 667 });
  const assertOneColumn = async (when) => {
    // This word has no parts, so the row that says them is put there.
    await page.evaluate(() => document.querySelector('.word-panel-low-parts') ?? document.querySelector('.word-panel-low-line').insertAdjacentHTML('afterend', '<p class="word-panel-low-parts">habl + aba</p>'));
    await wait(page, 700);
    const [word, read] = await page.evaluate(() => ['.word-panel-low-line', '.own-panel-scrolls'].map((one) => document.querySelector(one).getBoundingClientRect().toJSON()));
    assert.ok(read.left === word.left && read.right <= 402 && read.top >= word.bottom, `${when}, what is read is under the word: ${JSON.stringify({ word, read })}`);
  };
  await assertOneColumn('while reading');
  await page.clickButton('Edit panel', { within: '.hl-popup' });
  await assertOneColumn('in Edit panel');
}

/** 30 Dec 2026, on an iPhone: in a full panel only the button changed its name, and what it had opened was out of sight. */
export async function whatMoreOpensIsSeenInAFullPanel(ctx) {
  const more = { line: [], shown: ['definitions', 'times', 'note'], rows: [as('name', 'lists')] };
  const full = { ...PANEL, shown: ['family', 'forms', 'sentence', 'history'], more };
  const page = await openOwn(ctx, full, { formTables: 'real', width: 402, height: 560 });
  await whenFull(page);
  const now = () =>
    page.evaluate(() => {
      const box = document.querySelector('.own-panel-info');
      return { box: box.getBoundingClientRect().toJSON(), scrolled: box.scrollTop, more: document.querySelector('.own-panel-more')?.getBoundingClientRect().toJSON() };
    });
  const press = async (name) => {
    const { left, top, height } = named(await places(page), name);
    await tap(page, { x: left + 20, y: top + height / 2 });
    return Math.abs(named(await places(page), name).top - top);
  };
  await page.evaluate(() => void (document.querySelector('.own-panel-info').scrollTop = 40));
  await wait(page, 200);
  const before = await now();
  assert.ok((await press('More')) <= 1, 'the button stays under the finger');
  await whenMoreIsOpen(page);
  const { box, more: opened } = await now();
  assert.ok(opened.top >= box.top && opened.top < box.top + 60, `it is seen from its beginning: ${JSON.stringify({ box, opened })}`);
  await page.evaluate(() => void (document.querySelector('.own-panel-info').scrollTop = 9999));
  await wait(page, 200);
  for (const what of ['opened', 'closed']) assert.ok((await press('Add to a list')) <= 1, `a button under More stays under the finger when something is ${what} above it`);
  await press('More');
  assert.equal((await now()).scrolled, before.scrolled, 'and the panel goes back to where it was read');
  const byTheLine = await openOwn(ctx, { ...full, ...WITHOUT_MORE, shown: full.shown, more }, { formTables: 'real', width: 402, height: 560 });
  await whenFull(byTheLine);
  await tap(byTheLine, (await topOf(byTheLine)).word);
  await whenMoreIsOpen(byTheLine);
  const seen = await byTheLine.evaluate(() => ['.own-panel-info', '.own-panel-more'].map((one) => document.querySelector(one).getBoundingClientRect().top));
  assert.ok(seen[1] >= seen[0] && seen[1] < seen[0] + 60, `so it is with a press on the word's line: ${seen}`);
}
