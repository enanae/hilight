/** The keyboard at desktop size: reaching the footline and the desk, the contents panel, and the word-by-word mode by keys. */
import assert from 'node:assert/strict';
import LAYOUTS from '../tools/keyboard/layouts.json' with { type: 'json' };
import { raiseNotice } from './lib/toasts.mjs';

const activeId = (page) => page.evaluate(() => document.activeElement?.id ?? document.activeElement?.tagName ?? null);

export async function keyboardToolbarContentsAndReview(ctx) {
  // "Go to the next word after marking" off: this test follows the word staying put after a level.
  const page = await ctx.newPage({ width: 1000, height: 700, mobile: false, moveOn: false });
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
  // Vocabulary, Practice, Sort, Text, Word panel, then Contents (the menu's order since guidelines Group 2).
  for (let i = 0; i < 5; i++) await page.key('Tab');
  assert.equal(await page.evaluate(() => document.activeElement?.textContent), 'Contents', 'Tab moves along the places');
  await page.key('Escape');
  await page.waitFor(() => document.querySelector('#desk') === null, { message: 'Escape closed the desk' });
  assert.equal(await activeId(page), 'btn-desk', 'focus is back on the footline');

  // A place opens Contents; Escape closes it, with focus back on the footline (from where Enter means the page again).
  await page.key('Tab', { shift: true });
  await page.key('Tab');
  await page.key('Enter');
  await page.waitFor(() => document.querySelector('#desk'), { message: 'the desk open again' });
  for (let i = 0; i < 5; i++) await page.key('Tab');
  await page.key('Enter');
  await page.waitFor(() => document.querySelector('#toc-panel.open'), { message: 'Enter opened the contents' });
  assert.equal(await page.evaluate(() => document.querySelector('#btn-desk').getAttribute('aria-label')), 'Close');
  await page.key('Escape');
  await page.waitFor(() => !document.querySelector('#toc-panel.open'), { message: 'Escape closed the contents' });
  // A place of the menu closed: focus is back on the text, so that Space turns the page (readers finding 9).
  assert.ok(await page.evaluate(() => document.activeElement?.matches('.epub-scroller')), 'focus is back on the text');
  const top = await page.evaluate(() => window.__e2e.scroller().scrollTop);
  await page.key(' ');
  await page.waitFor((t) => window.__e2e.scroller().scrollTop > t, { message: 'Space turned the page' }, top);
  assert.equal(await page.evaluate(() => document.querySelector('#desk')), null, 'Space did not open the menu');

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
  // "Go to the next word after marking" off: this test follows the word staying put after a level.
  const page = await ctx.newPage({ width: 1000, height: 700, mobile: false, moveOn: false });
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
  // Opened from the keyboard, focus starts on the place's first choice (Ane, 17 Dec), its first row, not on Close.
  await page.waitFor(() => document.activeElement?.matches('.settings-row, .settings-row-page') && document.activeElement.closest('dialog[open]') !== null, { message: "focus starts on Settings' first row once it has loaded" });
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

  // Opened from a place on the desk, which closes: focus goes back to the text.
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
  assert.ok(await page.evaluate(() => document.activeElement?.matches('.epub-scroller')), `focus is back on the text (${await page.evaluate(() => document.activeElement?.outerHTML.slice(0, 120))})`);
}

/** A message that comes just before Settings takes the place of its "Loading" frame is said in Settings (26 Dec 2026: it was in neither live region). */
export async function aMessageThatComesAsSettingsHasLoadedIsSaid(ctx) {
  const page = await ctx.newPage();
  const letGo = page.holdRequests('/SettingsBook-');
  await page.goto(ctx.appUrl);
  await page.clickButton('Settings');
  await page.waitFor(() => document.querySelector('dialog[open] .hl-ph-line') && document.querySelector('dialog[open] .toast-area'), { message: 'the Loading frame of Settings' });
  letGo();
  await raiseNotice(page);
  await page.waitFor(() => document.querySelector('dialog[open]') && !document.querySelector('dialog[open] .hl-ph-line'), { message: 'Settings loaded' });
  await page.waitFor(() => /Only one book can open at a time/.test(document.querySelector('dialog[open] [aria-live="polite"]')?.textContent ?? ''), { message: 'the message said in Settings' });
}

/** The page behind a modal dialog is inert, so a toast that appears while Settings is open is shown inside the dialog, where it can be reached. */
export async function dialogShowsToasts(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.clickButton('Settings');
  // The dialog's own toasts in place first: what was said before they came is not said again there.
  await page.waitFor(() => document.querySelector('dialog[open] .toast-area'), { message: 'Settings open' });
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
  // A screen reader hears it (readers finding 4): the modal dialog hides the page's live region, so the dialog has its
  // own, in the accessibility tree, with the notice in it.
  const message = await page.evaluate(() => document.querySelector('dialog[open] .notice-toast .message-line-text').textContent.trim());
  await page.session.send('Accessibility.enable');
  /** The text of each live region in the accessibility tree (not hidden by the modal dialog). */
  const heard = async () => {
    const { nodes } = await page.session.send('Accessibility.getFullAXTree', {});
    const live = nodes.filter((n) => !n.ignored && n.properties?.some((p) => p.name === 'live' && p.value?.value === 'polite'));
    const texts = [];
    for (const node of live) {
      const { object } = await page.session.send('DOM.resolveNode', { backendNodeId: node.backendDOMNodeId });
      const { result } = await page.session.send('Runtime.callFunctionOn', { objectId: object.objectId, functionDeclaration: 'function () { return this.textContent.trim(); }', returnByValue: true });
      texts.push(result.value);
    }
    return texts;
  };
  let regions = [];
  // Up to 5 s: on a busy machine the region and the accessibility tree take a while (3 runs side by side, 22 Dec).
  for (let i = 0; i < 50 && !regions.some((text) => text.includes(message)); i++) {
    await new Promise((r) => setTimeout(r, 100));
    regions = await heard();
  }
  assert.ok(regions.some((text) => text.includes(message)), `a live region a screen reader hears says "${message}": ${JSON.stringify(regions)}`);
}

/** RT7: the desk opened with the mouse takes the arrows and Tab; Shift+Tab from the house reaches the footline, not the book's end. (The Note tab's box went with the tall word panel, 10 Dec.) */
export async function keyboardReachesTheDeskAndTheNoteBox(ctx) {
  const page = await ctx.newPage({ width: 1000, height: 700, mobile: false });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  const focused = () => page.evaluate(() => ({ id: document.activeElement?.id ?? '', text: document.activeElement?.textContent ?? '', cls: String(document.activeElement?.className ?? '') }));

  // Shift+Tab from the house: the footline, and the page stays where it was.
  await page.evaluate(() => document.querySelector('#btn-shelf').focus());
  const top = await page.evaluate(() => document.querySelector('.epub-scroller').scrollTop);
  await page.key('Tab', { shift: true });
  assert.equal((await focused()).id, 'btn-desk', 'Shift+Tab from the house reaches the footline');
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
  assert.equal(await activeId(page), 'btn-contents', 'then the book’s name');
  await page.key('Tab', { shift: true });
  assert.equal(await activeId(page), 'btn-shelf', 'then the house');
  await page.key('Tab', { shift: true });
  assert.equal(await activeId(page), 'btn-desk', 'and round to the footline, not into the text');
  for (let i = 0; i < 2; i++) await page.key('Tab', { shift: true });
  await page.key('Tab');
  assert.equal(await activeId(page), 'btn-contents', 'Tab from the house goes to the book’s name');
  await page.key('Tab');
  assert.equal(await activeId(page), 'btn-desk', 'and on to the menu button');
  assert.equal(await page.evaluate(() => document.querySelector('.epub-scroller').scrollTop), top, 'the page did not move');
  // Enter on the focused footline opens the desk.
  await page.key('Enter');
  await page.waitFor(() => document.querySelector('#desk'), { message: 'Enter opened the desk' });
  await page.close();
}

/** The element with focus, through the book's shadow root: its name as read out (aria-hidden parts left out), or BODY. */
const deepFocus = (page) =>
  page.evaluate(() => {
    let el = document.activeElement;
    while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
    if (!el || el === document.body) return 'BODY';
    if (el.getAttribute('aria-label')) return el.getAttribute('aria-label');
    const copy = el.cloneNode(true);
    copy.querySelectorAll('[aria-hidden="true"]').forEach((hidden) => hidden.remove());
    return copy.textContent.replace(/\s+/g, ' ').trim();
  });

/**
 * The buttons at a chapter's end and at the book's end are reached with Tab (readers finding 1). With words on
 * screen, Tab still opens the first of them; Tab past the definition's last control goes on to the end's buttons,
 * Tab and Shift+Tab go along them, Tab after the last goes on to the footline, and Enter presses one.
 */
export async function keyboardReachesTheChapterAndBookEnd(ctx) {
  const page = await ctx.newPage({ width: 1280, height: 800, mobile: false });
  await page.goto(ctx.appUrl);
  // Asked about Spanish's offline translation already: the word Tab opens is a lookup, which asks at the chapter end
  // (translation-invite.ts) when the reply comes back in time. Its two buttons are tested in translation-invite.e2e.mjs.
  await page.evaluate(() => localStorage.setItem('hilight-translation-invite', '["es"]'));
  await page.openBook(ctx.books.spanish);
  await page.settled({ atLeast: 500 });
  const toEnd = async () => {
    await page.evaluate(() => {
      const s = window.__e2e.scroller();
      s.scrollTop = s.scrollHeight;
    });
    await page.settled({ atLeast: 300 });
    await page.evaluate(() => document.activeElement?.blur());
  };
  /** Tab until focus is on a button named `name`; the names passed, in order. */
  const tabTo = async (name, { shift = false, limit = 40 } = {}) => {
    const passed = [];
    for (let i = 0; i < limit; i++) {
      await page.key('Tab', { shift });
      const now = await deepFocus(page);
      passed.push(now);
      if (now === name) return passed;
    }
    assert.fail(`Tab never reached "${name}": ${JSON.stringify(passed)}`);
  };

  // The first chapter's end, under the last lines: Tab opens the first word on screen, as ever.
  await toEnd();
  await page.key('Tab');
  await page.waitFor(() => window.__e2e.popup(), { message: 'with words on screen, Tab opened the first of them' });
  // Past the definition, the end's buttons in order, then the footline.
  await tabTo('Mark them Known');
  assert.equal(await page.evaluate(() => window.__e2e.popup()), null, 'the definition closed on the way');
  const footline = await page.evaluate(() => {
    const b = document.querySelector('#btn-desk');
    return (b.getAttribute('aria-label') ?? b.textContent).replace(/\s+/g, ' ').trim();
  });
  const along = await tabTo(footline);
  assert.deepEqual(along, ['Check them one by one', 'Go on to El puente', footline]);
  assert.equal(await page.evaluate(() => document.activeElement?.id), 'btn-desk', 'after the end, Tab goes on to the footline');
  // Shift+Tab goes back along the end.
  await page.evaluate(() => document.activeElement?.blur());
  await page.key('Tab');
  await page.waitFor(() => window.__e2e.popup(), { message: 'Tab opened a word again' });
  await tabTo('Go on to El puente');
  await tabTo('Check them one by one', { shift: true });
  // Enter on "Go on to …" opens the next chapter.
  await page.key('Tab');
  await page.key('Enter');
  await page.waitFor(() => !window.__e2e.busy() && document.querySelector('#footline')?.textContent.includes('El puente'), { message: 'Enter on Go on to opened the next chapter' });

  // The book's end: "Choose your next book" is reached the same way, and Enter on it opens the start page.
  await page.goToChapter('La montaña');
  await toEnd();
  await page.key('Tab');
  await page.waitFor(() => window.__e2e.popup(), { message: 'Tab opened a word at the book end' });
  await tabTo('Choose your next book');
  await page.key('Enter');
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'Enter on Choose your next book opened the start page' });
}

/**
 * The word panel's buttons by key (Ane, 15 Dec): T Translate the sentence, + Add to your lists, V Open in Vocabulary,
 * each pressing the panel's own button; every such button names its key in its tooltip. S opens Sort from the page.
 */
export async function keyboardPressesTheWordPanelButtonsAndOpensSort(ctx) {
  const page = await ctx.newPage({ width: 1000, height: 700, mobile: false });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  const rect = await page.wordRect('casa', 0, { scroll: true });
  await page.longPress(rect.x, rect.y);
  await page.waitFor(() => window.__e2e.popupLabel() === 'Definition of casa', { message: 'the popup for casa' });

  const keyed = await page.evaluate(() =>
    [...window.__e2e.popup().querySelectorAll('button[aria-keyshortcuts]')].map((b) => ({ key: b.getAttribute('aria-keyshortcuts'), title: b.getAttribute('title') })),
  );
  for (const { key, title } of keyed) {
    if (title) assert.ok(title.endsWith(`(${key.replace(' ', ' or ')})`), `the tooltip "${title}" names its key ${key}`);
  }
  assert.ok(['T', '+', 'V'].every((key) => keyed.some((b) => b.key.split(' ').includes(key))), `the panel has T, + and V (${JSON.stringify(keyed)})`);

  const pressedIs = (key, value, message) =>
    page.waitFor((k, v) => window.__e2e.popup()?.querySelector(`button[aria-keyshortcuts~="${k}"]`)?.getAttribute('aria-pressed') === v, { message }, key, value);
  await page.key('t');
  await pressedIs('T', 'true', 'T pressed Translate the sentence');
  await page.key('+', { shift: true });
  await pressedIs('+', 'true', '+ pressed Add to your lists');
  await pressedIs('T', 'false', 'the translation gave way to the lists, as a click does');
  await page.key('v');
  await page.waitFor(() => window.__e2e.popup() === null && document.querySelector('#vocab-panel') !== null, { message: 'V opened casa in Vocabulary' });
  await page.key('Escape');
  await page.waitFor(() => !document.querySelector('#vocab-panel.open'), { message: 'Escape closed Vocabulary' });
  // Closing Vocabulary gives the word back (its panel opens again): Escape closes that too, back to the page.
  // Waited for: looked at once, a moment before it opened again, it was never closed (26 Dec 2026).
  await page.waitFor(() => window.__e2e.popupLabel() === 'Definition of casa', { message: 'the panel of casa open again' });
  await page.key('Escape');
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'back on the page' });

  await page.key('s');
  await page.waitFor(() => document.querySelector('.sort') !== null, { message: 'S opened Sort' });
  await page.close();
}

/** Frames asked for come late, as on a slow computer: the app's next step after a change of the page waits. */
const LATE_FRAMES = `{
  const nextFrame = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (step) => setTimeout(() => nextFrame(step), 300);
}`;

/** Escape out of Vocabulary, then S at once: the card of the word it was opened from came up over Sort (27 Dec 2026). */
export async function sortOpenedRightAfterVocabularyHasNoCardOverIt(ctx) {
  const page = await ctx.newPage({ width: 1000, height: 700, mobile: false });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  const rect = await page.wordRect('casa', 0, { scroll: true });
  await page.longPress(rect.x, rect.y);
  await page.waitFor(() => window.__e2e.popupLabel() === 'Definition of casa', { message: 'the popup for casa' });
  await page.key('v');
  await page.waitFor(() => window.__e2e.popup() === null && document.querySelector('#vocab-panel.open') !== null, { message: 'V opened casa in Vocabulary' });
  await page.evaluate(LATE_FRAMES);
  await page.key('Escape');
  await page.key('s');
  await page.waitFor(() => document.querySelector('.sort') !== null, { message: 'S opened Sort' });
  await page.settled({ atLeast: 2500 });
  assert.equal(await page.evaluate(() => window.__e2e.popupLabel()), null, 'no card over Sort');
}

/** Press the key at `code` (where it is on the keyboard) as a layout that prints `key` on it sends it. */
async function pressOnLayout(page, code, key, { shift = false } = {}) {
  const keyCode = code.charCodeAt(3);
  const common = { key, code, windowsVirtualKeyCode: keyCode, nativeVirtualKeyCode: keyCode, modifiers: shift ? 8 : 0 };
  await page.session.send('Input.dispatchKeyEvent', { type: 'keyDown', ...common, text: key, unmodifiedText: key });
  await page.session.send('Input.dispatchKeyEvent', { type: 'keyUp', ...common });
  await new Promise((resolve) => setTimeout(resolve, 60));
}

/**
 * A reader whose keyboard is set to another alphabet (Russian, Greek, Arabic, Hebrew, Thai, Korean, Hindi...) presses
 * the keys the Help names by their place: T on a Russian keyboard prints "е", N prints "т". The shortcuts still work,
 * and a Latin layout that moves letters (French AZERTY, German QWERTZ) still goes by the letter printed.
 */
export async function shortcutsWorkWithTheKeyboardSetToAnotherAlphabet(ctx) {
  const page = await ctx.newPage({ width: 1000, height: 700, mobile: false });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);

  await pressOnLayout(page, 'KeyT', 'е');
  await page.waitFor(() => document.querySelector('#toc-panel.open'), { message: 'T on a Russian keyboard opened the contents' });
  await pressOnLayout(page, 'KeyT', 'ε');
  await page.waitFor(() => !document.querySelector('#toc-panel.open'), { message: 'T on a Greek keyboard closed the contents' });

  // AZERTY prints "a" where QWERTY has Q: the letter printed counts, so this is A (Text), not Q.
  await pressOnLayout(page, 'KeyQ', 'a');
  await page.waitFor(() => document.querySelector('#text-sheet'), { message: 'A on a French keyboard opened Text' });
  await page.key('Escape');
  await page.waitFor(() => !document.querySelector('#text-sheet'), { message: 'Escape closed Text' });
  // German QWERTZ prints "t" where it always is: Contents again, by the letter.
  await pressOnLayout(page, 'KeyT', 't');
  await page.waitFor(() => document.querySelector('#toc-panel.open'), { message: 'T opened the contents' });
  await page.key('Escape');
  await page.waitFor(() => !document.querySelector('#toc-panel.open'), { message: 'Escape closed the contents' });

  // In the word panel: N (Russian "т") opens the next word.
  await page.evaluate(() => document.activeElement?.blur());
  await page.startStepping();
  const { first } = await page.waitFor(() => {
    const index = window.__e2e.words().findIndex((s) => s.classList.contains('hl-pressed'));
    return index >= 0 && window.__e2e.popup() ? { first: index } : null;
  }, { message: 'the first word open' });
  await pressOnLayout(page, 'KeyN', 'т');
  await page.waitFor((i) => {
    const f = window.__e2e.root().querySelector('.hl-pressed');
    return f && window.__e2e.words().indexOf(f) > i;
  }, { message: 'N on a Russian keyboard opened the next word' }, first);

  // Shift+T (Russian "Е") with a word open is the book's T: Contents, the word's panel closed first.
  await pressOnLayout(page, 'KeyT', 'Е', { shift: true });
  await page.waitFor(() => document.querySelector('#toc-panel.open'), { message: 'Shift+T on a Russian keyboard opened the contents' });
  await page.key('Escape');
  await page.waitFor(() => !document.querySelector('#toc-panel.open'), { message: 'Escape closed the contents' });

  // V (Russian "м") in the word panel opens the word in Vocabulary, as V does.
  await page.evaluate(() => document.activeElement?.blur());
  await page.startStepping();
  await page.waitFor(() => window.__e2e.popup(), { message: 'a word open again' });
  await pressOnLayout(page, 'KeyV', 'м');
  await page.waitFor(() => document.querySelector('#vocab-panel'), { message: 'V on a Russian keyboard opened the word in Vocabulary' });
}

/** The key that types `character` in a country's layout, and whether it takes Shift. */
function keyThatTypes(character, layout) {
  const [code, typed] = Object.entries(LAYOUTS[layout].keys).find(([, both]) => both.includes(character));
  return { code, shift: typed.indexOf(character) === 1 };
}

/**
 * The word panel by the keys of different countries (27 Dec 2026): on a Thai keyboard N did nothing, on a Hindi one T,
 * and the + of Switzerland, Turkey and Thailand gave the word a level. Norway, Germany, France and the US are here to
 * see that they stay as they were.
 */
export async function wordPanelKeysWorkInEveryCountry(ctx) {
  const page = await ctx.newPage({ width: 1000, height: 700, mobile: false });
  await page.goto(ctx.appUrl);
  await page.openBook(ctx.books.spanish);
  await page.startStepping();
  await page.waitFor(() => window.__e2e.popup(), { message: 'the first word open' });
  const openWord = () => page.evaluate(() => window.__e2e.words().findIndex((word) => word.classList.contains('hl-pressed')));
  const levelOf = (index) => page.evaluate((i) => window.__e2e.words()[i].className, index);
  const isPressed = (key, value, message) =>
    page.waitFor((k, v) => window.__e2e.popup()?.querySelector(`button[aria-keyshortcuts~="${k}"]`)?.getAttribute('aria-pressed') === v, { message }, key, value);

  for (const layout of ['us', 'no', 'de', 'fr', 'ch', 'tr', 'th', 'il', 'cz', 'hu', 'in', 'kana']) {
    const { name, keys } = LAYOUTS[layout];
    const letter = (latin) => {
      const own = Object.entries(keys).find(([, [typed]]) => typed === latin);
      return own ? { code: own[0], typed: latin } : { code: `Key${latin.toUpperCase()}`, typed: keys[`Key${latin.toUpperCase()}`][0] };
    };
    const before = await openWord();
    const next = letter('n');
    await pressOnLayout(page, next.code, next.typed);
    await page.waitFor((i) => window.__e2e.words().findIndex((word) => word.classList.contains('hl-pressed')) > i, { message: `N opened the next word (${name})` }, before);

    // A and D step as ← and → do (Ane, 27 Dec), and come back to the same word.
    const start = await openWord();
    const [right, left] = [letter('d'), letter('a')];
    await pressOnLayout(page, right.code, right.typed);
    await page.waitFor((i) => window.__e2e.words().findIndex((word) => word.classList.contains('hl-pressed')) > i, { message: `D opened the next word (${name})` }, start);
    await pressOnLayout(page, left.code, left.typed);
    await page.waitFor((i) => window.__e2e.words().findIndex((word) => word.classList.contains('hl-pressed')) === i, { message: `A went back (${name})` }, start);

    const translate = letter('t');
    await pressOnLayout(page, translate.code, translate.typed);
    await isPressed('T', 'true', `T pressed Translate the sentence (${name})`);
    await pressOnLayout(page, translate.code, translate.typed);
    await isPressed('T', 'false', `T again closed the translation (${name})`);

    const c = letter('c');
    await pressOnLayout(page, c.code, c.typed);
    await isPressed('+', 'true', `C pressed Add to your lists (${name})`);
    await pressOnLayout(page, c.code, c.typed);
    await isPressed('+', 'false', `C again closed the lists (${name})`);

    if (['cz', 'hu', 'in', 'kana'].includes(layout)) continue; // + gives a level there, or is on no key.
    const word = await openWord();
    const level = await levelOf(word);
    const plus = keyThatTypes('+', layout);
    await pressOnLayout(page, plus.code, '+', { shift: plus.shift });
    await isPressed('+', 'true', `+ pressed Add to your lists (${name})`);
    assert.equal(await levelOf(word), level, `+ left the level as it was (${name})`);
    await pressOnLayout(page, plus.code, '+', { shift: plus.shift });
    await isPressed('+', 'false', `+ again closed the lists (${name})`);
  }
  await page.close();
}
