/**
 * Edge cases: every dialog, panel, sheet and menu opened and closed by each
 * route, then where focus is and what the next key does; two surfaces at once;
 * keys typed into a text field. Desktop size (1000 x 700) unless a test says
 * phone.
 *
 * Intended behaviour, from the code, the Help dialog and the shortcut table
 * (src/app/shortcuts.ts, focus.ts, input-modality.ts):
 * - Escape closes the open surface; a dialog also closes by its close button
 *   and by a click on the backdrop; the Text sheet and the desk by a
 *   click elsewhere on the page.
 * - After a surface that was opened and closed with the pointer or a letter
 *   key, Tab means "go through the words": it starts the word-by-word mode.
 * - After a surface that was opened from a control the reader had tabbed to,
 *   focus goes back to that control (a place on the desk: the footline) and Tab goes on from there; Escape
 *   once more returns focus to the text.
 * - While a dialog or a text field has focus, letter keys type or do nothing;
 *   they never run a shortcut.
 */
import assert from 'node:assert/strict';
import { DESKTOP, PHONE, active, anyOpen, clearAll, define, firstVisibleIndex, openApp, pressedIndex, snap, tabTo } from './edge-lib.mjs';

export const knownDefects = {};

// ─── Ways to open and close each surface ───────────────────────────────

const SURFACES = {
  help: {
    open: async (page) => {
      await page.openPlace('Help');
    },
    isOpen: (s) => s.dialog === 'Help',
    // A place of the menu gives focus back to the text, where Space turns the page (readers finding 9).
    opener: 'div.epub-scroller',
    // On a computer every place opens in the column, and the footline's Close closes it (story CF2).
    closeButton: '#btn-desk',
  },
  settings: {
    open: async (page) => {
      await page.openPlace('Settings');
    },
    isOpen: (s) => s.dialog === 'Settings',
    // A place of the menu gives focus back to the text, where Space turns the page (readers finding 9).
    opener: 'div.epub-scroller',
    // On a computer every place opens in the column, and the footline's Close closes it (story CF2).
    closeButton: '#btn-desk',
  },
  text: {
    open: (page) => page.openPlace('Text'),
    isOpen: (s) => s.text,
    // A place of the menu, so the text has the focus afterwards: Page Down and the arrows scroll the book (24 Dec 2026).
    opener: 'div.epub-scroller',
    toggle: (page) => page.openPlace('Text'),
  },
  contents: {
    open: (page) => page.openPlace('Contents'),
    isOpen: (s) => s.toc,
    // A place of the menu gives focus back to the text, where Space turns the page (readers finding 9).
    opener: 'div.epub-scroller',
    // With a book open, the footline's Close closes the panel (story DD2).
    closeButton: '#btn-desk',
    toggle: (page) => page.openPlace('Contents'),
  },
  vocabulary: {
    open: (page) => page.openPlace('Vocabulary'),
    isOpen: (s) => s.vocab,
    // A place of the menu gives focus back to the text, where Space turns the page (readers finding 9).
    opener: 'div.epub-scroller',
    closeButton: '#btn-desk',
    toggle: (page) => page.openPlace('Vocabulary'),
  },
  more: {
    open: (page) => page.openDesk(),
    isOpen: (s) => s.menu,
    opener: '#btn-desk',
    toggle: (page) => page.clickButton('Close', { within: '#footline' }),
  },
};

/** A click on the page's left margin, outside every surface: the desk, the Text sheet and the side panels lie on the right. */
const clickPageMargin = (page) => page.click(10, 350);

/** After a step: the time the old fixed sleep gave, and on until nothing moves (Page.settled). */
const settle = (page) => page.settled({ atLeast: 350 });

async function closeBy(page, surface, route) {
  const s = SURFACES[surface];
  if (route === 'escape') await page.key('Escape');
  else if (route === 'button') {
    if (s.closeButton) await page.evaluate((sel) => document.querySelector(sel).click(), s.closeButton);
    else await s.toggle(page);
  } else if (route === 'outside') {
    if (surface === 'help' || surface === 'settings') await page.click(5, 350);
    else await clickPageMargin(page);
  }
  await settle(page);
}

/** Tab pressed at once after a surface closed: where did it go. */
async function tabAfter(page) {
  const expected = await firstVisibleIndex(page);
  await page.key('Tab');
  await settle(page);
  const s = await snap(page);
  return { s, expected };
}

// ─── Tests ─────────────────────────────────────────────────────────────

/** Opened with a click, closed by Escape, the surface's own button or a click outside: it is closed, focus is somewhere real, and Tab starts the words. */
export async function everySurfaceClosesByEachRouteAndTabStartsTheWords(ctx) {
  const page = await openApp(ctx);
  const problems = [];
  for (const [name, surface] of Object.entries(SURFACES)) {
    for (const route of ['escape', 'button', 'outside']) {
      // The contents panel covers the page margin: a click there is a click inside it.
      if (name === 'contents' && route === 'outside') continue;
      // A side panel has no outside to click (see sidePanelsDoNotCloseOnAClickOutside).
      if (name === 'vocabulary' && route === 'outside') continue;
      // On a computer Help and Settings open in the column beside the page (story CF2): no outside to click.
      if ((name === 'help' || name === 'settings') && route === 'outside') continue;
      const label = `${name} closed by ${route}`;
      await clearAll(page);
      await surface.open(page);
      await page.waitFor((sel) => document.querySelector(sel) !== null, {}, name === 'more' ? '#desk' : name === 'text' ? '#text-sheet.open' : name === 'contents' ? '#toc-panel.open' : name === 'vocabulary' ? '#vocab-panel.open' : 'dialog[open]');
      await settle(page);
      if (!surface.isOpen(await snap(page))) problems.push(`${label}: did not open`);
      await closeBy(page, name, route);
      const closed = await snap(page);
      if (surface.isOpen(closed)) problems.push(`${label}: still open`);
      if (closed.focus === 'none') problems.push(`${label}: focus is nowhere`);
      if (route !== 'outside' && ['help', 'settings', 'text', 'contents', 'vocabulary', 'more'].includes(name) && route === 'escape' && closed.focus !== surface.opener) {
        problems.push(`${label}: focus is on ${closed.focus}, not back on ${surface.opener}`);
      }
      const { s, expected } = await tabAfter(page);
      if (!s.popup) problems.push(`${label}: Tab did not start the word-by-word mode (focus ${s.focus})`);
      else if (s.pressed !== expected) problems.push(`${label}: Tab started at word ${s.pressed}, the first on screen is ${expected}`);
      await page.key('Escape');
    }
  }
  assert.deepEqual(problems, []);
}

/** The letter shortcuts open and close their surface; Escape closes it; focus then is on the text, so Tab starts the words. */
export async function shortcutKeysOpenAndCloseSurfacesAndTabStartsTheWords(ctx) {
  const page = await openApp(ctx);
  const problems = [];
  for (const [key, open] of [['t', (s) => s.toc], ['v', (s) => s.vocab], ['?', (s) => s.dialog === 'Help']]) {
    for (const route of ['escape', 'same key']) {
      const label = `${key} closed by ${route}`;
      await clearAll(page);
      await page.key(key);
      await settle(page);
      if (!open(await snap(page))) problems.push(`${label}: ${key} did not open it`);
      await page.key(route === 'escape' ? 'Escape' : key);
      await settle(page);
      const closed = await snap(page);
      if (open(closed)) problems.push(`${label}: still open`);
      const { s, expected } = await tabAfter(page);
      if (!s.popup || s.pressed !== expected) problems.push(`${label}: Tab did not start the words at the first word on screen (popup ${s.popup}, focus ${s.focus})`);
      await page.key('Escape');
    }
  }
  assert.deepEqual(problems, []);
}

/** Help open: the other letters, Tab, Enter and the digits do nothing to the page behind it. */
export async function keysWhileHelpIsOpenDoNothingBehindIt(ctx) {
  const page = await openApp(ctx);
  await page.key('?');
  await page.waitFor(() => document.querySelector('dialog[open]'), { message: 'Help' });
  const scroll = () => page.evaluate(() => window.__e2e.scroller().scrollTop);
  const before = await scroll();
  const counts = await page.counts();
  for (const key of ['t', 'v', 'n', 'p', 's', 'i', 'a', 'f', 'r', 'k', 'w', '1', '2', '3', 'ArrowRight', 'ArrowDown']) await page.key(key);
  await settle(page);
  const after = await snap(page);
  assert.equal(after.dialog, 'Help', 'Help is still the only surface');
  assert.ok(!after.toc && !after.vocab && !after.popup && !after.refOpen, `nothing else opened: ${JSON.stringify(after)}`);
  assert.equal(await scroll(), before, 'the page behind did not move');
  assert.deepEqual(await page.counts(), counts, 'no word changed');
  await page.key('?');
  await page.waitFor(() => !document.querySelector('dialog[open]'), { message: '? closed Help again' });
}

/** A dialog on top of an open side panel: Escape closes the dialog first, then the panel; the keys in between do not reach the panel. */
export async function dialogOverAPanelClosesInOrder(ctx) {
  const page = await openApp(ctx);
  await page.key('t');
  await page.waitFor(() => document.querySelector('#toc-panel.open'), { message: 'contents' });
  await page.key('?');
  await page.waitFor(() => document.querySelector('dialog[open]'), { message: 'help over the contents' });
  await page.key('v');
  assert.ok(!(await snap(page)).vocab, 'V does nothing behind a dialog');
  await page.key('Escape');
  await page.waitFor(() => !document.querySelector('dialog[open]'), { message: 'Escape closed Help' });
  assert.ok((await snap(page)).toc, 'the contents panel is still open');
  await page.key('Escape');
  await page.waitFor(() => !document.querySelector('#toc-panel.open'), { message: 'the second Escape closed the panel' });
}

/** Escape many times in a row, with a popup, a panel and a dialog open in turn: it ends with nothing open, no error and the book intact. */
export async function escapePressedManyTimes(ctx) {
  const page = await openApp(ctx);
  await define(page, 'casa');
  await page.key('v');
  await page.openPlace('Vocabulary');
  await page.key('?');
  const before = (await snap(page)).bookOpen;
  for (let i = 0; i < 30; i++) await page.key('Escape');
  const s = await snap(page);
  assert.ok(!anyOpen(s), `everything is closed: ${JSON.stringify(s)}`);
  assert.ok(before && s.bookOpen, 'the book is still open');
  assert.deepEqual(page.errors.filter((e) => !e.includes('Failed to load resource')), [], 'no console error (the canned 404s of unknown words are not errors)');
}

/** The desk: a click on a word only closes it. */
export async function deskClosesOnAClickInTheText(ctx) {
  const page = await openApp(ctx);
  await page.openDesk();
  await page.waitFor(() => document.querySelector('#desk'), { message: 'menu open' });
  const levelsBefore = await page.evaluate(() => window.__e2e.levelsOf('casa'));
  const word = await page.wordRect('casa', 1, { scroll: true });
  await page.click(word.x, word.y);
  await settle(page);
  assert.ok(!(await snap(page)).menu, 'a click on a word closed the desk');
  assert.deepEqual(await page.evaluate(() => window.__e2e.levelsOf('casa')), levelsBefore, 'and did not change the word');
}

/** Letter shortcuts typed while the desk is open: the desk goes when something else opens. */
export async function letterShortcutsCloseTheDesk(ctx) {
  const page = await openApp(ctx);
  await page.openDesk();
  await page.waitFor(() => document.querySelector('#desk'), { message: 'menu open' });
  await page.key('t');
  await page.waitFor(() => document.querySelector('#toc-panel.open'), { message: 'T opened the contents' });
  await settle(page);
  const s = await snap(page);
  assert.ok(s.toc);
  assert.ok(!s.menu, 'the desk closed when the contents panel opened');
  await page.key('?');
  await settle(page);
  assert.ok(!(await snap(page)).menu, 'and it is not open behind the Help dialog either');
}

/** Tab with the Text sheet open (opened by a click): the sheet and the word mode are not both open. */
export async function tabWithTheTextSheetOpenClosesItFirst(ctx) {
  const page = await openApp(ctx);
  await page.openPlace('Text');
  await page.waitFor(() => document.querySelector('#text-sheet.open'), { message: 'sheet open' });
  await page.key('Tab');
  await settle(page);
  const s = await snap(page);
  assert.ok(!s.text && !s.popup, `the sheet closed and no word mode started (${JSON.stringify(s)})`);
  await page.key('Tab');
  await settle(page);
  const second = await snap(page);
  assert.ok(second.popup && !second.text, 'a second Tab starts the words');
}

/** A click on a word with the Text sheet or the desk open: only the surface closes; the word keeps its level. */
export async function aClickOnAWordWithASheetOpenOnlyClosesIt(ctx) {
  const page = await openApp(ctx);
  const before = await page.evaluate(() => window.__e2e.levelsOf('cenaron'));
  for (const button of ['Text', 'Menu']) {
    if (button === 'Text') await page.openPlace('Text');
    else await page.openDesk();
    await settle(page);
    assert.ok(await page.evaluate(() => document.querySelector('#text-sheet.open, #desk') !== null), `${button} open`);
    // A word below the sheet's card.
    const word = await page.wordRect('cenaron', 0, { scroll: true });
    await page.click(word.x, word.y);
    await settle(page);
    const s = await snap(page);
    assert.ok(!s.text && !s.menu, `${button}: closed`);
    assert.deepEqual(await page.evaluate(() => window.__e2e.levelsOf('cenaron')), before, `${button}: the word kept its level`);
  }
  // Nothing open: the same click changes the level.
  const word = await page.wordRect('cenaron', 0, { scroll: true });
  await page.click(word.x, word.y);
  await settle(page);
  assert.notDeepEqual(await page.evaluate(() => window.__e2e.levelsOf('cenaron')), before, 'with nothing open a click changes the level');
}

/** The Text sheet's own controls are reached with Tab when the sheet was opened from the keyboard. */
export async function textSheetOpenedByKeyboardIsWalkedWithTab(ctx) {
  const page = await openApp(ctx);
  assert.ok(await tabTo(page, 'btn-desk', { shift: true }), 'Shift+Tab reaches the footline');
  await page.key('Enter');
  await page.waitFor(() => document.querySelector('#desk'), { message: 'Enter opened the desk' });
  // Tab walks the desk's places in order until Text (DD7), wherever the desk puts it.
  for (let i = 0; i < 10 && (await page.evaluate(() => document.activeElement?.textContent?.trim())) !== 'Text'; i++) await page.key('Tab');
  await page.key('Enter');
  await page.waitFor(() => document.querySelector('#text-sheet.open'), { message: 'Enter on Text opened the sheet' });
  await page.key('Tab');
  const where = await page.evaluate(() => ({ inSheet: document.activeElement?.closest('#text-sheet') !== null }));
  assert.ok(where.inSheet, `Tab goes into the sheet (focus ${await active(page)})`);
  await page.key('Escape');
  await page.waitFor(() => !document.querySelector('#text-sheet.open'), { message: 'Escape closed the sheet' });
  assert.equal(await active(page), 'div.epub-scroller', 'focus is back on the text, so that the keys scroll the book');
  assert.equal((await snap(page)).popup, false, 'no word mode started');
}

/** The side panels have no "outside": a click on the page while the vocabulary panel is open leaves it open. Whether that is wanted is a question; this records what happens. */
export async function sidePanelsDoNotCloseOnAClickOutside(ctx) {
  const page = await openApp(ctx);
  await page.key('v');
  await page.waitFor(() => document.querySelector('#vocab-panel.open'), { message: 'vocabulary' });
  await page.settled({ atLeast: 500 });
  const rect = await page.evaluate(() => window.__e2e.rect(document.querySelector('#vocab-panel')));
  await page.click(Math.max(10, rect.left / 2), 350);
  await settle(page);
  const s = await snap(page);
  assert.ok(s.vocab, 'the panel stays open after a click on the page beside it');
}

/** The practice dialog opened from the vocabulary panel with the mouse and closed with Escape twice: Tab starts the words. */
export async function practiceClosedAfterMouseUseThenTabStartsTheWords(ctx) {
  const page = await openApp(ctx);
  // Practice is opened with the mouse from the desk, its one door on the reading screen (DD5).
  await page.openPlace('Practice');
  await page.waitFor(() => document.querySelector('.practice-content:is([open], .practice-column)'), { message: 'practice' });
  await page.key('Escape');
  await page.waitFor(() => !document.querySelector('.practice-content'), { message: 'practice closed' });
  await settle(page);
  const { s } = await tabAfter(page);
  assert.ok(s.popup, `Tab starts the words (focus ${s.focus})`);
}

/** The owner's case with letter keys, now that Practice lives on the desk (DD5): L, Escape, Tab. */
export async function practiceClosedAfterShortcutKeyThenTabStartsTheWords(ctx) {
  const page = await openApp(ctx);
  await page.key('l');
  await page.waitFor(() => document.querySelector('.practice-content:is([open], .practice-column)'), { message: 'L opened practice' });
  await page.key('Escape');
  await page.waitFor(() => !document.querySelector('.practice-content'), { message: 'Escape closed practice' });
  await settle(page);
  const { s } = await tabAfter(page);
  assert.ok(s.popup, `Tab starts the words (focus ${s.focus})`);
}

/** The owner's case as seen: Tab to the footline, Space, Tab to the desk's Practice, Space, Escape, Tab. */
export async function practiceClosedAfterTabbingToTheDeskThenTabStartsTheWords(ctx) {
  const page = await openApp(ctx);
  assert.ok(await tabTo(page, 'btn-desk', { shift: true }), 'Shift+Tab reaches the footline');
  await page.key(' ');
  await page.waitFor(() => document.querySelector('#desk'), { message: 'Space opened the desk' });
  await page.key('Tab');
  assert.equal(await page.evaluate(() => document.activeElement?.textContent), 'Practice', 'Tab reaches the desk\'s Practice');
  await page.key(' ');
  await page.waitFor(() => document.querySelector('.practice-content:is([open], .practice-column)'), { message: 'practice open' });
  await page.key('Escape');
  await page.waitFor(() => !document.querySelector('.practice-content'), { message: 'practice closed' });
  await settle(page);
  assert.equal(await active(page), 'div.epub-scroller', 'focus is back on the text');
  const { s } = await tabAfter(page);
  assert.ok(s.popup, `Tab starts the words (focus is on ${s.focus})`);
}

/** After that case focus is on the text, a further Escape keeps it there, and Tab then starts the words. */
export async function secondEscapeOnTheFootlineReturnsToTheText(ctx) {
  const page = await openApp(ctx);
  assert.ok(await tabTo(page, 'btn-desk', { shift: true }), 'Shift+Tab reaches the footline');
  await page.key(' ');
  await page.waitFor(() => document.querySelector('#desk'), { message: 'desk open' });
  await page.key(' ');
  await page.waitFor(() => document.querySelector('#vocab-panel.open'), { message: 'panel open' });
  await page.settled({ atLeast: 400 });
  await page.key('Escape');
  await page.waitFor(() => !document.querySelector('#vocab-panel.open'), { message: 'panel closed' });
  await settle(page);
  assert.equal(await active(page), 'div.epub-scroller', 'focus is back on the text');
  await page.key('Escape');
  await settle(page);
  assert.notEqual(await active(page), '#btn-desk', 'a second Escape took focus off the button');
  await page.key('Tab');
  await settle(page);
  assert.ok((await snap(page)).popup, 'Tab starts the words');
}

/** Typing in the vocabulary panel's search: every letter lands in the field and no shortcut runs. */
export async function lettersTypedInTheSearchFieldDoNotRunShortcuts(ctx) {
  const page = await openApp(ctx);
  await page.key('v');
  await page.waitFor(() => document.querySelector('#vocab-panel.open'), { message: 'vocabulary' });
  await page.settled({ atLeast: 500 });
  await page.evaluate(() => document.querySelector('.vocab-search').focus());
  const counts = await page.counts();
  const typed = 'ktvfrw?n p1 ';
  for (const ch of typed) await page.key(ch);
  const result = await page.evaluate(() => document.querySelector('.vocab-search').value);
  assert.equal(result, typed, 'every key went into the field');
  const s = await snap(page);
  assert.ok(s.vocab && !s.toc && !s.dialog && !s.popup && !s.focusMode && !s.refOpen, `no shortcut ran: ${JSON.stringify(s)}`);
  assert.deepEqual(await page.counts(), counts, 'no word was marked (K would mark the chapter known)');
  // Escape goes back one step at a time (R19): it clears the field, then leaves it, then closes the panel.
  await page.key('Escape');
  await page.waitFor(() => document.querySelector('.vocab-search').value === '', { message: 'Escape cleared the field' });
  assert.ok(await page.evaluate(() => document.querySelector('#vocab-panel.open') !== null), 'Vocabulary is still open');
  await page.key('Escape');
  await page.waitFor(() => document.activeElement !== document.querySelector('.vocab-search'), { message: 'Escape left the field' });
  await page.key('Escape');
  await page.waitFor(() => !document.querySelector('#vocab-panel.open'), { message: 'Escape then closed the panel' });
}

/** Typing in the Fix tab's "Look it up as" field: the keys type, the word keeps its level and the popup stays on its word. */
export async function lettersTypedInTheDictionaryFormFieldDoNotRunShortcuts(ctx) {
  const page = await openApp(ctx);
  await define(page, 'casa');
  await page.clickButton('Fix', { within: '.hl-popup' });
  await page.clickButton('Definition', { within: '.hl-popup', partial: true });
  // Under the definitions, below the card's fold on a laptop: scrolled to first.
  await page.clickButton('If no definition fits, look it up as another word', { within: '.hl-popup', partial: true, reveal: true });
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.word-fix-input'), { message: 'the field' });
  await page.evaluate(() => {
    const input = window.__e2e.popup().querySelector('.word-fix-input');
    input.focus();
    input.select();
  });
  const index = await pressedIndex(page);
  const level = await page.evaluate(() => window.__e2e.levelsOf('casa'));
  const typed = 'n i s a 1 2 3 p ? Z';
  for (const ch of typed) await page.key(ch);
  const value = await page.evaluate(() => window.__e2e.popup().querySelector('.word-fix-input').value);
  assert.equal(value, typed, 'every key went into the field');
  assert.equal(await pressedIndex(page), index, 'the popup stayed on its word');
  assert.deepEqual(await page.evaluate(() => window.__e2e.levelsOf('casa')), level, 'no digit marked the word');
  assert.equal(await page.evaluate(() => window.__e2e.words('casa')[0].dataset.name), undefined, 'I did not make it a name');
}

/** The popup is open and the vocabulary panel is opened by its button: the panel opens and the popup is not left over a closed word. */
export async function popupThenPanelButton(ctx) {
  const page = await openApp(ctx);
  await define(page, 'casa');
  await page.openPlace('Vocabulary');
  await page.waitFor(() => document.querySelector('#vocab-panel.open'), { message: 'panel open' });
  await settle(page);
  const s = await snap(page);
  // Either the popup went (a click outside it) or it stays on its word: never a popup with no word in focus.
  assert.ok(!s.popup || s.pressed >= 0, `a popup with no word in focus: ${JSON.stringify(s)}`);
  await page.key('Escape');
  await settle(page);
  const t = await snap(page);
  assert.ok(!t.popup, 'the popup is gone after Escape');
}

/** The vocabulary panel open and a long press on a word: both are open, the digits mark the word, Escape closes the popup before the panel. */
export async function longPressThroughAnOpenPanel(ctx) {
  const page = await openApp(ctx);
  await page.key('v');
  await page.waitFor(() => document.querySelector('#vocab-panel.open'), { message: 'vocabulary' });
  await page.settled({ atLeast: 500 });
  await define(page, 'casa');
  let s = await snap(page);
  assert.ok(s.vocab && s.popup, 'both are open');
  await page.key('2');
  await page.waitFor(() => window.__e2e.levelsOf('casa')[0] === '1', { message: '2 marked the word' });
  await page.key('Escape');
  await settle(page);
  s = await snap(page);
  assert.ok(s.vocab && !s.popup, 'the first Escape closes the popup only');
  await page.key('Escape');
  await settle(page);
  assert.ok(!(await snap(page)).vocab, 'the second closes the panel');
}

/** Keys pressed with a popup open that belong to the page behind (T, V, F, K, W, ?): nothing happens, as the Help dialog says. */
export async function panelKeysWithAPopupOpenDoNothing(ctx) {
  const page = await openApp(ctx);
  await define(page, 'casa');
  const index = await pressedIndex(page);
  const counts = await page.counts();
  // The page's own letters (Contents, Mark the chapter known, a second book) do nothing while a word is open. T, V, F
  // and W press the panel's own buttons since 15 Dec (keyboard.e2e.mjs keyboardPressesTheWordPanelButtonsAndOpensSort).
  for (const key of ['?', 'k', 'r']) await page.key(key);
  await settle(page);
  const s = await snap(page);
  assert.ok(s.popup && s.pressed === index, 'the popup is on its word');
  assert.ok(!s.toc && !s.vocab && !s.dialog && !s.focusMode && !s.refOpen && s.bookOpen, `nothing else changed: ${JSON.stringify(s)}`);
  assert.deepEqual(await page.counts(), counts);
}

/** On a phone: the same Escape order with the sheet and a panel. */
export async function phoneSheetAndPanel(ctx) {
  const page = await openApp(ctx, PHONE);
  await page.openPlace('Vocabulary');
  await page.waitFor(() => document.querySelector('#vocab-panel.open'), { message: 'panel' });
  await page.key('Escape');
  await page.waitFor(() => !document.querySelector('#vocab-panel.open'), { message: 'panel closed' });
  await settle(page);
  const rect = await page.wordRect('casa', 1, { scroll: true });
  await page.longPress(rect.x, rect.y);
  await page.waitFor(() => window.__e2e.popup()?.classList.contains('hl-popup-sheet'), { message: 'sheet' });
  await page.key('Escape');
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'sheet closed by Escape' });
  assert.deepEqual(page.errors.filter((e) => !e.includes('Failed to load resource')), [], 'no console error (the canned 404s of unknown words are not errors)');
}
