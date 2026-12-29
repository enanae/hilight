/**
 * The reader's own word levels, set through Settings → Try on your book →
 * Marks on a phone: a fourth level in coloured text, red. Taps go
 * through every level, each level's mark differs on the page, marks take no
 * room, the popup names the levels and the digits mark with them, and the counts fit one line.
 */
import assert from 'node:assert/strict';
import { knowMuchOfTheBook } from './lib/known-book.mjs';
import { storeLevelNames } from './lib/level-names.mjs';
import { closeSettings, openSettingsAt } from './lib/settings.mjs';
import { assertNoMovement, layoutsByState } from './marks.e2e.mjs';

export const knownDefects = {};

const FOUR_LEVELS = [
  { id: 0, name: 'Unknown', color: 'violet', style: 'underline' },
  { id: 1, name: 'Learning', color: 'amber', style: 'highlight' },
  { id: 3, name: 'Useful nouns', color: '#c2185b', style: 'text' },
  { id: 2, name: 'Known', color: 'green', style: 'none' },
];
/** The same four levels as a reader sets them in Settings, where the colours are the app's eight. */
const FOUR_SET_IN_SETTINGS = FOUR_LEVELS.map((level) => (level.id === 3 ? { ...level, color: 'red' } : level));

/** Click a radio button (drawn as its option) by its accessible name, inside an element. */
async function clickRadio(page, within, name) {
  const rect = await page.waitFor(
    (w, n) => {
      const input = [...document.querySelector(w).querySelectorAll('input[type="radio"]')].find((r) => r.getAttribute('aria-label') === n);
      if (!input) return null;
      const label = input.closest('label');
      label.scrollIntoView({ block: 'center' });
      return window.__e2e.rect(label);
    },
    { message: `the radio "${name}"` },
    within,
    name,
  );
  await page.click(rect.x, rect.y);
}

/** The phone tab, the Spanish book open, four levels set up through Settings. */
async function fourLevels(ctx, options = {}) {
  const page = await ctx.newPage(options);
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await knowMuchOfTheBook(page);
  await openSettingsAt(page, 'try', 'marks');
  await page.evaluate(() => window.__e2e.button('+ Add a level before Known').scrollIntoView({ block: 'center' }));
  await page.clickButton('+ Add a level before Known');
  await page.waitFor(() => document.querySelectorAll('.level-card').length === 4, { message: 'a fourth level' });
  // The new level, third, its card opened by adding it: its name typed, coloured text in red.
  await page.waitFor(() => document.querySelector('.level-editor input.level-name'), { message: 'the level open' });
  await page.evaluate(() => {
    document.querySelector('.level-editor').id = 'new-level';
    const field = document.querySelector('#new-level input.level-name');
    field.value = 'Useful nouns';
    field.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await clickRadio(page, '#new-level', 'Coloured text');
  await clickRadio(page, '#new-level', 'Red');
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('hilight-levels')));
  assert.deepEqual(stored, FOUR_SET_IN_SETTINGS, 'the levels set in Settings are stored');
  await closeSettings(page);
  return page;
}

export async function levelsSetInSettingsCycleAndShow(ctx) {
  // A finger's tap marks a word when the reader chose "A tap on a word: Marks it" (QM3); a new reader's tap opens the panel.
  const page = await fourLevels(ctx, { gestures: 'ring' });

  // A click moves a word through every level in order, back to unknown (QM7).
  const word = await page.evaluate(() => {
    const h = window.__e2e;
    return h.words().find((s) => h.inView(s) && s.dataset.level === '0' && s.dataset.name === undefined && s.textContent.length >= 4).dataset.word;
  });
  const steps = async (count, pointer) => {
    const seen = [];
    for (let i = 0; i < count; i++) {
      const before = await page.evaluate((w) => window.__e2e.levelsOf(w)[0], word);
      const rect = await page.evaluate((w) => window.__e2e.rect(window.__e2e.words().find((s) => s.dataset.word === w && window.__e2e.inView(s))), word);
      await page.click(rect.x, rect.y, { pointer });
      await page.waitFor((w, b) => window.__e2e.levelsOf(w)[0] !== b, { message: `"${word}" changed` }, word, before);
      seen.push(await page.evaluate((w) => window.__e2e.levelsOf(w)[0], word));
    }
    return seen;
  };
  assert.deepEqual(await steps(4, 'mouse'), ['1', '3', '2', '0'], 'clicks go unknown → Learning → Useful nouns → Known → unknown');
  // A finger's tap marks: unknown → Learning, then Known (QM3).
  assert.deepEqual(await steps(2, 'touch'), ['1', '2'], 'taps go unknown → Learning → Known');

  // Each level's mark on the page, from computed styles: all four differ.
  const marks = await page.evaluate(() => {
    const span = window.__e2e.words().find((s) => s.dataset.name === undefined && s.dataset.grammar === undefined);
    const keep = span.dataset.level;
    const result = {};
    for (const level of ['0', '1', '3', '2']) {
      span.dataset.level = level;
      const s = getComputedStyle(span);
      result[level] = { line: s.textDecorationLine, lineColour: s.textDecorationColor, tint: s.backgroundImage.split(/,\s*(?![^()]*\))/).at(-1), colour: s.color };
    }
    span.dataset.level = keep;
    return result;
  });
  assert.equal(marks['0'].line, 'underline', 'unknown: a line');
  assert.notEqual(marks['1'].tint, 'none', 'Learning: a tint');
  const red = await page.evaluate(() => {
    const probe = document.createElement('span');
    probe.style.color = 'var(--mark-red-text)';
    document.body.append(probe);
    const colour = getComputedStyle(probe).color;
    probe.remove();
    return colour;
  });
  assert.equal(marks['3'].colour, red, 'Useful nouns: red as text');
  assert.equal(marks['2'].line, 'none', 'known: no line');
  assert.equal(marks['2'].tint, 'none', 'known: no tint');
  const signatures = new Set(Object.values(marks).map((m) => JSON.stringify(m)));
  assert.equal(signatures.size, 4, 'the four levels look different');

  // The bottom bar's strip has a part in each level's colour, known first, on one thin line at 375 px.
  const bar = await page.evaluate(() => {
    const parts = [...document.querySelectorAll('#footline .book-strip i')].filter((p) => p.getBoundingClientRect().width > 0);
    const row = document.querySelector('#footline .footline-row').getBoundingClientRect();
    const tops = new Set(parts.map((p) => Math.round(p.getBoundingClientRect().top)));
    return { levels: parts.map((p) => p.dataset.level), rows: tops.size, right: Math.max(...parts.map((p) => p.getBoundingClientRect().right)), width: row.width };
  });
  // Known first, then back along the path (the word tapped round to unknown leaves Known with no part).
  const order = ['2', '3', '1'];
  assert.deepEqual(bar.levels, order.filter((level) => bar.levels.includes(level)), 'known first, back along the path');
  assert.ok(bar.levels.length > 0 && !bar.levels.includes('0'), `Unknown is what is left of the strip (${bar.levels})`);
  assert.equal(bar.rows, 1, 'the bar on one line');
  assert.ok(bar.right <= bar.width, 'the bar inside the footline');

  // The popup's status control names the levels.
  const rect = await page.evaluate((w) => window.__e2e.rect(window.__e2e.words().find((s) => s.dataset.word === w && window.__e2e.inView(s))), word);
  await page.longPress(rect.x, rect.y);
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.level-band'), { message: "the popup's status control" });
  const popupNames = await page.evaluate(() => [...window.__e2e.popup().querySelectorAll('.level-band button:not(.level-band-ignore)')].map((b) => b.getAttribute('aria-label') ?? window.__e2e.text(b)));
  assert.deepEqual(popupNames, ['Unknown', 'Learning', 'Useful nouns', 'Known'], 'the popup offers every level by name');
  await page.clickButton('Useful nouns', { within: '.hl-popup' });
  await page.waitFor((w) => window.__e2e.levelsOf(w)[0] === '3', { message: 'the word at Useful nouns' }, word);
  await page.clickButton('Close', { within: '.hl-popup' });

  // From Review (the word-by-word mode), the digit 3 marks with the third level.
  await page.startStepping();
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-pressed') && window.__e2e.popup(), { message: 'a word in focus' });
  const focused = await page.evaluate(() => window.__e2e.root().querySelector('.hl-pressed').dataset.word);
  await page.key('3');
  await page.waitFor((w) => window.__e2e.levelsOf(w)[0] === '3', { message: 'marked with 3' }, focused);
}

export async function marksTakeNoRoomWithFourLevels(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.evaluate((levels) => localStorage.setItem('hilight-levels', levels), JSON.stringify(FOUR_LEVELS));
  await page.reload();
  await page.openBook(ctx.books.spanish);
  const states = [
    { label: 'known', level: '2' },
    { label: 'unknown (a line)', level: '0' },
    { label: 'Learning (a tint)', level: '1' },
    { label: 'Useful nouns (coloured text)', level: '3' },
    { label: 'stored at 5, shown as Useful nouns', level: '5' },
  ];
  assertNoMovement(await page.evaluate(layoutsByState, states, 20), 'Spanish, four levels', states);
}

/**
 * A level practice leaves out ("Left out") is off the path: on the Marks
 * page it sits under Known, below "Left out of practice"; a tap moves a word along the
 * path past it; the popup lists it after Known, and its digit follows that order.
 */
export async function levelOffThePath(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.evaluate((levels) => {
    localStorage.setItem('hilight-levels', JSON.stringify(levels));
    localStorage.setItem('hilight-practice-start-steps', JSON.stringify({ 3: 'off' }));
  }, FOUR_LEVELS);
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);

  await openSettingsAt(page, 'try', 'marks');
  const lists = await page.evaluate(() => [...document.querySelectorAll('.level-cards')].map((list) => [...list.querySelectorAll('.level-card')].map((card) => card.getAttribute('aria-label'))));
  assert.deepEqual(lists, [['Unknown', 'Learning', 'Known'], ['Useful nouns']], 'the path, then the level off it');
  assert.ok(await page.evaluate(() => [...document.querySelectorAll('.level-off-label')].some((p) => p.textContent === 'Left out of Practice')), 'the group is named');
  await closeSettings(page);

  const word = await page.evaluate(() => {
    const h = window.__e2e;
    return h.words().find((s) => h.inView(s) && s.dataset.level === '0' && s.dataset.name === undefined && s.textContent.length >= 4).dataset.word;
  });
  const seen = [];
  for (let i = 0; i < 3; i++) {
    const before = await page.evaluate((w) => window.__e2e.levelsOf(w)[0], word);
    const rect = await page.evaluate((w) => window.__e2e.rect(window.__e2e.words().find((s) => s.dataset.word === w && window.__e2e.inView(s))), word);
    await page.click(rect.x, rect.y, { pointer: 'mouse' });
    await page.waitFor((w, b) => window.__e2e.levelsOf(w)[0] !== b, { message: `"${word}" changed` }, word, before);
    seen.push(await page.evaluate((w) => window.__e2e.levelsOf(w)[0], word));
  }
  assert.deepEqual(seen, ['1', '2', '0'], 'clicks go unknown → Learning → Known → unknown, past the level off the path');

  const rect = await page.evaluate((w) => window.__e2e.rect(window.__e2e.words().find((s) => s.dataset.word === w && window.__e2e.inView(s))), word);
  await page.longPress(rect.x, rect.y);
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.level-band'), { message: "the popup's status control" });
  const popupNames = await page.evaluate(() => [...window.__e2e.popup().querySelectorAll('.level-band button:not(.level-band-ignore)')].map((b) => b.getAttribute('aria-label') ?? window.__e2e.text(b)));
  assert.deepEqual(popupNames, ['Unknown', 'Learning', 'Known', 'Useful nouns'], 'the level off the path comes after Known');
  await page.clickButton('Close', { within: '.hl-popup' });

  await page.startStepping();
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-pressed') && window.__e2e.popup(), { message: 'a word in focus' });
  const focused = await page.evaluate(() => window.__e2e.root().querySelector('.hl-pressed').dataset.word);
  await page.key('4');
  await page.waitFor((w) => window.__e2e.levelsOf(w)[0] === '3', { message: 'marked with 4' }, focused);
}

const PATH_OF_FIVE = ['Unknown', 'Met once', 'Learning', 'Nearly', 'Known'];
const PATH_OF_SIX = ['Unknown', 'Met once', 'Seen', 'Learning', 'Nearly', 'Known'];
/** Levels with these names: Unknown first and Known last, as they always are. */
const levelsNamed = (names) => names.map((name, i) => ({ ...FOUR_LEVELS[0], id: i === 0 ? 0 : i === names.length - 1 ? 2 : [1, 3, 4, 5][i - 1], name }));

/**
 * The names stand on the level buttons wherever they fit, whole and on two lines at most, and a row they do not fit in
 * shows "Aa" (number 23 of the design session on five levels, Ane, 28 Dec 2026). Settings says when they do not fit.
 */
export async function namesStandOnFiveLevelButtonsWhereTheyFit(ctx) {
  for (const { names, width, fit } of [
    { names: PATH_OF_FIVE, width: 390, fit: true },
    { names: PATH_OF_FIVE, width: 360, fit: true },
    { names: PATH_OF_SIX, width: 360, fit: false },
    // On a computer Ignore shares the word panel's row, so five names have no room there.
    { names: PATH_OF_FIVE, width: 1280, fit: false },
    { names: ['Unknown', 'Learning', 'Known'], width: 1280, fit: true },
  ]) {
    const mobile = width < 600;
    const where = `${names.length} levels, ${width} px`;
    const page = await ctx.newPage({ width, height: 780, mobile });
    await page.goto(ctx.appUrl);
    await page.evaluate((levels) => localStorage.setItem('hilight-levels', JSON.stringify(levels)), levelsNamed(names));
    await storeLevelNames(page, 'names-chosen');
    await page.goto(ctx.appUrl);
    await page.openBook(ctx.books.spanish);
    const word = await page.evaluate(() => window.__e2e.rect(window.__e2e.words().find((span) => window.__e2e.inView(span) && span.dataset.level === '0')));
    await (mobile ? page.longPress(word.x, word.y) : page.key('Tab'));
    await page.waitFor(() => window.__e2e.popup()?.querySelector('.level-band'), { message: 'the word panel' });
    await page.settled({ atLeast: 300 });
    const buttons = await page.evaluate(() => [...document.querySelectorAll('.hl-popup .level-band-row > button[data-slides] > .level-mark')].map((mark) => ({ said: mark.textContent, whole: mark.scrollWidth <= mark.clientWidth && mark.scrollHeight <= mark.clientHeight })));
    assert.deepEqual(buttons.map(({ said }) => said), fit ? names : names.map(() => 'Aa'), where);
    assert.ok(buttons.every(({ whole }) => whole), `${where}: no name is cut`);
    if (process.env.E2E_SHOTS) await page.screenshot(`${process.env.E2E_SHOTS}/names-${names.length}-${width}.png`);
    await page.clickButton('Close', { within: '.hl-popup' });
    await openSettingsAt(page, 'marking');
    await page.settled({ atLeast: 300 });
    const says = await page.evaluate(() => document.querySelector('.settings-book').innerText.includes('to fit on the buttons'));
    assert.equal(says, !fit, `${where}: Settings says so only when the names do not fit`);
    await page.close();
  }
}
