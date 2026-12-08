/** The keyboard at desktop size: reaching the footline and the desk, the contents panel, and the word-by-word mode by keys. */
import assert from 'node:assert/strict';
import { raiseNotice } from './lib/toasts.mjs';

/** These tests were written for the settings that tests started with before 7 Dec 2026 (a tap changes the level; move-on and the bottom toolbar off), not a new reader's: see newPage in run.mjs. */
export const startsWithOldSettings = true;

const activeId = (page) => page.evaluate(() => document.activeElement?.id ?? document.activeElement?.tagName ?? null);

export async function keyboardToolbarContentsAndReview(ctx) {
  const page = await ctx.newPage({ width: 1000, height: 700, mobile: false });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);

  // From the text, Shift+Tab goes back to the footline (a plain Tab opens the first word, see Help); Shift+Tab again
  // reaches the book's name at the top.
  let reached = false;
  for (let i = 0; i < 25 && !reached; i++) {
    await page.key('Tab', { shift: true });
    reached = (await activeId(page)) === 'btn-desk';
  }
  assert.ok(reached, `Shift+Tab reaches the footline (focus is on ${await activeId(page)})`);

  // Enter opens the desk on its first place; Tab moves along the places; Escape closes it, back on the footline.
  await page.key('Enter');
  await page.waitFor(() => document.querySelector('#desk') && document.activeElement?.textContent === 'Vocabulary', { message: 'Enter opened the desk on Vocabulary' });
  // Vocabulary, Practice, Sort, Text, then Contents (the menu's order since guidelines Group 2).
  for (let i = 0; i < 4; i++) await page.key('Tab');
  assert.equal(await page.evaluate(() => document.activeElement?.textContent), 'Contents', 'Tab moves along the places');
  await page.key('Escape');
  await page.waitFor(() => document.querySelector('#desk') === null, { message: 'Escape closed the desk' });
  assert.equal(await activeId(page), 'btn-desk', 'focus is back on the footline');

  // A place opens Contents; Escape closes it, with focus back on the footline (from where Enter means the page again).
  await page.key('Tab', { shift: true });
  await page.key('Tab');
  await page.key('Enter');
  await page.waitFor(() => document.querySelector('#desk'), { message: 'the desk open again' });
  for (let i = 0; i < 4; i++) await page.key('Tab');
  await page.key('Enter');
  await page.waitFor(() => document.querySelector('#toc-panel.open'), { message: 'Enter opened the contents' });
  assert.equal(await page.evaluate(() => document.querySelector('#btn-desk').getAttribute('aria-label')), 'Close');
  await page.key('Escape');
  await page.waitFor(() => !document.querySelector('#toc-panel.open'), { message: 'Escape closed the contents' });
  assert.equal(await activeId(page), 'btn-desk', 'focus is back on the footline');

  await page.key('t');
  await page.waitFor(() => document.querySelector('#toc-panel.open'), { message: '"t" opened the contents' });
  await page.key('t');
  await page.waitFor(() => !document.querySelector('#toc-panel.open'), { message: '"t" closed the contents' });

  // Focus back on the text, then Tab opens the first word and 3 marks the word in focus, which stays in focus.
  await page.evaluate(() => document.activeElement?.blur());
  await page.startStepping();
  const pressedIndex = () => window.__e2e.words().findIndex((s) => s.classList.contains('hl-pressed'));
  const focused = await page.waitFor(() => {
    const f = window.__e2e.root().querySelector('.hl-pressed');
    return f && window.__e2e.popup() ? { index: window.__e2e.words().indexOf(f), level: f.dataset.level, inView: window.__e2e.inView(f, true) } : null;
  }, { message: 'Tab started the word-by-word mode' });
  assert.equal(focused.level, '0');
  assert.ok(focused.inView, 'the word in focus is on screen');
  await page.key('3');
  await page.waitFor((i) => window.__e2e.words()[i].dataset.level === '2', { message: '3 made the word known' }, focused.index);
  assert.equal(await page.evaluate(pressedIndex), focused.index, '3 stays on the word');
  await page.key('ArrowRight');
  await page.waitFor((i) => {
    const f = window.__e2e.root().querySelector('.hl-pressed');
    return f && window.__e2e.words().indexOf(f) > i;
  }, { message: 'the right arrow moved to the next word' }, focused.index);
  await page.key('Escape');
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-pressed') === null && window.__e2e.popup() === null, { message: 'Escape ended the mode' });
}

/**
 * Marking from the keyboard with the definition open (popup-keys.ts): after a
 * long press, 2 marks the word and stays on it without moving the page;
 * N opens the next word that is not known; Shift+3 marks that one and opens
 * the one after it. The Shift+3 is sent as a German layout sends it ("§" on
 * the key Digit3): the key's place decides, not the character.
 */
export async function keyboardMarksFromDefinition(ctx) {
  const page = await ctx.newPage({ width: 1000, height: 700, mobile: false });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  const scrollTop = () => page.evaluate(() => window.__e2e.scroller().scrollTop);
  /** The pressed word's index among the word spans, or -1. */
  const pressedIndex = () => page.evaluate(() => window.__e2e.words().findIndex((s) => s.classList.contains('hl-pressed')));
  const longPressCasa = async () => {
    const rect = await page.wordRect('casa', 0, { scroll: true });
    await page.longPress(rect.x, rect.y);
    await page.waitFor(() => window.__e2e.popupLabel() === 'Definition of casa', { message: 'the popup for casa' });
    return pressedIndex();
  };

  const casa = await longPressCasa();
  const before = await scrollTop();
  await page.key('2');
  await page.waitFor((i) => window.__e2e.popup() !== null && window.__e2e.words()[i].dataset.level === '1', { message: '2 marked casa as learning and stayed' }, casa);
  assert.equal(await pressedIndex(), casa, 'the popup stays on casa');
  assert.equal(await scrollTop(), before, 'the page did not scroll');

  // The next word the mode stops at: not a name, not a grammar word, not known.
  const expected = await page.evaluate((from) => {
    const words = window.__e2e.words();
    return words.findIndex((s, i) => i > from && s.dataset.name === undefined && s.dataset.grammar === undefined && s.dataset.level !== '2');
  }, casa);
  await page.key('n');
  await page.waitFor((i) => window.__e2e.words()[i].classList.contains('hl-pressed') && window.__e2e.popup() !== null, { message: 'N opened the next word' }, expected);
  assert.equal(await scrollTop(), before, 'N did not scroll to a word on screen');

  const levelBefore = await page.evaluate((i) => window.__e2e.words()[i].dataset.level, expected);
  assert.notEqual(levelBefore, '2');
  await page.session.send('Input.dispatchKeyEvent', { type: 'keyDown', key: '§', code: 'Digit3', windowsVirtualKeyCode: 51, modifiers: 8, text: '§' });
  await page.session.send('Input.dispatchKeyEvent', { type: 'keyUp', key: '§', code: 'Digit3', windowsVirtualKeyCode: 51, modifiers: 8 });
  await page.waitFor((i) => window.__e2e.words()[i].dataset.level === '2', { message: 'Shift+3 made the word known' }, expected);
  const after = await page.waitFor((i) => {
    const at = window.__e2e.words().findIndex((s) => s.classList.contains('hl-pressed'));
    return at > i && window.__e2e.popup() !== null ? at : null;
  }, { message: 'Shift+3 opened the word after it' }, expected);
  assert.ok(after > expected);
}

/** Settings, a modal <dialog>, by keyboard: focus moves in, Tab stays in, Escape closes and focus goes back to the opener (or to More when it was a menu item). */
export async function keyboardDialogFocus(ctx) {
  const page = await ctx.newPage({ width: 1000, height: 700, mobile: false });
  await page.goto(ctx.appUrl);
  const inDialog = () => page.evaluate(() => document.activeElement?.closest('dialog[open]') !== null);
  // Past the dialog's last control Tab goes to the browser's own toolbar and from there back into the dialog: never to the page.
  const where = () => page.evaluate(() => {
    const a = document.activeElement;
    if (a?.closest('dialog[open]')) return 'dialog';
    return !document.hasFocus() ? 'browser' : `page: ${a?.outerHTML.slice(0, 80)}`;
  });

  let reached = false;
  for (let i = 0; i < 15 && !reached; i++) {
    await page.key('Tab');
    reached = (await activeId(page)) === 'btn-settings';
  }
  assert.ok(reached, `Tab reaches the Settings button (focus is on ${await activeId(page)})`);
  await page.key('Enter');
  await page.waitFor(() => document.querySelector('dialog[open]')?.matches(':modal'), { message: 'Enter opened Settings as a modal dialog' });
  // The Close in the frame's last row (round E), named by its text.
  assert.equal(await page.evaluate(() => { const a = document.activeElement; return a?.getAttribute('aria-label') ?? a?.textContent.trim(); }), 'Close', 'focus starts on the close button');
  const visits = [];
  for (let i = 0; i < 40; i++) {
    await page.key('Tab', { shift: i >= 20 });
    visits.push(await where());
    assert.ok(!visits.at(-1).startsWith('page'), `Tab ${i + 1} kept focus off the page behind the dialog (${visits.at(-1)})`);
  }
  assert.ok(visits.indexOf('dialog', visits.indexOf('browser')) > 0, 'after the browser\'s toolbar, Tab came back into the dialog');
  await page.key('Escape');
  await page.waitFor(() => document.querySelector('dialog') === null, { message: 'Escape closed Settings' });
  assert.equal(await activeId(page), 'btn-settings', 'focus is back on the Settings button');

  // Opened from a place on the desk, which closes: focus goes back to the footline.
  await page.openBook(ctx.books.spanish);
  reached = false;
  for (let i = 0; i < 25 && !reached; i++) {
    await page.key('Tab', { shift: true });
    reached = (await activeId(page)) === 'btn-desk';
  }
  assert.ok(reached, `Shift+Tab reaches the footline (focus is on ${await activeId(page)})`);
  await page.key('Enter');
  await page.waitFor(() => document.querySelector('#desk'), { message: 'Enter opened the desk' });
  reached = false;
  for (let i = 0; i < 10 && !reached; i++) {
    await page.key('Tab');
    reached = (await page.evaluate(() => document.activeElement?.textContent)) === 'Settings';
  }
  assert.ok(reached, `Tab reaches the desk's Settings (focus is on ${await activeId(page)})`);
  await page.key('Enter');
  await page.waitFor(() => document.querySelector('dialog[open]'), { message: 'the menu item opened Settings' });
  assert.ok(await inDialog(), 'focus is inside the dialog');
  await page.key('Escape');
  await page.waitFor(() => document.querySelector('dialog') === null, { message: 'Escape closed Settings' });
  assert.equal(await activeId(page), 'btn-desk', `focus is back on the footline (${await page.evaluate(() => document.activeElement?.outerHTML.slice(0, 120))})`);
}

/** The page behind a modal dialog is inert, so a toast that appears while Settings is open is shown inside the dialog, where it can be reached. */
export async function dialogShowsToasts(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.clickButton('Settings');
  await page.waitFor(() => document.querySelector('dialog[open]'), { message: 'Settings open' });
  await raiseNotice(page);
  const shown = await page.waitFor(() => {
    const toast = document.querySelector('dialog[open] .notice-toast');
    if (!toast) return null;
    const r = toast.getBoundingClientRect();
    const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    const pageCopy = document.querySelector('.app > .toast-area');
    return { onTop: toast.contains(hit), pageCopyHidden: getComputedStyle(pageCopy).display === 'none' };
  }, { message: 'the toast inside the dialog' });
  assert.ok(shown.onTop, 'the toast is drawn above the dialog and takes taps');
  assert.ok(shown.pageCopyHidden, "the page's own copy of the toasts is hidden behind the dialog");
}

/** RT7: the desk opened with the mouse takes the arrows and Tab; Shift+Tab from the book's name reaches the footline, not the book's end; Enter on Note goes into the box. */
export async function keyboardReachesTheDeskAndTheNoteBox(ctx) {
  const page = await ctx.newPage({ width: 1000, height: 700, mobile: false });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  const focused = () => page.evaluate(() => ({ id: document.activeElement?.id ?? '', text: document.activeElement?.textContent ?? '', cls: String(document.activeElement?.className ?? '') }));

  // Shift+Tab from the book's name: the footline, and the page stays where it was.
  await page.evaluate(() => document.querySelector('#btn-shelf').focus());
  const top = await page.evaluate(() => document.querySelector('.epub-scroller').scrollTop);
  await page.key('Tab', { shift: true });
  assert.equal((await focused()).id, 'btn-desk', 'Shift+Tab from the title reaches the footline');
  assert.equal(await page.evaluate(() => document.querySelector('.epub-scroller').scrollTop), top, 'the page did not move');

  // The desk opened with the mouse: an arrow takes its first place, the arrows move on, Tab goes round to the footline.
  await page.evaluate(() => document.activeElement.blur());
  await page.clickButton('Menu');
  await page.waitFor(() => document.querySelector('#desk'), { message: 'the desk' });
  await page.key('ArrowUp');
  assert.equal((await focused()).text, 'Vocabulary', 'an arrow takes the first place');
  await page.key('ArrowUp');
  assert.equal((await focused()).text, 'Practice', 'the up arrow moves on, up the list');
  await page.key('ArrowDown');
  assert.ok((await focused()).cls.includes('desk-place'), 'the down arrow stays on the desk');
  await page.key('End');
  await page.key('Tab');
  assert.equal((await focused()).id, 'btn-desk', 'Tab from the last place goes to the footline');
  assert.ok(await page.evaluate(() => document.querySelector('#desk') !== null), 'the desk stays open');
  await page.key('Escape');

  // Enter on the Note tab goes into the box.
  await page.evaluate(() => document.activeElement?.blur());
  await page.key('Tab');
  await page.waitFor(() => window.__e2e.popup() !== null, { message: 'a word open' });
  await page.evaluate(() => [...window.__e2e.popup().querySelectorAll('[role="tab"]')].find((t) => t.textContent === 'Note').click());
  await page.waitFor(() => window.__e2e.popup().querySelector('.note-tab-field'), { message: 'the note box' });
  await page.evaluate(() => window.__e2e.popup().querySelector('[role="tab"][aria-selected="true"]').focus());
  await page.key('Enter');
  assert.ok((await focused()).cls.includes('note-tab-field'), `Enter on Note goes into the box (${(await focused()).cls})`);
  await page.close();
}

/** M1: Shift+Tab from the page goes to the footline, past a link far down in the text, and the page stays where it is. */
export async function shiftTabFromThePageSkipsTheLinksInTheText(ctx) {
  const page = await ctx.newPage({ width: 1000, height: 700, mobile: false });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await page.evaluate(() => {
    const root = window.__e2e.root();
    const blocks = root.querySelectorAll('p');
    const link = document.createElement('a');
    link.href = '#note-1';
    link.textContent = '1';
    link.id = 'e2e-far-link';
    blocks[blocks.length - 1].append(link);
  });
  const top = await page.evaluate(() => document.querySelector('.epub-scroller').scrollTop);
  await page.key('Tab', { shift: true });
  assert.equal(await activeId(page), 'btn-desk', 'Shift+Tab from the page reaches the footline');
  await page.key('Tab', { shift: true });
  assert.equal(await activeId(page), 'btn-shelf', 'then the book’s name');
  await page.key('Tab', { shift: true });
  assert.equal(await activeId(page), 'btn-desk', 'and round to the footline, not into the text');
  await page.key('Tab', { shift: true });
  await page.key('Tab');
  assert.equal(await activeId(page), 'btn-desk', 'Tab from the book’s name goes to the footline');
  assert.equal(await page.evaluate(() => document.querySelector('.epub-scroller').scrollTop), top, 'the page did not move');
  // Enter on the focused footline opens the desk.
  await page.key('Enter');
  await page.waitFor(() => document.querySelector('#desk'), { message: 'Enter opened the desk' });
  await page.close();
}
