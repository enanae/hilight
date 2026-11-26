/**
 * The reader's own word levels, set through Settings → Word levels on a
 * phone: a fourth level in coloured text with a custom colour. Taps go
 * through every level, each level's mark differs on the page, marks take no
 * room, the popup and review name the levels, and the counts fit one line.
 */
import assert from 'node:assert/strict';
import { assertNoMovement, layoutsByState } from './marks.e2e.mjs';

export const knownDefects = {};

const FOUR_LEVELS = [
  { id: 0, name: 'Unknown', color: 'violet', style: 'underline' },
  { id: 1, name: 'Learning', color: 'amber', style: 'highlight' },
  { id: 3, name: 'Useful nouns', color: '#c2185b', style: 'text' },
  { id: 2, name: 'Known', color: 'green', style: 'none' },
];

/** Open Settings from the toolbar's More menu, at the Word levels section. */
async function openWordLevels(page) {
  await page.clickButton('More', { within: '.reader-toolbar' });
  await page.waitFor(() => document.querySelector('#overflow-menu.open'), { message: 'the More menu open' });
  await page.clickButton('Settings', { within: '#overflow-menu', partial: true });
  await page.waitFor(() => document.querySelector('.modal .word-levels'), { message: 'the Word levels section' });
}

/** Click a radio button (drawn as its option) by its accessible name, inside an element. */
async function clickRadio(page, within, name) {
  const rect = await page.waitFor(
    (w, n) => {
      const input = [...document.querySelector(w).querySelectorAll('input[type="radio"]')].find(
        (r) => (r.getAttribute('aria-label') ?? r.closest('label')?.textContent?.replace('Aa', '').trim()) === n,
      );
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
  await page.openBook(ctx.books.spanish);
  await openWordLevels(page);
  await page.evaluate(() => window.__e2e.button('Add a level', document.querySelector('.word-levels')).scrollIntoView({ block: 'center' }));
  await page.clickButton('Add a level', { within: '.word-levels' });
  await page.waitFor(() => document.querySelectorAll('.word-levels .level-row').length === 4, { message: 'a fourth level' });
  // The new level, third in the list: its name typed, coloured text in a colour from the picker.
  await page.evaluate(() => {
    const row = document.querySelectorAll('.word-levels .level-row')[2];
    row.id = 'new-level';
    const name = row.querySelector('input.level-name');
    name.value = 'Useful nouns';
    name.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await clickRadio(page, '#new-level', 'Text');
  await page.evaluate(() => {
    const picker = document.querySelector('#new-level input[type="color"]');
    picker.value = '#c2185b';
    picker.dispatchEvent(new Event('input', { bubbles: true }));
  });
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('hilight-levels')));
  assert.deepEqual(stored, FOUR_LEVELS, 'the levels set in Settings are stored');
  await page.clickButton('Close', { within: '.modal' });
  await page.waitFor(() => document.querySelector('.modal') === null, { message: 'Settings closed' });
  return page;
}

export async function levelsSetInSettingsCycleAndShow(ctx) {
  const page = await fourLevels(ctx);

  // A tap moves a word through every level in order, back to unknown.
  const word = await page.evaluate(() => {
    const h = window.__e2e;
    return h.words().find((s) => h.inView(s) && s.dataset.level === '0' && s.dataset.name === undefined && s.textContent.length >= 4).dataset.word;
  });
  const seen = [];
  for (let i = 0; i < 4; i++) {
    const before = await page.evaluate((w) => window.__e2e.levelsOf(w)[0], word);
    const rect = await page.evaluate((w) => window.__e2e.rect(window.__e2e.words().find((s) => s.dataset.word === w && window.__e2e.inView(s))), word);
    await page.click(rect.x, rect.y);
    await page.waitFor((w, b) => window.__e2e.levelsOf(w)[0] !== b, { message: `"${word}" changed` }, word, before);
    seen.push(await page.evaluate((w) => window.__e2e.levelsOf(w)[0], word));
  }
  assert.deepEqual(seen, ['1', '3', '2', '0'], 'taps go unknown → Learning → Useful nouns → Known → unknown');

  // Each level's mark on the page, from computed styles: all four differ.
  const marks = await page.evaluate(() => {
    const span = window.__e2e.words().find((s) => s.dataset.name === undefined && s.dataset.grammar === undefined);
    const keep = span.dataset.level;
    const result = {};
    for (const level of ['0', '1', '3', '2']) {
      span.dataset.level = level;
      const s = getComputedStyle(span);
      result[level] = { line: s.textDecorationLine, lineColour: s.textDecorationColor, tint: s.backgroundImage, colour: s.color };
    }
    span.dataset.level = keep;
    return result;
  });
  assert.equal(marks['0'].line, 'underline', 'unknown: a line');
  assert.notEqual(marks['1'].tint, 'none', 'Learning: a tint');
  assert.equal(marks['3'].colour, 'rgb(194, 24, 91)', 'Useful nouns: the custom colour as text');
  assert.equal(marks['2'].line, 'none', 'known: no line');
  assert.equal(marks['2'].tint, 'none', 'known: no tint');
  const signatures = new Set(Object.values(marks).map((m) => JSON.stringify(m)));
  assert.equal(signatures.size, 4, 'the four levels look different');

  // The counts fit one line at 375 px.
  const bar = await page.evaluate(() => {
    const stats = [...document.querySelectorAll('#bottom-bar .stat-level')];
    const tops = new Set(stats.map((s) => Math.round(s.getBoundingClientRect().top)));
    const bar = document.querySelector('#bottom-bar').getBoundingClientRect();
    return { count: stats.length, rows: tops.size, right: Math.max(...stats.map((s) => s.getBoundingClientRect().right)), width: bar.width, names: stats.map((s) => s.querySelector('.stat-name').textContent.trim()) };
  });
  assert.equal(bar.count, 4, 'one count per level');
  assert.equal(bar.rows, 1, 'the counts on one line');
  assert.ok(bar.right <= bar.width, 'the counts inside the bar');
  assert.deepEqual(bar.names, ['unknown', 'learning', 'Useful nouns', 'known'], 'each count named for screen readers');

  // The popup's status control names the levels.
  const rect = await page.evaluate((w) => window.__e2e.rect(window.__e2e.words().find((s) => s.dataset.word === w && window.__e2e.inView(s))), word);
  await page.longPress(rect.x, rect.y);
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.hl-popup-status'), { message: "the popup's status control" });
  const popupNames = await page.evaluate(() => [...window.__e2e.popup().querySelectorAll('.hl-popup-status button')].map((b) => b.textContent));
  assert.deepEqual(popupNames, ['Unknown', 'Learning', 'Useful nouns', 'Known'], 'the popup offers every level by name');
  await page.clickButton('Useful nouns', { within: '.hl-popup' });
  await page.waitFor((w) => window.__e2e.levelsOf(w)[0] === '3', { message: 'the word at Useful nouns' }, word);
  await page.clickButton('Close definition', { within: '.hl-popup' });

  // Review's grades name the levels; the digit 3 grades with the third.
  await page.clickButton('Review', { within: '.reader-toolbar' });
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-focused'), { message: 'a focused word' });
  const grades = await page.evaluate(() => [...document.querySelectorAll('.review-grades button')].map((b) => b.textContent));
  assert.deepEqual(grades, ['Unknown', 'Learning', 'Useful nouns', 'Known'], 'review grades with every level');
  const focused = await page.evaluate(() => window.__e2e.root().querySelector('.hl-focused').dataset.word);
  await page.key('3');
  await page.waitFor((w) => window.__e2e.levelsOf(w)[0] === '3', { message: 'graded with 3' }, focused);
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
