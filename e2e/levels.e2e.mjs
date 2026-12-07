/**
 * The reader's own word levels, set through Settings → Try on your book →
 * Marks on a phone: a fourth level in coloured text, red. Taps go
 * through every level, each level's mark differs on the page, marks take no
 * room, the popup names the levels and the digits mark with them, and the counts fit one line.
 */
import assert from 'node:assert/strict';
import { closeSettings, openSettingsAt } from './lib/settings.mjs';
import { assertNoMovement, layoutsByState } from './marks.e2e.mjs';

/** These tests were written for the settings that tests started with before 7 Dec 2026 (a tap changes the level; move-on and the bottom toolbar off), not a new reader's: see newPage in run.mjs. */
export const startsWithOldSettings = true;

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
async function fourLevels(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  // The bottom bar shows how much is known only when turned on (story PG1).
  await page.evaluate(() => localStorage.setItem('hilight-bottom-bar-known', 'show'));
  await page.reload();
  await page.openBook(ctx.books.spanish);
  await openSettingsAt(page, 'try', 'marks');
  await page.evaluate(() => window.__e2e.button('+ Add a level before Known').scrollIntoView({ block: 'center' }));
  await page.clickButton('+ Add a level before Known');
  await page.waitFor(() => document.querySelectorAll('.level-card').length === 4, { message: 'a fourth level' });
  // The new level, third: its card opened, its name typed, coloured text in red.
  const name = await page.evaluate(() => document.querySelectorAll('.level-card')[2].getAttribute('aria-label'));
  await page.evaluate((n) => window.__e2e.button(`Change ${n}`).scrollIntoView({ block: 'center' }), name);
  await page.clickButton(`Change ${name}`);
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
  const page = await fourLevels(ctx);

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

  // The footline's bar has a part in each level's colour, known first, on one thin line at 375 px.
  const bar = await page.evaluate(() => {
    const parts = [...document.querySelectorAll('#footline .footline-bar i')];
    const row = document.querySelector('#footline .footline-row').getBoundingClientRect();
    const tops = new Set(parts.map((p) => Math.round(p.getBoundingClientRect().top)));
    return { levels: parts.map((p) => p.dataset.level), rows: tops.size, right: Math.max(...parts.map((p) => p.getBoundingClientRect().right)), width: row.width };
  });
  // Known first, then back along the path (the word tapped round to unknown leaves Known with no part).
  const order = ['2', '3', '1', '0'];
  assert.deepEqual(bar.levels, order.filter((level) => bar.levels.includes(level)), 'known first, unknown last');
  assert.ok(bar.levels.includes('0'), `unknown words have a part (${bar.levels})`);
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
 * A level practice leaves out ("Not practised") is off the path: on the Marks
 * page it sits under Known, below "Other levels"; a tap moves a word along the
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
  assert.ok(await page.evaluate(() => [...document.querySelectorAll('.level-off-label')].some((p) => p.textContent === 'Other levels')), 'the group is named');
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
