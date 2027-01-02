/**
 * On the reader's own word panel everything stands level and in the middle of its button, what belongs to the word keeps
 * its place whatever the definition is, and the panel moves to a new height in one go (Ane, 29 Dec 2026: "poorly aligned
 * elements", "also inside the buttons", "make sure everything works smoothly doesn't jump").
 */
import assert from 'node:assert/strict';
import { openCasa } from './low-sheet.e2e.mjs';

export const knownDefects = {};
export const timeouts = { whateverTheDefinitionIsEverythingStaysWhereTheReaderPutIt: 180_000, everythingOnTheWordsLineIsLevel: 90_000 };

const as = (look, ...ids) => ids.map((id) => ({ id, look }));
const atEnd = (...ids) => ids.map((id) => ({ id, look: 'icon', side: 'end' }));
const FOOT = [as('name', 'levels'), as('icon', 'previous', 'next', 'ignore')];
const NOTHING_MORE = { line: [], shown: [], rows: [] };
const panelWith = (line, rows = [], more = NOTHING_MORE) => ({ letters: 1, line, shown: [], rows: [...rows, ...FOOT], more });
const stored = (panel) => `localStorage.setItem('hilight-word-panel', ${JSON.stringify(JSON.stringify({ all: { now: panel } }))})`;

const wait = (page, ms) => page.evaluate((t) => new Promise((resolve) => setTimeout(resolve, t)), ms);
const SETTLED_MS = 400;

const middle = ({ left, right }) => (left + right) / 2;

const boxes = (page) =>
  page.evaluate(() => {
    const popup = document.querySelector('.hl-popup');
    const box = (element) => {
      const { left, right, top, bottom, height } = element.getBoundingClientRect();
      return { left, right, top, bottom, height, middle: (top + bottom) / 2 };
    };
    const parts = [...popup.querySelectorAll('[data-panel-part]')].map((frame) => [frame.dataset.panelPart, frame.classList.contains('own-line-part') ? frame.firstElementChild : frame]);
    return { ...Object.fromEntries(parts.filter(([, element]) => element).map(([id, element]) => [id, box(element)])), panel: box(popup), foot: box(popup.querySelector('.word-panel-controls-low')) };
  });

const near = (a, b, what, most = 0.6) => assert.ok(Math.abs(a - b) <= most, `${what}: ${a} and ${b}`);

const DEFINITIONS = {
  'beside the word': 'show',
  'on one line of its own': 'go on foot, to walk to a place, to travel',
  'on two lines': 'show, to display, to let somebody see something they had not seen',
  'on three lines': 'show, to display, to let somebody see something that they had not seen before; to demonstrate how a thing is done, step by step',
};

/** The reader looks up "mostraba", a form of "mostrar". */
async function openMostraba(ctx, panel, settings = {}) {
  const page = await ctx.newPage({ width: 393, height: 852, ...settings });
  await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: stored(panel) });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await page.goToChapter('La montaña', { message: 'chapter three' });
  const word = await page.wordRect('mostraba', 0, { scroll: true });
  await page.longPress(word.x, word.y);
  await page.waitFor(() => document.querySelector('.hl-popup .word-panel-low-word') && !document.querySelector('.hl-popup .hl-wait-words'), { message: 'the word and its definition' });
  await wait(page, SETTLED_MS);
  return page;
}

const REST = { ...NOTHING_MORE, rows: [as('name', 'fix')] };
const FORM = as('line', 'dictionaryForm');
/** Where a reader can have the dictionary form, with the definition behind its button. */
const PLACES = {
  'under the word': panelWith([...as('line', 'word'), ...as('icon', 'listen', 'definition'), { ...FORM[0], side: 'under' }, ...atEnd('times', 'more')], [], REST),
  'between the word and Listen': panelWith([...as('line', 'word'), ...FORM, ...as('icon', 'listen', 'definition'), ...atEnd('more')], [], REST),
  'at the right edge': panelWith([...as('line', 'word'), ...as('icon', 'listen', 'definition'), { ...FORM[0], side: 'end' }, ...atEnd('more')], [], REST),
  'in a row of its own': panelWith([...as('line', 'word'), ...as('icon', 'listen', 'definition'), ...atEnd('times', 'more')], [as('full', 'dictionaryForm')], REST),
};

/** Ane, 30 Dec 2026: "the dictionary form should go where the user places it, not something predecided by you". */
export async function whateverTheDefinitionIsEverythingStaysWhereTheReaderPutIt(ctx) {
  const entry = ctx.fixtures.definitions.mostrar;
  try {
    for (const [length, text] of Object.entries(DEFINITIONS)) {
      ctx.fixtures.definitions.mostrar = { es: [{ partOfSpeech: 'Verb', language: 'Spanish', definitions: [{ definition: `to ${text}` }] }] };
      for (const [where, panel] of Object.entries(PLACES)) {
        const what = `the form ${where}, the definition ${length}`;
        const page = await openMostraba(ctx, panel);
        const hidden = await boxes(page);
        await page.click(middle(hidden.definition), hidden.definition.middle);
        await wait(page, SETTLED_MS);
        const shown = await boxes(page);
        const onLine = where !== 'in a row of its own';
        for (const id of ['word', 'listen', 'more', ...(onLine ? ['dictionaryForm'] : [])]) {
          near(shown[id].left, hidden[id].left, `${what}: ${id} stays where it was across`);
          near(shown[id].top - shown.panel.top, hidden[id].top - hidden.panel.top, `${what}: ${id} stays where it was on the panel`);
        }
        if (!onLine) near(shown.foot.top - shown.dictionaryForm.top, hidden.foot.top - hidden.dictionaryForm.top, `${what}: the row stays where it was`);
        for (const id of ['listen', 'times']) if (shown[id]) near(shown[id].middle, shown.more.middle, `${what}: ${id} is level with ⋯`);
        const isBeside = shown.definition.top < shown.word.bottom - 4;
        if (isBeside) near(shown.panel.top, hidden.panel.top, `${what}: nothing moves for a definition that fits beside the word`);
        else {
          near(shown.definition.left, shown.word.left, `${what}: it starts where the word does`);
          const below = onLine ? shown.foot.top : shown.dictionaryForm.top;
          assert.ok(below - shown.definition.bottom >= 12, `${what}: there is room under it (${below - shown.definition.bottom} px)`);
        }
        await page.close();
      }
    }
  } finally {
    ctx.fixtures.definitions.mostrar = entry;
  }
}

const HOLD_MS = 420;

/** The reader holds the part and moves it to a point, and sees a line there. Returns the line, and where everything is once it is let go. */
async function drag(page, id, to) {
  const from = (await boxes(page))[id];
  const start = { x: middle(from), y: from.middle };
  await page.touch('touchStart', [start]);
  await wait(page, HOLD_MS);
  const steps = 12;
  await page.moveFinger(Array.from({ length: steps }, (_, n) => ({ x: start.x + ((to.x - start.x) * (n + 1)) / steps, y: start.y + ((to.y - start.y) * (n + 1)) / steps })));
  await wait(page, 100);
  const line = await page.evaluate(() => {
    const box = document.querySelector('.own-place-line')?.getBoundingClientRect();
    return box ? { x: (box.left + box.right) / 2, y: (box.top + box.bottom) / 2, isUpright: box.height > box.width } : null;
  });
  await page.touch('touchEnd', []);
  await wait(page, SETTLED_MS);
  return { line, now: await boxes(page) };
}

export async function theDictionaryFormGoesWhereTheReaderDropsIt(ctx) {
  const panel = panelWith([...as('line', 'word'), ...as('icon', 'listen'), ...as('line', 'definition'), ...atEnd('more')], [[...as('both', 'edit'), ...as('icon', 'fix')], as('full', 'dictionaryForm')]);
  const page = await openMostraba(ctx, panel);
  await page.clickButton('Edit panel', { within: '.hl-popup' });
  await wait(page, 1300);
  const at = await boxes(page);

  const under = await drag(page, 'dictionaryForm', { x: middle(at.word), y: at.word.bottom + 6 });
  assert.ok(under.line && !under.line.isUpright, 'a level line under the word');
  near(under.now.dictionaryForm.left, under.now.word.left, 'it stands under the word');
  near(under.now.dictionaryForm.top, under.now.word.bottom, 'right under it', 2);

  const between = await drag(page, 'dictionaryForm', { x: (under.now.word.right + under.now.listen.left) / 2, y: under.now.word.middle });
  assert.ok(between.line?.isUpright, 'an upright line between the word and Listen');
  assert.ok(between.now.dictionaryForm.left > between.now.word.right && between.now.dictionaryForm.right < between.now.listen.left, 'it stands between them');

  const atEdge = await drag(page, 'dictionaryForm', { x: between.now.more.left - 6, y: between.now.word.middle });
  assert.ok(atEdge.line?.isUpright, 'an upright line before ⋯');
  near(atEdge.now.dictionaryForm.right, atEdge.now.more.left, 'it stands right before ⋯', 12);
  near(atEdge.now.more.left, at.more.left, '⋯ has not moved');
}

/** Each button on the screen with an icon: how far the middle of its icon, or of its icon and name, is from the middle of the button. */
const offCentre = (page, within) =>
  page.evaluate((within) => {
    const drawn = (svg) => {
      const all = [...svg.querySelectorAll('path, circle, rect, line, polyline, polygon, ellipse')].map((one) => one.getBoundingClientRect());
      return { left: Math.min(...all.map((r) => r.left)), right: Math.max(...all.map((r) => r.right)), top: Math.min(...all.map((r) => r.top)), bottom: Math.max(...all.map((r) => r.bottom)) };
    };
    return [...document.querySelectorAll(`${within} button`)].flatMap((button) => {
      const icons = [...button.querySelectorAll('svg')].filter((svg) => svg.getClientRects().length > 0);
      if (icons.length === 0) return [];
      const box = button.getBoundingClientRect();
      const [frame, ink] = [icons[0].getBoundingClientRect(), drawn(icons[0])];
      const isAlone = icons.length === 1 && button.textContent.trim() === '';
      return [
        {
          name: button.getAttribute('aria-label') ?? button.textContent.trim(),
          isAlone,
          across: isAlone ? (frame.left + frame.right - box.left - box.right) / 2 : 0,
          down: (frame.top + frame.bottom - box.top - box.bottom) / 2,
          inkAcross: isAlone ? (ink.left + ink.right - box.left - box.right) / 2 : 0,
          inkDown: (ink.top + ink.bottom - box.top - box.bottom) / 2,
        },
      ];
    });
  }, within);

async function assertCentred(page, within, where) {
  const all = await offCentre(page, within);
  for (const { name, across, down } of all) assert.ok(Math.abs(across) <= 1 && Math.abs(down) <= 1, `${where}: the icon of "${name}" is in the middle of its button (${across.toFixed(1)} px across, ${down.toFixed(1)} px down)`);
  return all.length;
}

const FOR_A_ROW = ['more', 'sentence', 'definitions', 'forms', 'family', 'history', 'note', 'inPhrase', 'lists', 'vocabulary', 'fix', 'edit', 'listen', 'close', 'definition', 'times'];
const FOR_THE_LINE = ['listen', 'definition', 'times', 'more', 'close', 'edit', 'vocabulary', 'fix', 'lists', 'ignore', 'note'];
const inTwos = (ids) => ids.flatMap((_, i) => (i % 2 ? [] : [ids.slice(i, i + 2)]));

export async function everyIconIsInTheMiddleOfItsButton(ctx) {
  for (const look of ['icon', 'both']) {
    const page = await openMostraba(ctx, panelWith(as('line', 'word'), inTwos(FOR_A_ROW).map((ids) => as(look, ...ids))));
    assert.ok((await assertCentred(page, '.hl-popup', `rows of buttons, ${look}`)) >= FOR_A_ROW.length, 'the buttons are on the panel');
    await page.close();
  }
}

export async function everythingOnTheWordsLineIsLevel(ctx) {
  for (const ids of inTwos(FOR_THE_LINE)) {
    const page = await openMostraba(ctx, panelWith([...as('line', 'word'), ...as('icon', ids[0]), ...atEnd(...ids.slice(1))]));
    // The times in the book come once its words are counted.
    await page.waitFor((all) => all.every((id) => document.querySelector(`.hl-popup [data-panel-part="${id}"]`)), { message: `${ids.join(' and ')} on the panel` }, ids);
    await assertCentred(page, '.word-panel-low-line', 'the word’s line');
    const now = await boxes(page);
    for (const id of ids) near(now[id].middle, now.word.middle, `${id} is level with the word`, 1);
    await page.close();
  }
}

export async function iconsInTheEditorAreInTheMiddleOfTheirButtons(ctx) {
  const page = await openCasa(ctx, { width: 393, height: 852, setup: stored(panelWith([...as('line', 'word', 'definition'), ...atEnd('more')], [as('both', 'edit'), as('name', 'fix', 'lists')])) });
  await page.clickButton('Edit panel', { within: '.hl-popup' });
  await wait(page, 1300);
  await assertCentred(page, '.edit-panel-bar', 'the bar');
  await page.clickButton('Add', { within: '.edit-panel-bar' });
  await wait(page, SETTLED_MS);
  await assertCentred(page, '.hl-popup', 'what can be added');
  await page.clickButton('Back', { within: '.edit-panel-bar' });
  await wait(page, SETTLED_MS);
  for (const id of ['definition', 'fix', 'lists', 'more']) {
    const { [id]: part } = await boxes(page);
    await page.click((part.left + part.right) / 2, part.middle);
    await wait(page, SETTLED_MS);
    await assertCentred(page, '.part-settings', `the settings of ${id}`);
    await page.click((part.left + part.right) / 2, (await boxes(page))[id].middle);
    await wait(page, SETTLED_MS);
  }
}

/** px that the panel may go back at the end of a movement. */
const BACK = 0.5;

/** The panel's top edge in every picture from the press until it rests. */
async function topWhile(page, action) {
  await page.evaluate(() => {
    window.__tops = [];
    // After each picture is drawn: before that, the panel may not have been measured.
    const drawn = new MessageChannel();
    const tops = window.__tops;
    const look = () => window.__tops === tops && requestAnimationFrame(() => drawn.port2.postMessage(null));
    drawn.port1.onmessage = () => {
      const popup = document.querySelector('.hl-popup');
      if (popup) {
        // Outside the editor only the panel's paper moves (use-top-edge.ts).
        const paper = popup.dataset.edgeMoves === undefined ? 'none' : getComputedStyle(popup, '::before').transform;
        tops.push([document.timeline.currentTime, popup.getBoundingClientRect().top + (paper === 'none' ? 0 : new DOMMatrix(paper).m42)]);
      }
      look();
    };
    look();
  });
  await action();
  await wait(page, 700);
  return page.evaluate(() => {
    const tops = window.__tops;
    window.__tops = null;
    return tops;
  });
}

/** A long pause between two pictures explains a long step, so a step is held against its own time. */
const MOST_PX_PER_MS = 4;

function assertOneMovement(tops, what) {
  const [from, to] = [tops[0][1], tops.at(-1)[1]];
  const way = Math.sign(to - from);
  assert.ok(Math.abs(to - from) > 8, `${what}: the panel gets another height (${from} to ${to})`);
  tops.slice(1).forEach(([time, top], i) => {
    const [before, was] = tops[i];
    assert.ok((top - was) * way >= -BACK, `${what}: the panel only goes one way (${tops.map(([, y]) => Math.round(y)).join(' ')})`);
    assert.ok(Math.abs(top - was) <= Math.max(8, (time - before) * MOST_PX_PER_MS), `${what}: no jump (${was} to ${top} in ${time - before} ms)`);
  });
}

export async function thePanelGoesToANewHeightInOneMovement(ctx) {
  const line = [...as('line', 'word'), ...as('icon', 'listen'), ...as('line', 'definition'), ...atEnd('times', 'more')];
  const buttons = [...as('both', 'edit'), ...as('icon', 'fix')];
  const read = [as('full', 'family'), as('full', 'sentence'), as('full', 'history')];
  const PANELS = { 'little on the panel': panelWith(line, [buttons]), 'much under More': panelWith(line, [], { ...NOTHING_MORE, rows: [buttons, ...read] }) };
  for (const [which, panel] of Object.entries(PANELS)) {
    const page = await openCasa(ctx, { width: 393, height: 852, motion: true, setup: stored(panel) });
    await wait(page, 700);
    if (which === 'much under More') assertOneMovement(await topWhile(page, () => page.clickButton('More about this word', { within: '.hl-popup' })), 'More');
    const press = async (name, within) => topWhile(page, () => page.clickButton(name, { within }));
    assertOneMovement(await press('Edit panel', '.hl-popup'), `${which}: Edit panel`);
    await wait(page, 1000);
    const { definition } = await boxes(page);
    assertOneMovement(await topWhile(page, () => page.click(definition.left + 20, definition.middle)), `${which}: opening the settings`);
    assertOneMovement(await press('Back', '.edit-panel-bar'), `${which}: Back`);
    assertOneMovement(await press('Done', '.edit-panel-bar'), `${which}: Done`);
    await page.close();
  }
}
