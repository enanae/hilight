/**
 * The reader edits the word panel by dragging what is on it (Ane, 28 Dec 2026: "the holding on the panel works well on
 * phone. let's use it"). Two promises are checked: what the reader is shown while dragging is what happens (29 Dec: "all this
 * breaks user trust"), and a finger that scrolls or presses moves nothing by accident.
 */
import assert from 'node:assert/strict';
import { openCasa } from './low-sheet.e2e.mjs';

export const knownDefects = {};
export const timeouts = { aThingStandsWhereItWasShown: 180_000, everyChoiceStaysUnderTheFingerAndIsSeenOnThePanel: 180_000 };

const LAPTOP = { width: 1280, height: 800, mobile: false };
const HOLD_MS = 620;
/** What is pressed all the time takes longer to come loose. */
const HOLD_OF_LEVELS_MS = 1000;
/** Until everything has come to rest after a change. */
const SETTLED_MS = 350;

const as = (look, ...ids) => ids.map((id) => ({ id, look }));

const PANEL = {
  letters: 1,
  line: [...as('line', 'word', 'definition', 'article'), { id: 'dictionaryForm', look: 'line', side: 'under' }, { id: 'edit', look: 'icon', side: 'end' }, { id: 'listen', look: 'icon', side: 'end' }],
  shown: ['definitions'],
  rows: [as('name', 'sentence', 'more'), as('name', 'levels'), [...as('icon', 'previous', 'next'), ...as('name', 'ignore', 'close')]],
  more: { line: [], shown: ['times'], rows: [as('name', 'lists', 'fix')] },
};

const wait = (page, ms) => page.evaluate((t) => new Promise((resolve) => setTimeout(resolve, t)), ms);

async function openPanel(ctx, settings = {}, panel = PANEL) {
  const page = await openCasa(ctx, { ...settings, setup: `localStorage.setItem('hilight-word-panel', ${JSON.stringify(JSON.stringify({ all: { now: panel } }))})` });
  // The family and the sentence in English come up to some seconds after the definition, and move what is around them: "Edit
  // panel" from under a press, and a part just added out of sight (merge line, 30 Dec 2026).
  if (settings.formTables === 'real') await page.waitFor(() => !/Word family$|Downloading the translation/m.test([...document.querySelectorAll('.hl-popup :is([data-panel-part="family"], [data-panel-part="sentence"])')].map((one) => one.textContent).join('\n')), { message: 'the word family and the sentence in English, or that it did not come', timeout: 30_000 });
  await wait(page, SETTLED_MS);
  return page;
}

async function edit(page) {
  await page.clickButton('Edit panel', { within: '.hl-popup' });
  await page.waitFor(() => document.querySelector('.edit-panel-bar') !== null, { message: 'the bar with Undo and Done' });
  // The tilting that shows what can be moved is over.
  await wait(page, 1300);
}

/** Where each part of the panel is, with its middle. */
const parts = (page) =>
  page.evaluate(() => {
    const elementsOf = (frame) => (frame.classList.contains('own-line-part') ? [...frame.children] : [frame]);
    return Object.fromEntries(
      [...document.querySelectorAll('.hl-popup [data-panel-part]')].flatMap((frame) => {
        const boxes = elementsOf(frame).map((one) => one.getBoundingClientRect()).filter(({ width }) => width > 0);
        if (boxes.length === 0) return [];
        const [left, top] = [Math.min(...boxes.map((one) => one.left)), Math.min(...boxes.map((one) => one.top))];
        const [right, bottom] = [Math.max(...boxes.map((one) => one.right)), Math.max(...boxes.map((one) => one.bottom))];
        return [[frame.dataset.panelPart, { left, right, top, bottom, x: (left + right) / 2, y: (top + bottom) / 2 }]];
      }),
    );
  });

const rowOf = (all, id) =>
  Object.keys(all)
    .filter((other) => all[other].top < all[id].y && all[other].bottom > all[id].y)
    .sort((a, b) => all[a].left - all[b].left);

const stored = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('hilight-word-panel')).all.now);
const isEdited = (page) => page.evaluate(() => document.querySelector('.edit-panel-bar') !== null);
const isDragging = (page) => page.evaluate(() => document.querySelector('.own-held') !== null);

/** What is shown at this moment: a line where the thing goes, that there is no room, or neither. */
const shown = (page) =>
  page.evaluate(() => {
    const said = document.querySelector('.own-above-thumb');
    if (said?.matches('.own-above-thumb-noRoom')) return 'no room';
    if (!document.querySelector('.own-place-line')) return 'nothing';
    return document.querySelector('.own-place-line-upright') ? 'beside' : 'row';
  });

const steps = (from, to, count = 6) => Array.from({ length: count + 1 }, (_, i) => ({ x: from.x + ((to.x - from.x) * i) / count, y: from.y + ((to.y - from.y) * i) / count }));

export async function aThingThatWasHeldIsDraggedWhileReading(ctx) {
  const page = await openPanel(ctx);
  const before = await parts(page);
  const [from, to] = [before.ignore, { x: before.sentence.left + 6, y: before.sentence.y }];
  await page.touch('touchStart', [from]);
  await wait(page, HOLD_MS);
  await page.moveFinger(steps(from, to).slice(1));
  assert.equal(await shown(page), 'beside', 'a line shows where it goes');
  await page.touch('touchEnd', []);
  await wait(page, SETTLED_MS);
  const now = await parts(page);
  assert.deepEqual(rowOf(now, 'ignore'), ['ignore', 'sentence', 'more'], 'it stands where the line was');
  assert.ok(await isEdited(page), 'the reader sees Undo and Done');
  await page.clickButton('Undo', { within: '.edit-panel-bar' });
  await wait(page, SETTLED_MS);
  assert.deepEqual(await stored(page), PANEL, 'Undo gives back the panel as it was');
  await page.clickButton('Done', { within: '.edit-panel-bar' });
  await page.waitFor(() => window.__e2e.popup() && !document.querySelector('.edit-panel-bar'), { message: 'the panel as when reading' });
}

/** A finger that slips a little before it rests had begun to pull the panel down, which then stayed there (code review, 29 Dec 2026). */
export async function aFingerThatSlipsBeforeItRestsLeavesThePanelInPlace(ctx) {
  const page = await openPanel(ctx);
  const { definition } = await parts(page);
  const place = () => page.evaluate(() => (({ top, bottom }) => [Math.round(top), Math.round(bottom), window.__e2e.popup().style.height])(window.__e2e.popup().getBoundingClientRect()));
  const before = await place();
  const at = { x: definition.x, y: definition.y };
  await page.touch('touchStart', [at]);
  await page.touch('touchMove', [{ x: at.x, y: at.y + 7 }]);
  await wait(page, HOLD_MS);
  // Away, and back to where it was.
  for (const to of [...steps({ x: at.x, y: at.y + 7 }, { x: at.x + 60, y: at.y + 40 }), at]) await page.touch('touchMove', [to]);
  await page.touch('touchEnd', []);
  await wait(page, 600);
  if (await isEdited(page)) await page.clickButton('Done', { within: '.edit-panel-bar' });
  await wait(page, 600);
  assert.deepEqual(await place(), before);
}

/** The levels have a slide of their own: a finger that moves from level to level picks the one it is let go on (29 Dec 2026). */
export async function draggingTheLevelsPicksNoLevel(ctx) {
  const page = await openPanel(ctx);
  const { levels } = await parts(page);
  const chosen = () => page.evaluate(() => document.querySelector('.hl-popup .level-band [aria-pressed="true"]').getAttribute('aria-label'));
  const before = await chosen();
  await page.touch('touchStart', [{ x: levels.x, y: levels.y }]);
  await wait(page, HOLD_OF_LEVELS_MS);
  for (const at of steps({ x: levels.x, y: levels.y }, { x: levels.right - 30, y: levels.top - 30 })) await page.touch('touchMove', [at]);
  assert.ok(await isDragging(page));
  await page.touch('touchEnd', []);
  await wait(page, SETTLED_MS);
  assert.ok(await isEdited(page));
  assert.equal(await page.evaluate(() => document.querySelector('.part-settings')), null, 'nor does it open the settings');
  assert.equal(await chosen(), before);
}

export async function aFingerThatMovesAtOnceDragsNothingWhileReading(ctx) {
  const page = await openPanel(ctx);
  const { ignore, more } = await parts(page);
  await page.touch('touchStart', [ignore]);
  await page.moveFinger(steps(ignore, more).slice(1));
  assert.equal(await isDragging(page), false, 'nothing came loose');
  await page.touch('touchEnd', []);
  await wait(page, SETTLED_MS);
  assert.deepEqual(await stored(page), PANEL);
  assert.equal(await isEdited(page), false);
}

export async function aThingStandsWhereItWasShown(ctx) {
  const page = await openPanel(ctx);
  await edit(page);
  const before = await parts(page);
  const [left, right] = [12, 363];
  for (const id of ['ignore', 'listen', 'levels', 'definitions']) {
    for (const over of ['word', 'definitions', 'sentence', 'levels', 'next']) {
      for (const x of [left, (left + right) / 2, right]) {
        const to = { x, y: before[over].y };
        await page.touch('touchStart', [before[id]]);
        await page.moveFinger(steps(before[id], to, 3).slice(1));
        const promise = await shown(page);
        await page.touch('touchEnd', []);
        await wait(page, SETTLED_MS);
        const what = `${id} let go over ${over} at ${x}`;
        const isMoved = JSON.stringify(await stored(page)) !== JSON.stringify(PANEL);
        assert.equal(isMoved, promise === 'beside' || promise === 'row', `${what}: ${promise} was shown`);
        if (!isMoved) continue;
        const now = await parts(page);
        if (promise === 'row') assert.deepEqual(rowOf(now, id), [id], `${what}: a row of its own`);
        else assert.notDeepEqual(rowOf(now, id), rowOf(before, id), `${what}: beside others`);
        await page.clickButton('Undo', { within: '.edit-panel-bar' });
        await wait(page, SETTLED_MS);
      }
    }
  }
}

export async function aPressWhileEditingDoesNotDoWhatTheButtonDoes(ctx) {
  const page = await openPanel(ctx);
  await edit(page);
  const word = () => page.evaluate(() => window.__e2e.popup().querySelector('.word-panel-low-word').textContent);
  const { next, ignore, close, learning = null } = await parts(page);
  assert.equal(learning, null);
  for (const { x, y } of [next, ignore, close]) await page.click(x, y);
  await wait(page, SETTLED_MS);
  assert.equal(await word(), 'casa', 'the same word, not ignored, and the panel is open');
  assert.ok(await isEdited(page));
  await pressPart(page, 'more');
  await press(page, 'Change what is under this button');
  assert.ok(await page.evaluate(() => document.querySelector('.own-panel-more') !== null), 'what is under More, which can be arranged too');
}

/** The name above the open settings; null while none are open. */
const settingsOf = (page) => page.evaluate(() => document.querySelector('.part-settings:not(.own-leaves *) h2')?.textContent ?? null);

async function pressPart(page, id) {
  const { x, y } = (await parts(page))[id];
  await page.click(x, y);
  await wait(page, SETTLED_MS);
}

/** Presses a button of the settings or the open card by the start of its name, and returns how far it has then moved, in px. */
async function press(page, name) {
  const where = () =>
    page.evaluate((start) => {
      const all = [...document.querySelectorAll('.part-settings:not(.own-leaves *) button, .edit-panel-choices button')].filter((one) => !one.closest('[inert]'));
      const box = all.find((one) => (one.ariaLabel ?? one.textContent.trim()).startsWith(start))?.getBoundingClientRect();
      return box ? { x: box.left + box.width / 2, y: box.top + box.height / 2 } : null;
    }, name);
  const before = await where();
  assert.ok(before, `a button "${name}"`);
  await page.click(before.x, before.y);
  await wait(page, SETTLED_MS);
  const after = await where();
  return after && Math.hypot(after.x - before.x, after.y - before.y);
}

export async function aPressOpensTheSettingsAndOneBesideThemClosesThem(ctx) {
  const page = await openPanel(ctx);
  await edit(page);
  const undo = () => page.evaluate(() => document.querySelector('.edit-panel-undo').getBoundingClientRect().top);
  const [undoAt, before] = [await undo(), await parts(page)];
  await pressPart(page, 'sentence');
  assert.equal(await settingsOf(page), 'Sentence in English');
  const open = await parts(page);
  await pressPart(page, 'close');
  assert.equal(await settingsOf(page), 'Close', 'the settings of the next one stand in their place');
  assert.deepEqual(await parts(page), open, 'and nothing on the panel has moved');
  assert.equal(await undo(), undoAt, 'the bar stays where it was');
  await page.click(200, 60);
  await wait(page, SETTLED_MS);
  assert.equal(await settingsOf(page), null, 'a press on the story closes them');
  assert.ok(await isEdited(page), 'and only them');
  assert.deepEqual(await parts(page), before);
  await pressPart(page, 'ignore');
  await page.clickButton('Back', { within: '.edit-panel-bar' });
  await wait(page, SETTLED_MS);
  assert.equal(await settingsOf(page), null);
  assert.deepEqual(await stored(page), PANEL, 'nothing was changed');
}

const lookOn = (panel, id) => [panel, panel.more ?? { line: [], shown: [], rows: [] }].flatMap(({ line, shown, rows }) => [...line, ...rows.flat(), ...shown.map((one) => ({ id: one, look: 'full' }))]).find((one) => one.id === id)?.look;

export async function everyChoiceStaysUnderTheFingerAndIsSeenOnThePanel(ctx) {
  for (const size of [{}, LAPTOP]) {
    const page = await openPanel(ctx, size);
    await edit(page);
    for (const id of Object.keys(await parts(page)).filter((one) => one !== 'word' && one !== 'times')) {
      await pressPart(page, id);
      const choices = await page.evaluate(() => [...document.querySelectorAll('.part-settings .part-look, .part-where > button')].map((one) => ({ name: one.ariaLabel ?? one.textContent.trim(), look: /part-look-(\w+)/.exec(one.className.replace('part-look ', ''))?.[1] ?? null })));
      assert.ok(choices.length >= 2, `${id} has choices`);
      for (const { name, look } of choices) {
        const moved = await press(page, name);
        assert.ok(moved !== null && moved <= 1, `${id}, ${name}: still under the finger, moved ${moved}`);
        const now = await stored(page).catch(() => null);
        if (look) assert.equal(lookOn(now, id), look, `${id} has the look that was pressed`);
        else assert.equal(lookOn(now.more, id) !== undefined, name.startsWith('Only under'), `${id}: ${name}`);
      }
      if (choices.some(({ name }) => name === 'On the panel')) await press(page, 'On the panel');
    }
    await page.close?.();
  }
}

export async function whatIsRemovedCanBePutBack(ctx) {
  const page = await openPanel(ctx);
  await edit(page);
  await pressPart(page, 'ignore');
  await press(page, 'Remove');
  assert.equal((await parts(page)).ignore, undefined, 'it is gone from the panel');
  assert.equal(await settingsOf(page), 'Ignore word', 'and its settings are still there');
  await press(page, 'Put it back');
  assert.deepEqual(await stored(page), PANEL, 'it stands where it stood');
  await press(page, 'Remove');
  await page.clickButton('Undo', { within: '.edit-panel-bar' });
  await wait(page, SETTLED_MS);
  assert.ok((await parts(page)).ignore, 'Undo gives it back too');
}

export async function settingsAreThoseOfWhatWasDraggedLast(ctx) {
  const page = await openPanel(ctx);
  await edit(page);
  await pressPart(page, 'close');
  const { ignore, sentence } = await parts(page);
  await page.touch('touchStart', [ignore]);
  await page.moveFinger(steps(ignore, { x: sentence.left + 6, y: sentence.y }).slice(1));
  assert.equal(await settingsOf(page), 'Close', 'nothing changes while it is held');
  await page.touch('touchEnd', []);
  await wait(page, SETTLED_MS);
  assert.deepEqual(rowOf(await parts(page), 'ignore'), ['ignore', 'sentence', 'more']);
  assert.equal(await settingsOf(page), 'Ignore word');
}

/** An outline that touches a line or what stands beside it looks careless (Ane, 29 Dec 2026: "lines overshoot the boundaries of the button"). */
export async function theOutlineOfTheChosenOneTouchesNothingElse(ctx) {
  for (const size of [{}, LAPTOP]) {
    const page = await openPanel(ctx, size);
    await edit(page);
    for (const id of Object.keys(await parts(page)).filter((one) => one !== 'word')) {
      await pressPart(page, id);
      const outline = await page.evaluate(() => {
        const frame = document.querySelector('.hl-popup [data-panel-chosen]');
        const element = frame.classList.contains('own-line-part') ? frame.firstElementChild : frame;
        const [box, style, drawn] = [element.getBoundingClientRect(), getComputedStyle(element), getComputedStyle(element, '::after')];
        const out = (side) => (style.outlineStyle === 'none' ? -parseFloat(drawn[side]) : parseFloat(style.outlineOffset) + parseFloat(style.outlineWidth));
        return { left: box.left - out('left'), right: box.right + out('right'), top: box.top - out('top'), bottom: box.bottom + out('bottom') };
      });
      assert.ok(outline.left >= 0, `${id}: the outline is on the screen`);
      for (const [other, box] of Object.entries(await parts(page))) {
        const isApart = other === id || box.left >= outline.right || box.right <= outline.left || box.top >= outline.bottom || box.bottom <= outline.top;
        assert.ok(isApart, `the outline of ${id} does not touch ${other}`);
      }
      if (id !== 'definition') continue;
      const text = await page.evaluate(() => {
        const range = document.createRange();
        range.selectNodeContents(document.querySelector('.hl-popup [data-panel-chosen]'));
        return range.getBoundingClientRect().left;
      });
      assert.ok(text - outline.left >= 2 + 3, `3 px and more between the frame's line and the definition: ${text - outline.left - 2}`);
    }
  }
}

/** 30 Dec 2026, on an iPhone: the definition got larger from its middle when it came loose, and its first letter was cut off at the panel's edge. */
export async function theHeldDefinitionKeepsItsFirstLetter(ctx) {
  const page = await openPanel(ctx, { formTables: 'real' }, LONG_PANEL);
  await edit(page);
  const { definition } = await parts(page);
  await page.touch('touchStart', [definition]);
  await page.waitFor(() => document.querySelector('.own-loose') !== null, { message: 'the definition is loose' });
  await wait(page, SETTLED_MS);
  const left = await page.evaluate(() => document.querySelector('.own-loose').getBoundingClientRect().left);
  await page.touch('touchEnd', []);
  assert.ok(Math.abs(left - definition.left) < 0.5, `the text begins where it did: ${left}, ${definition.left}`);
}

/** 30 Dec 2026, on an iPhone: the texts beside the place were drawn over what fell into it. */
export async function whatIsPutDownIsInFrontOfWhatItPasses(ctx) {
  const page = await openPanel(ctx, { height: 852, formTables: 'real', motion: true }, { ...LONG_PANEL, shown: ['family', 'forms', 'history'] });
  const { family, forms } = await parts(page);
  await page.touch('touchStart', [{ x: 60, y: family.y }]);
  await page.waitFor(() => document.querySelector('.own-loose') !== null, { message: 'the word family is loose' });
  for (const at of steps({ x: 60, y: family.y }, { x: 60, y: forms.bottom + 8 })) await page.touch('touchMove', [at]);
  assert.equal(await shown(page), 'row');
  const covered = page.evaluate(
    () =>
      new Promise((resolve) => {
        const look = () => {
          const falls = document.querySelector('.hl-popup [data-panel-part="family"]');
          const move = falls.getAnimations().find(({ id }) => id === 'own-panel-moves');
          if (!move) return requestAnimationFrame(look);
          move.pause();
          move.currentTime = 40;
          // The levels, and the button over them, are the edge that it is seen to.
          const foot = Math.min(...['.own-panel-below', '.word-panel-controls-low'].map((one) => document.querySelector(one).getBoundingClientRect().top || Infinity));
          const [box, { top }] = [falls.getBoundingClientRect(), document.querySelector('.own-panel-info').getBoundingClientRect()];
          const over = [];
          for (let y = Math.max(box.top, top) + 2; y < Math.min(box.bottom, foot) - 2; y += 4) if (!falls.contains(document.elementFromPoint(box.left + 30, y))) over.push(Math.round(y));
          move.play();
          resolve(over);
        };
        look();
      }),
  );
  await page.touch('touchEnd', []);
  assert.deepEqual(await covered, [], 'nothing lies over it');
}

const named = (page) => page.evaluate(() => document.querySelector('.panel-choices-steps b').textContent);

export async function onePanelAtATimeAndOneWithAName(ctx) {
  const page = await openPanel(ctx);
  await edit(page);
  await page.clickButton('Panel and text size', { within: '.edit-panel-bar' });
  await wait(page, SETTLED_MS);
  assert.equal(await named(page), 'Your own');
  await press(page, 'Save');
  await page.waitFor(() => document.activeElement?.matches('.panel-name input'), { message: 'the field for the name' });
  await page.session.send('Input.insertText', { text: 'Evening' });
  await press(page, 'Save');
  assert.equal(await named(page), 'Evening');
  for (const name of ['Small', 'Standard', 'Full', 'Evening']) {
    assert.ok((await press(page, 'Next panel')) <= 1, 'the arrow stays under the finger');
    assert.equal(await named(page), name);
  }
  assert.deepEqual(await stored(page), PANEL, 'the saved panel is as it was');
  await press(page, 'Change the name');
  await press(page, 'Delete Evening');
  assert.equal(await named(page), 'Your own', 'the panel on the screen is still the same');
  assert.deepEqual(await stored(page), PANEL);
  await page.clickButton('Undo', { within: '.edit-panel-bar' });
  await wait(page, SETTLED_MS);
  assert.equal(await named(page), 'Evening', 'Undo brings the name back');
}

/** The first change moved the whole card up 56 px, since the bar at its foot had not been counted (29 Dec 2026). */
export async function theCardStaysWhereItIsOnALaptop(ctx) {
  const page = await openPanel(ctx, LAPTOP);
  const box = () => page.evaluate(() => (({ top, bottom }) => ({ top, bottom }))(window.__e2e.popup().getBoundingClientRect()));
  const reading = await box();
  await edit(page);
  const isAtTop = async (what) => assert.ok(Math.abs((await box()).top - reading.top) <= 1, `${what}: ${reading.top}, now ${(await box()).top}`);
  await isAtTop('the bar is added below');
  await pressPart(page, 'ignore');
  await press(page, 'Icon');
  await isAtTop('a change that needs no more room moves nothing');
  await page.clickButton('Done', { within: '.edit-panel-bar' });
  await wait(page, SETTLED_MS);
  await isAtTop('and so is taken away');
  assert.ok(Math.abs((await box()).bottom - reading.bottom) <= 1, 'the card is as when reading');
}

export async function aPressInTheListAddsAndTheNextOneTakesBack(ctx) {
  const page = await openPanel(ctx);
  await edit(page);
  await page.clickButton('Add', { within: '.edit-panel-bar' });
  await page.waitFor(() => document.querySelector('.edit-panel-choices') !== null, { message: 'the list' });
  // The examples in it have come.
  await wait(page, SETTLED_MS);
  const top = () => page.evaluate(() => [...document.querySelectorAll('.edit-panel-choices button')].find((one) => one.textContent.includes('Vocabulary page')).getBoundingClientRect().top);
  await page.evaluate(() => void (document.querySelector('.edit-panel-choices').scrollTop = 9999));
  const before = await top();
  await page.clickButton('Vocabulary page', { within: '.edit-panel-choices' });
  await wait(page, SETTLED_MS);
  assert.ok((await parts(page)).vocabulary, 'it is on the panel');
  assert.ok(Math.abs((await top()) - before) <= 1, `the pressed button is still under the finger: ${before}, now ${await top()}`);
  await page.clickButton('Vocabulary page', { within: '.edit-panel-choices' });
  await wait(page, SETTLED_MS);
  assert.deepEqual(await stored(page), PANEL, 'taken back');
  await page.clickButton('Back', { within: '.edit-panel-bar' });
  await page.waitFor(() => document.querySelector('.edit-panel-choices') === null, { message: 'the list is closed' });
}

/**
 * Ane, 29 Dec 2026, about a word with no forms and no family: "difficulty scrolling to see if i added something". What is
 * added is seen, also with nothing to say about this word, and the list says that it is there.
 */
export async function whatIsAddedIsSeenAlsoWithNothingToSay(ctx) {
  const page = await openPanel(ctx);
  await edit(page);
  await page.clickButton('Add', { within: '.edit-panel-bar' });
  await wait(page, SETTLED_MS);
  const inList = () =>
    page.evaluate(() => {
      const button = [...document.querySelectorAll('.edit-panel-choices button')].find((one) => one.textContent.includes('Word history'));
      button.scrollIntoView({ block: 'center' });
      const { left, top, width, height } = button.getBoundingClientRect();
      return { x: left + width - 40, y: top + height / 2, isPressed: button.getAttribute('aria-pressed') };
    });
  const from = await inList();
  const { definitions } = await parts(page);
  await page.touch('touchStart', [from]);
  await wait(page, HOLD_MS);
  await page.moveFinger(steps(from, { x: 60, y: definitions.bottom }).slice(1));
  assert.equal(await shown(page), 'row');
  const held = await page.evaluate(() => (({ left, right }) => ({ left, right: innerWidth - right }))(document.querySelector('.own-held').getBoundingClientRect()));
  assert.ok(held.left >= 0 && held.right >= 0, `all of the row is on the screen: ${JSON.stringify(held)}`);
  await page.touch('touchEnd', []);
  await page.waitFor(() => document.querySelector('.hl-popup [data-panel-part="history"]')?.textContent.includes('No history of this word was found.'), { message: 'the history is seen, though there is none' });
  assert.equal((await inList()).isPressed, 'true', 'the list says that it is on the panel');
  await page.clickButton('Done', { within: '.edit-panel-bar' });
  await wait(page, SETTLED_MS);
  assert.equal((await parts(page)).history, undefined, 'it takes no room when reading');
}

/** Ane, 29 Dec 2026: up and down is for scrolling, also when all there is can be seen; what has rested under the finger is dragged. */
export async function aFingerThatMovesUpOrDownLiftsNothing(ctx) {
  const page = await openPanel(ctx);
  await edit(page);
  const { definitions } = await parts(page);
  const from = { x: definitions.x, y: definitions.y };
  for (const by of [-60, 60]) {
    await page.touch('touchStart', [from]);
    await page.moveFinger(steps(from, { x: from.x + 4, y: from.y + by }).slice(1));
    assert.equal(await isDragging(page), false, `nothing comes loose ${by} px away`);
    await page.touch('touchEnd', []);
  }
  await wait(page, 700);
  await page.touch('touchStart', [from]);
  await wait(page, 400);
  await page.moveFinger(steps(from, { x: from.x, y: from.y - 40 }).slice(1));
  assert.ok(await isDragging(page), 'after a rest it is dragged up');
  await page.touch('touchCancel', []);
}

/** A finger on something that can be moved could not scroll what is under the word (29 Dec 2026). */
export async function whatIsLongScrollsUnderAFingerWhileEditing(ctx) {
  const more = { ...PANEL.more, shown: ['definitions', 'forms', 'family', 'history', 'times', 'note'] };
  const page = await openPanel(ctx, { height: 600, formTables: 'real' }, { ...PANEL, letters: 3, shown: [], more });
  await page.clickButton('More about this word', { within: '.hl-popup' });
  await edit(page);
  const info = await page.evaluate(() => window.__e2e.rect(document.querySelector('.own-panel-info')));
  const from = { x: info.x, y: info.y + 40 };
  await page.dragFinger(steps(from, { x: from.x, y: from.y - 90 }));
  await wait(page, SETTLED_MS);
  assert.ok((await page.evaluate(() => document.querySelector('.own-panel-info').scrollTop)) > 40, 'it is scrolled');
  assert.equal(await isDragging(page), false);
}

export async function aMouseDragsAtOnceAndFromTheListBesideThePanel(ctx) {
  const page = await openPanel(ctx, LAPTOP);
  const before = await parts(page);
  await page.dragMouse(steps(before.ignore, { x: before.sentence.left + 6, y: before.sentence.y }));
  await wait(page, SETTLED_MS);
  assert.deepEqual(rowOf(await parts(page), 'ignore').slice(0, 2), ['ignore', 'sentence'], 'moved without holding first');
  const list = await page.evaluate(() => {
    const button = [...document.querySelectorAll('.edit-panel-choices button')].find((one) => one.textContent.includes('My note')).getBoundingClientRect();
    return { x: button.left + button.width / 2, y: button.top + button.height / 2 };
  });
  const { levels } = await parts(page);
  await page.dragMouse(steps(list, { x: levels.x, y: levels.bottom + 4 }));
  await wait(page, SETTLED_MS);
  const now = await parts(page);
  assert.ok(now.note && now.note.top >= now.levels.bottom - 1 && now.note.bottom <= now.next.top + 1, 'the note stands under the levels');
  await page.key('Escape');
  await page.waitFor(() => window.__e2e.popup() && !document.querySelector('.edit-panel-bar'), { message: 'Escape ends the editing and leaves the panel open' });
}

/** Beside the panel there is no room on a tablet held upright, and the list covered the panel it changes (29 Dec 2026). */
export async function onATabletTheListsStandClearOfThePanel(ctx) {
  const page = await openPanel(ctx, { width: 820, height: 1180, mobile: true });
  await edit(page);
  for (const list of ['Add', 'Panel and text size']) {
    if (list !== 'Add') await page.clickButton(list, { within: '.edit-panel-bar' });
    await wait(page, 600);
    const [panel, card] = await page.evaluate(() => ['.hl-popup', '.edit-panel-choices'].map((one) => document.querySelector(one).getBoundingClientRect().toJSON()));
    assert.ok(card.top >= panel.bottom || card.bottom <= panel.top, `"${list}" covers the panel`);
    assert.ok(card.height > 200 && card.left >= 0 && card.right <= 820 && card.top >= 0 && card.bottom <= 1180, `"${list}" can be seen whole`);
  }
}

const LONG_PANEL = {
  letters: 1,
  line: [...as('line', 'word', 'definition'), ...as('icon', 'listen', 'edit', 'close').map((one) => ({ ...one, side: 'end' }))],
  shown: ['family', 'forms', 'sentence', 'note'],
  rows: [as('name', 'levels'), as('icon', 'previous', 'next', 'ignore'), as('name', 'more')],
  more: { line: [], shown: [], rows: [as('icon', 'fix', 'lists')] },
};

/** 30 Dec 2026, on an iPhone: over a long panel only the top of the word "Add" was seen, and nothing could be added. */
export async function theListHasItsRoomOverALongPanel(ctx) {
  const page = await openPanel(ctx, { width: 375, height: 667, formTables: 'real' }, LONG_PANEL);
  await edit(page);
  const before = (await parts(page)).word;
  await page.clickButton('Add', { within: '.edit-panel-bar' });
  await wait(page, SETTLED_MS);
  const now = () =>
    page.evaluate(() => {
      const list = document.querySelector('.edit-panel-choices').getBoundingClientRect();
      return { height: list.height, bottom: list.bottom, panel: document.querySelector('.hl-popup').getBoundingClientRect().top };
    });
  const opened = await now();
  assert.ok(opened.height >= 190, `two rows and more are seen: ${opened.height} px`);
  const isCutAt = await page.evaluate(() => {
    const { bottom } = document.querySelector('.edit-panel-choices').getBoundingClientRect();
    return [...document.querySelectorAll('.edit-panel-choices button')].map((one) => one.getBoundingClientRect()).filter((box) => box.top < bottom && box.bottom > bottom).map((box) => (bottom - box.top) / box.height);
  });
  assert.ok(isCutAt.length > 0 && isCutAt.every((share) => share > 0.4), `half a row says that there is more: ${isCutAt}`);
  assert.ok(opened.bottom <= opened.panel, `the list covers nothing of the panel: ${JSON.stringify(opened)}`);
  await page.clickButton('Word history', { within: '.edit-panel-choices' });
  await wait(page, SETTLED_MS);
  const added = await now();
  assert.ok(Math.abs(added.height - opened.height) <= 1 && added.bottom <= added.panel, `still so with one thing more: ${JSON.stringify(added)}`);
  const [{ history }, info] = [await parts(page), await page.evaluate(() => (({ top, bottom }) => ({ top, bottom }))(document.querySelector('.own-panel-info').getBoundingClientRect()))];
  assert.ok(history.top < info.bottom - 20 && history.bottom > info.top + 20, `what was added is in sight: ${JSON.stringify({ history, info })}`);
  await page.clickButton('Undo', { within: '.edit-panel-bar' });
  await page.clickButton('Back', { within: '.edit-panel-bar' });
  await wait(page, SETTLED_MS);
  assert.ok(Math.abs((await parts(page)).word.top - before.top) <= 1, 'the panel has its height again');
}

/** 30 Dec 2026, on an iPhone: the text was cut short at once, with an empty gap down to the levels, and "Scroll down to see more" lay over a line on its way. */
export async function whatIsReadEndsAtTheLevelsAllTheWay(ctx) {
  const page = await openPanel(ctx, { width: 402, height: 740, formTables: 'real', motion: true }, { ...LONG_PANEL, shown: ['family', 'forms', 'sentence', 'history', 'note', 'definitions'] });
  await edit(page);
  const pictures = (name) =>
    page.evaluate(
      (label) =>
        new Promise((resolve) => {
          const seen = [];
          const panel = document.querySelector('.hl-popup');
          const [read, button, levels] = ['.own-panel-info', '.own-panel-below', '.word-panel-controls-low'].map((one) => panel.querySelector(one));
          [...document.querySelectorAll('.hl-popup button')].find((one) => one.textContent === label).click();
          const look = () => {
            const top = levels.getBoundingClientRect().top;
            seen.push({ text: Math.round(top - read.getBoundingClientRect().bottom), button: Math.round(top - button.getBoundingClientRect().bottom) });
            if (seen.length > 3 && panel.getAnimations({ subtree: true }).length === 0) resolve(seen);
            else requestAnimationFrame(look);
          };
          requestAnimationFrame(look);
        }),
      name,
    );
  const assertNoGap = async (name) => {
    const seen = await pictures(name);
    assert.ok(seen.length > 5, `${name} moves the panel`);
    const [least, most] = [Math.min, Math.max].map((of) => of(...seen.map((one) => one.button)));
    assert.ok(least >= 0 && most <= 12, `${name}: the button stays at the levels: ${JSON.stringify(seen)}`);
    assert.ok(seen.every(({ text }) => Math.abs(text) <= 12), `${name}: the text ends at the levels: ${JSON.stringify(seen)}`);
  };
  await assertNoGap('Add');
  await assertNoGap('Back');
  await assertNoGap('Panel and text size');
  await page.clickButton('Back', { within: '.edit-panel-bar' });
  await wait(page, SETTLED_MS);
  const isWhole = await page.evaluate(async () => {
    const frames = async (count) => {
      for (let i = 0; i < count; i++) await new Promise((resolve) => requestAnimationFrame(resolve));
    };
    [...document.querySelectorAll('.edit-panel-bar button')].find((one) => one.textContent === 'Add').click();
    await frames(5);
    document.querySelector('.hl-popup [data-panel-part="definition"] > *').click();
    await frames(4);
    const [read, levels] = ['.own-panel-info', '.word-panel-controls-low'].map((one) => document.querySelector(one).getBoundingClientRect());
    return { gap: levels.top - read.bottom, isCut: getComputedStyle(document.querySelector('.hl-popup-body')).overflowY !== 'visible' };
  });
  assert.ok(!isWhole.isCut && isWhole.gap <= 12, `no gap either when something else is opened on the way: ${JSON.stringify(isWhole)}`);
}

/** 30 Dec 2026, on an iPhone: as the settings of another part opened, they covered Undo, Back and Done for 0.1 s. */
export async function theSettingsOfAnotherPartComeUpBehindTheBar(ctx) {
  const page = await openPanel(ctx, { width: 402, height: 740, formTables: 'real', motion: true }, LONG_PANEL);
  await edit(page);
  const coveredAsOpens = (part) =>
    page.evaluate(
      (id) =>
        new Promise((resolve) => {
          const pictures = [];
          document.querySelector(`.hl-popup [data-panel-part="${id}"] button, .hl-popup [data-panel-part="${id}"] > *`).click();
          const look = () => {
            const { left, right, top, bottom } = document.querySelector('.edit-panel-bar:not(.own-leaves *) .edit-panel-done').getBoundingClientRect();
            pictures.push(document.elementFromPoint((left + right) / 2, (top + bottom) / 2)?.closest('.edit-panel-done') != null);
            if (pictures.length < 20) requestAnimationFrame(look);
            else resolve(pictures.filter((isSeen) => !isSeen).length);
          };
          requestAnimationFrame(look);
        }),
      part,
    );
  for (const part of ['more', 'definition', 'more']) {
    assert.equal(await coveredAsOpens(part), 0, `${part}: pictures in which Done is covered`);
    await wait(page, SETTLED_MS);
  }
}

/** 30 Dec 2026, on an iPhone: the list lay over the word for five pictures, until the panel had made room for it. */
export async function theListComesDownAsThePanelMakesRoom(ctx) {
  const page = await openPanel(ctx, { width: 375, height: 667, formTables: 'real', motion: true }, LONG_PANEL);
  await edit(page);
  const seen = await page.evaluate(
    () =>
      new Promise((resolve) => {
        const pictures = [];
        const panel = document.querySelector('.hl-popup');
        [...document.querySelectorAll('.edit-panel-bar button')].find((one) => one.textContent === 'Add').click();
        const look = () => {
          const list = document.querySelector('.edit-panel-choices');
          if (list) pictures.push({ list: Math.round(list.getBoundingClientRect().bottom), panel: Math.round(panel.getBoundingClientRect().top) });
          if (pictures.length > 3 && panel.getAnimations({ subtree: true }).length === 0) resolve(pictures);
          else requestAnimationFrame(look);
        };
        requestAnimationFrame(look);
      }),
  );
  assert.deepEqual(seen.filter(({ list, panel }) => list > panel), [], `the list is never over the panel: ${JSON.stringify(seen)}`);
  assert.ok(seen.at(-1).panel > seen[0].panel, `the panel made room: ${JSON.stringify([seen[0], seen.at(-1)])}`);
  await page.evaluate(() => void (document.querySelector('.edit-panel-choices').scrollTop = 40));
  await page.waitFor(() => document.querySelector('.edit-panel-choices').hasAttribute('data-more-above'), { message: 'what is scrolled away above fades out' });
}

/** 30 Dec 2026, on an iPhone: with the definition between two texts, the lower one got smaller, and More opened between them. */
export async function textKeepsItsSizeWhereverTheDefinitionIsPut(ctx) {
  const page = await openPanel(ctx, { motion: true, formTables: 'real' }, { ...LONG_PANEL, shown: ['family', 'forms'] });
  // As with larger letters in the book, which the definition follows.
  await page.evaluate(() => [...document.querySelectorAll('.hl-popup .own-panel')].forEach((one) => one.style.setProperty('--panel-book-size', '24px')));
  const sizes = () => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.hl-popup :is([data-panel-part="family"], [data-panel-part="forms"]) .own-panel-part-text, .hl-popup .word-panel-low-gloss')].map((one) => [one.closest('[data-panel-part]').dataset.panelPart, getComputedStyle(one).fontSize])));
  const before = await sizes();
  await edit(page);
  const { definition, family, forms } = await parts(page);
  await page.touch('touchStart', [definition]);
  await page.moveFinger(steps(definition, { x: definition.x, y: definition.y + 60 }).slice(1));
  assert.equal(await isDragging(page), false, 'a swipe over the definition does not lift it');
  await page.touch('touchEnd', []);
  await wait(page, 700);
  await page.touch('touchStart', [definition]);
  await wait(page, 400);
  await page.moveFinger(steps(definition, { x: definition.x, y: (family.bottom + forms.top) / 2 }).slice(1));
  await page.touch('touchEnd', []);
  const moving = await page.evaluate(() => document.querySelector('.hl-popup').getAnimations({ subtree: true }).filter(({ id }) => id).map(({ effect }) => effect.target.closest('[data-panel-part]')?.dataset.panelPart).filter(Boolean));
  assert.deepEqual([...new Set(moving)], ['definition'], 'only what was let go moves by itself');
  await wait(page, 1000);
  assert.deepEqual(await sizes(), before, 'all text is as large as before');
  await page.clickButton('Done', { within: '.edit-panel-bar' });
  await page.clickButton('More about this word', { within: '.hl-popup' });
  await wait(page, SETTLED_MS);
  const all = await parts(page);
  assert.ok(all.family.y < all.definition.y && all.definition.y < all.forms.y && all.forms.y < all.fix.y && all.fix.y < all.levels.y, `More opens after what is always shown: ${JSON.stringify(all)}`);
}

/** 30 Dec 2026: "Change what is under this button" showed nothing when it opened further down, and More stayed open after Done. */
export async function whatIsUnderMoreIsOpenOnlyWhileItIsArranged(ctx) {
  const page = await openPanel(ctx, { width: 375, height: 667, formTables: 'real' }, LONG_PANEL);
  const scrolled = () => page.evaluate(() => document.querySelector('.own-panel-info').scrollTop);
  await edit(page);
  const { more } = await parts(page);
  await page.click(more.x, more.y);
  await wait(page, SETTLED_MS);
  await page.clickButton('Change what is under this button', { within: '.part-settings' });
  await wait(page, SETTLED_MS);
  const [{ fix }, info] = [await parts(page), await page.evaluate(() => document.querySelector('.own-panel-info').getBoundingClientRect().bottom)];
  assert.ok(fix && fix.bottom <= info + 1, `what is under More is in sight: ${JSON.stringify({ fix, info })}`);
  assert.ok(await page.evaluate(() => document.querySelector('.own-panel-scrolls').hasAttribute('data-more-above')), 'what is above fades out');
  await page.clickButton('Done', { within: '.edit-panel-bar' });
  await wait(page, SETTLED_MS);
  assert.equal((await parts(page)).fix, undefined, 'More is closed again');
  assert.equal(await scrolled(), 0, 'the panel is read from the top');
  await page.evaluate(() => void (document.querySelector('.own-panel-info').scrollTop = 40));
  await page.clickButton('Next', { within: '.hl-popup' }).catch(() => page.evaluate(() => document.querySelector('[data-panel-part="next"] button').click()));
  await wait(page, SETTLED_MS);
  assert.equal(await scrolled(), 0, 'and so is the next word');
}

/** On an iPhone a button has blue text where the app gives it no colour; here it is black, which is not seen in the dark theme. */
export async function everyButtonInTheEditorHasTheAppsColour(ctx) {
  const page = await openPanel(ctx, { colorScheme: 'dark' });
  await edit(page);
  const black = (where) => page.evaluate((selector) => [...document.querySelectorAll(`${selector} button`)].filter((one) => getComputedStyle(one).color === 'rgb(0, 0, 0)').map((one) => one.textContent || one.ariaLabel), where);
  for (const id of ['next', 'levels', 'sentence', 'close']) {
    const { [id]: one } = await parts(page);
    await page.click(one.x, one.y);
    await wait(page, SETTLED_MS);
    assert.deepEqual(await black('.edit-panel-foot'), [], `the settings of ${id}`);
  }
  await page.clickButton('Back', { within: '.edit-panel-bar' });
  for (const name of ['Add', 'Panel and text size']) {
    await page.clickButton(name, { within: '.edit-panel-bar' });
    await wait(page, SETTLED_MS);
    assert.deepEqual(await black('.edit-panel-over'), [], name);
    await page.clickButton('Back', { within: '.edit-panel-bar' });
    await wait(page, SETTLED_MS);
  }
}

/** Safari gives its bar the only background colour there is at the panel's foot; with two it kept the editor's after Done (30 Dec 2026). */
export async function thereIsOneColourAtThePanelsFoot(ctx) {
  const page = await openPanel(ctx, { colorScheme: 'dark' });
  const colours = () =>
    page.evaluate(() => {
      const found = [];
      for (let one = document.elementFromPoint(innerWidth / 2, innerHeight - 1); one; one = one.closest('.hl-popup') === one ? null : one.parentElement) found.push(getComputedStyle(one).backgroundColor);
      return [...new Set(found.filter((colour) => colour !== 'rgba(0, 0, 0, 0)'))];
    });
  const reading = await colours();
  await edit(page);
  const editing = await colours();
  assert.equal(reading.length, 1, `while reading: ${reading}`);
  assert.equal(editing.length, 1, `while editing: ${editing}`);
  assert.notDeepEqual(reading, editing);
}

/** Turned with a list open, the panel lost its head and Done was cut off by the screen's edge (30 Dec 2026). */
export async function doneIsInSightAndNoListIsOpenWhenThePhoneIsTurned(ctx) {
  const page = await openPanel(ctx, { width: 402, height: 740 });
  await edit(page);
  await page.clickButton('Add', { within: '.edit-panel-bar' });
  await wait(page, SETTLED_MS);
  for (const [width, height] of [[874, 300], [402, 740]]) {
    await page.session.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 2, mobile: true });
    await wait(page, 900);
    const seen = await page.evaluate(() => {
      const wholeOf = (selector) => {
        const { x, y, top, bottom, width, height } = document.querySelector(selector).getBoundingClientRect();
        const inside = [top + 2, bottom - 2].every((at) => document.elementFromPoint(x + width / 2, at)?.closest(selector));
        return inside && y >= 0 && height > 0;
      };
      return { list: document.querySelector('.edit-panel-choices') !== null, done: wholeOf('.edit-panel-done'), word: wholeOf('.word-panel-low-line') };
    });
    assert.deepEqual(seen, { list: false, done: true, word: true }, `on ${width} x ${height}`);
  }
}
