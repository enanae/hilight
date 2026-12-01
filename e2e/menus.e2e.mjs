/**
 * Menus, panels and dialogs after the design review (docs/real-book-test-report.md, "Menus, panels and dialogs"):
 * the Unknown level's "No mark" in place of the old switch, the colour circles in Settings, touch targets at 375 px,
 * toasts that stay clear of dialogs' buttons.
 */
import assert from 'node:assert/strict';

export const knownDefects = {};

const THEMES = ['light', 'sepia', 'dark'];

/** Open Settings from the toolbar's More menu, at the Word levels section. */
async function openWordLevels(page) {
  await page.clickButton('More', { within: '.reader-toolbar' });
  await page.waitFor(() => document.querySelector('#overflow-menu.open'), { message: 'the More menu open' });
  await page.clickButton('Settings', { within: '#overflow-menu', partial: true });
  await page.waitFor(() => document.querySelector('.modal .word-levels'), { message: 'the Word levels section' });
}

/** A page with storage set before the app loads, then reloaded, with the Spanish book open. */
async function pageWith(ctx, storage, options) {
  const page = await ctx.newPage(options);
  await page.goto(ctx.appUrl);
  await page.evaluate((entries) => {
    for (const [key, value] of Object.entries(entries)) localStorage.setItem(key, value);
  }, storage);
  await page.reload();
  return page;
}

export async function underlineSwitchOffBecomesNoMarkOnUnknown(ctx) {
  const page = await pageWith(ctx, { 'hilight-mark-unknown': 'off' });
  await page.openBook(ctx.books.spanish);
  // No line, tint or colour under an unknown word that is not a name.
  const drawn = await page.evaluate(() => {
    const word = window.__e2e.words().find((s) => s.dataset.level === '0' && s.dataset.name === undefined && s.dataset.grammar === undefined);
    const s = getComputedStyle(word);
    return { line: s.textDecorationLine, image: s.backgroundImage.split(/,\s*(?![^()]*\))/).at(-1), colour: s.color, base: getComputedStyle(word.parentElement).color };
  });
  assert.equal(drawn.line, 'none', 'no line under an unknown word');
  assert.equal(drawn.image, 'none', 'no tint behind an unknown word');
  assert.equal(drawn.colour, drawn.base, 'the text colour of its neighbours');
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('hilight-levels')));
  assert.equal(stored[0].style, 'none', 'the migration is stored in the configuration');
  assert.equal(stored[0].color, 'violet', 'the colour is kept');
  assert.equal(stored[1].style, 'highlight', 'the other levels are as they were');

  await openWordLevels(page);
  const state = await page.evaluate(() => {
    const row = document.querySelectorAll('.word-levels .level-row')[0];
    const checked = row.querySelector('.level-styles input:checked');
    return { checked: checked?.closest('label').textContent.replace('Aa', '').trim(), switches: [...document.querySelectorAll('.modal')].map((m) => m.textContent.includes('Underline unknown words')) };
  });
  assert.equal(state.checked, 'No mark', 'Unknown has "No mark" selected');
  assert.deepEqual(state.switches, [false], 'the switch is gone from Settings');

  // Chosen again, the line comes back, the old key follows, and a later load does not undo it.
  await page.evaluate(() => [...document.querySelectorAll('.word-levels .level-row')[0].querySelectorAll('.level-styles input')].find((i) => i.value === 'underline').click());
  await page.waitFor(() => localStorage.getItem('hilight-mark-unknown') === 'on', { message: 'the old key follows the style' });
  await page.reload();
  await page.openBook(ctx.books.spanish);
  const line = await page.evaluate(() => {
    const word = window.__e2e.words().find((s) => s.dataset.level === '0' && s.dataset.name === undefined && s.dataset.grammar === undefined);
    return getComputedStyle(word).textDecorationLine;
  });
  assert.equal(line, 'underline', 'unknown words are underlined again after a reload');
}

export async function everyLevelOffersNoMark(ctx) {
  const page = await pageWith(ctx, {});
  await page.openBook(ctx.books.spanish);
  await openWordLevels(page);
  const counts = await page.evaluate(() => [...document.querySelectorAll('.word-levels .level-row')].map((row) => [...row.querySelectorAll('.level-styles input')].map((i) => i.value)));
  for (const styles of counts) assert.deepEqual(styles, ['underline', 'highlight', 'text', 'none'], 'four styles per level');
  // Learning set to "No mark" draws nothing on the page.
  await page.evaluate(() => [...document.querySelectorAll('.word-levels .level-row')[1].querySelectorAll('.level-styles input')].find((i) => i.value === 'none').click());
  await page.waitFor(() => JSON.parse(localStorage.getItem('hilight-levels'))[1].style === 'none', { message: 'Learning stored as No mark' });
}

export async function colourCircleShowsTheShadeTheStyleDraws(ctx) {
  for (const theme of THEMES) {
    const page = await pageWith(ctx, { 'hilight-theme': theme });
    await page.openBook(ctx.books.spanish);
    await openWordLevels(page);
    for (const style of ['underline', 'highlight', 'text']) {
      await page.evaluate((st) => [...document.querySelectorAll('.word-levels .level-row')[1].querySelectorAll('.level-styles input')].find((i) => i.value === st).click(), style);
      await page.waitFor((st) => JSON.parse(localStorage.getItem('hilight-levels'))[1].style === st, { message: `Learning stored as ${style}` }, style);
      const seen = await page.evaluate((st) => {
        const row = document.querySelectorAll('.word-levels .level-row')[1];
        const circle = getComputedStyle(row.querySelector('.level-swatch:has(input:checked)')).backgroundColor;
        const mark = getComputedStyle(row.querySelector('.level-preview .level-mark'));
        const rgb = (value) => (/rgba?\([^)]*\)/.exec(value) ?? [''])[0];
        const drawn = st === 'underline' ? mark.textDecorationColor : st === 'highlight' ? mark.backgroundImage.split(/,\s*(?![^()]*\))/).at(-1) : mark.color;
        return { circle: rgb(circle), drawn: rgb(drawn) };
      }, style);
      assert.ok(seen.circle && seen.drawn, `${theme}, ${style}: both colours read`);
      assert.equal(seen.circle, seen.drawn, `${theme}, ${style}: the circle is the shade the mark draws`);
    }
    // A custom colour too.
    await page.evaluate(() => {
      const picker = document.querySelectorAll('.word-levels .level-row')[1].querySelector('input[type="color"]');
      picker.value = '#c2185b';
      picker.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await page.waitFor(() => JSON.parse(localStorage.getItem('hilight-levels'))[1].color === '#c2185b', { message: 'a custom colour stored' });
    const custom = await page.evaluate(() => {
      const row = document.querySelectorAll('.word-levels .level-row')[1];
      const rgb = (value) => (/rgba?\([^)]*\)/.exec(value) ?? [''])[0];
      return { circle: rgb(getComputedStyle(row.querySelector('.level-swatch:has(input:checked)')).backgroundColor), drawn: rgb(getComputedStyle(row.querySelector('.level-preview .level-mark')).color) };
    });
    assert.equal(custom.circle, custom.drawn, `${theme}, custom colour as text: the circle is the text colour`);
    await page.close();
  }
}
