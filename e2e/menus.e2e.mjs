/**
 * Menus, panels and dialogs after the design review (docs/real-book-test-report.md, "Menus, panels and dialogs"):
 * the Unknown level's "No mark" in place of the old switch, the colour circles in Settings, touch targets at 375 px,
 * toasts that stay clear of dialogs' buttons.
 */
import assert from 'node:assert/strict';
import { openSettingsAt } from './lib/settings.mjs';

/** These tests were written for the settings that tests started with before 7 Dec 2026 (a tap changes the level; move-on and the bottom toolbar off), not a new reader's: see newPage in run.mjs. */
export const startsWithOldSettings = true;

export const knownDefects = {};

const THEMES = ['light', 'sepia', 'dark'];

/** Open Settings at Try on your book → Marks, with the card of the level at `index` open; its editor gets the id "open-level" (and an editor opened before loses it). */
async function openLevel(page, index) {
  if (!(await page.evaluate(() => document.querySelector('.level-cards')))) await openSettingsAt(page, 'try', 'marks');
  const name = await page.evaluate((i) => document.querySelectorAll('.level-card')[i].getAttribute('aria-label'), index);
  await page.evaluate((n) => window.__e2e.button(`Change ${n}`).scrollIntoView({ block: 'center' }), name);
  // "Change" opens and closes the card: a card already open is left open.
  const open = await page.evaluate((i) => document.querySelectorAll('.level-card')[i].querySelector('.level-editor') !== null, index);
  if (!open) await page.clickButton(`Change ${name}`);
  await page.waitFor((i) => {
    const editor = document.querySelectorAll('.level-card')[i]?.querySelector('.level-editor');
    // Several cards can be open at once: only the one just opened is "open-level".
    if (editor) {
      document.getElementById('open-level')?.removeAttribute('id');
      editor.id = 'open-level';
    }
    return editor;
  }, { message: `${name} open` }, index);
}

/** Pick a style or colour in the open level by its value. */
const pick = (page, value) => page.evaluate((v) => document.querySelector(`#open-level input[value="${v}"]`).click(), value);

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

  await openLevel(page, 0);
  const state = await page.evaluate(() => {
    const checked = document.querySelector('#open-level .level-styles input:checked');
    return { checked: checked?.getAttribute('aria-label'), switches: [...document.querySelectorAll('.modal')].map((m) => m.textContent.includes('Underline unknown words')) };
  });
  assert.equal(state.checked, 'No mark', 'Unknown has "No mark" selected');
  assert.deepEqual(state.switches, [false], 'the switch is gone from Settings');

  // Chosen again, the line comes back, the old key follows, and a later load does not undo it.
  await pick(page, 'underline');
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
  for (const index of [0, 1, 2]) {
    await openLevel(page, index);
    const styles = await page.evaluate(() => [...document.querySelectorAll('#open-level .level-styles input')].map((i) => i.value));
    assert.deepEqual(styles, ['underline', 'highlight', 'text', 'none'], 'four styles per level');
  }
  // Learning set to "No mark" draws nothing on the page.
  await openLevel(page, 1);
  await pick(page, 'none');
  await page.waitFor(() => JSON.parse(localStorage.getItem('hilight-levels'))[1].style === 'none', { message: 'Learning stored as No mark' });
}

export async function colourCircleShowsTheShadeTheStyleDraws(ctx) {
  for (const theme of THEMES) {
    const page = await pageWith(ctx, { 'hilight-theme': theme });
    await page.openBook(ctx.books.spanish);
    await openLevel(page, 1);
    for (const style of ['underline', 'highlight', 'text']) {
      await pick(page, style);
      await page.waitFor((st) => JSON.parse(localStorage.getItem('hilight-levels'))[1].style === st, { message: `Learning stored as ${style}` }, style);
      const seen = await page.evaluate((st) => {
        const card = document.querySelectorAll('.level-card')[1];
        const circle = getComputedStyle(card.querySelector('.level-swatch:has(input:checked)')).backgroundColor;
        const mark = getComputedStyle(card.querySelector('.level-card-word .level-mark'));
        const rgb = (value) => (/rgba?\([^)]*\)/.exec(value) ?? [''])[0];
        const drawn = st === 'underline' ? mark.textDecorationColor : st === 'highlight' ? mark.backgroundImage.split(/,\s*(?![^()]*\))/).at(-1) : mark.color;
        return { circle: rgb(circle), drawn: rgb(drawn) };
      }, style);
      assert.ok(seen.circle && seen.drawn, `${theme}, ${style}: both colours read`);
      assert.equal(seen.circle, seen.drawn, `${theme}, ${style}: the circle is the shade the mark draws`);
    }
    await page.close();
  }
}

/**
 * Story M2: every option of every menu can be pressed where it opens, at phone size and held sideways: none sits
 * under the tab bar or past the screen's foot. Each pill is scrolled to the foot of what can be seen first, where the
 * menus used to open under the tab bar. The start page's languages, Settings › Study, and Practice settings.
 */
export async function everyMenuOptionCanBePressedWhereItOpens(ctx) {
  for (const size of [{ width: 375, height: 812 }, { width: 812, height: 375 }]) {
    const where = `${size.width}×${size.height}`;
    const page = await ctx.newPage(size);
    await page.goto(ctx.appUrl);
    await page.waitFor(() => document.querySelector('.ink-pill'), { message: `${where}: the start page's language menu` });
    await assertMenusPressable(page, 'body', `${where} start page`);
    await page.openBook(ctx.books.spanish);
    await openSettingsAt(page, 'study');
    await assertMenusPressable(page, '.book-page', `${where} Study`);
    await page.clickButton('Close', { within: '.modal' });
    await page.waitFor(() => document.querySelector('.modal') === null, { message: 'Settings closed' });
    for (const word of ['casa', 'hablaba']) {
      const rect = await page.wordRect(word, 0, { scroll: true });
      await page.click(rect.x, rect.y);
      await page.waitFor((w) => window.__e2e.levelsOf(w)[0] === '1', { message: `${where}: "${word}" set to learning` }, word);
    }
    await page.tapOutsidePopup().catch(() => {});
    await page.key('l').catch(() => {});
    await page.evaluate(() => {
      if (!document.querySelector('.practice-content')) document.querySelector('#btn-practice')?.click();
    });
    await page.waitFor(() => document.querySelector('.practice-content:is([open], .practice-column) .practice-sources'), { message: `${where}: practice` });
    // On a short screen Start stays at the dialog's foot (story M3): the button is scrolled up from under it first.
    await page.evaluate(() => window.__e2e.button('Practice settings', '.practice-content').scrollIntoView({ block: 'center' }));
    await page.clickButton('Practice settings', { within: '.practice-content' });
    await page.waitFor(() => document.querySelector('#practice-settings .ink-pill'), { message: `${where}: practice settings` });
    await assertMenusPressable(page, '#practice-settings', `${where} Practice settings`);
  }
}

/** Open each menu inside `within` in turn, with its pill at the foot of what can be seen, and press-test every option. */
async function assertMenusPressable(page, within, label) {
  const pills = await page.evaluate((w) => document.querySelector(w).querySelectorAll('.ink-pill').length, within);
  assert.ok(pills > 0, `${label}: has menus`);
  for (let i = 0; i < pills; i += 1) {
    await page.evaluate((w, n) => document.querySelector(w).querySelectorAll('.ink-pill')[n].scrollIntoView({ block: 'end' }), within, i);
    await page.evaluate((w, n) => document.querySelector(w).querySelectorAll('.ink-pill')[n].click(), within, i);
    await page.waitFor(() => document.querySelector('.ink-menu'), { message: `${label}: menu ${i} open` });
    const hidden = await page.evaluate(() => {
      const menu = document.querySelector('.ink-menu');
      const out = [];
      for (const option of menu.querySelectorAll('[role="menuitemradio"]')) {
        // Only the menu scrolls: the page behind stays where it was.
        menu.scrollTop = option.offsetTop - menu.clientHeight / 2;
        const r = option.getBoundingClientRect();
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        if (!option.contains(hit)) out.push(option.textContent);
      }
      return out;
    });
    assert.deepEqual(hidden, [], `${label}: menu ${i} has options that cannot be pressed`);
    await page.key('Escape');
    await page.waitFor(() => !document.querySelector('.ink-menu'), { message: `${label}: menu closed` });
  }
}
