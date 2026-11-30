/**
 * Edge cases: rapid and repeated input. Double and triple taps, a long press
 * released late, keys held down (auto-repeat), keys pressed while a chapter
 * loads or its words are marked in slices, the chapter buttons clicked twice.
 *
 * Intended behaviour: a tap moves a word one level along (a triple tap on a
 * word with the default three levels comes back to where it started); a long
 * press opens the definition once and the release does nothing more; one press
 * of a key does one thing, and a key held down must not do dozens of things
 * that change the reader's data (marking).
 */
import assert from 'node:assert/strict';
import { DESKTOP, PHONE, define, firstVisibleIndex, openApp, pressedIndex, sleep, snap } from './edge-lib.mjs';

export const knownDefects = {
  holdingSpaceInTheWordModeMarksDozensOfWords:
    "Space in the word-by-word mode marks the word and moves on (popup-keys.ts handlePopupKey, case ' '). The handler does not look at event.repeat, so holding the key walks through the text marking every word it passes.",
  holdingShiftDigitInTheWordModeMarksDozensOfWords:
    'Shift with a digit marks the word and moves on (popup-keys.ts handlePopupKey, digit branch). event.repeat is not checked, so holding the keys marks every word in turn.',
  holdingKInTheTextMarksTheChapterOnceNotRepeatedly:
    'K marks the whole chapter as known; held down it runs again for every repeat and stacks messages and undo steps (shortcuts.ts, K shortcut has no event.repeat check).',
};

/** Hold a key: a keyDown, then repeats flagged autoRepeat as the keyboard sends them, then one keyUp. */
async function hold(page, { key, code, keyCode, text = key, shift = false }, repeats) {
  const modifiers = shift ? 8 : 0;
  for (let i = 0; i < repeats; i++) {
    await page.session.send('Input.dispatchKeyEvent', {
      type: 'keyDown', key, code, windowsVirtualKeyCode: keyCode, nativeVirtualKeyCode: keyCode, modifiers, text, unmodifiedText: text, autoRepeat: i > 0,
    });
  }
  await page.session.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: keyCode, nativeVirtualKeyCode: keyCode, modifiers });
  await sleep(300);
}

const levels = (page) => page.evaluate(() => window.__e2e.words().map((s) => s.dataset.level));
const changed = (a, b) => a.filter((level, i) => level !== b[i]).length;

/** One tap, two taps and three taps in quick succession: one level further each time, the third back at the start; no popup. */
export async function doubleAndTripleTapsStepThroughTheLevels(ctx) {
  const page = await openApp(ctx);
  const rect = await page.wordRect('casa', 1, { scroll: true });
  const level = () => page.evaluate(() => window.__e2e.levelsOf('casa')[1]);
  assert.equal(await level(), '0');
  for (const expected of ['1', '2', '0']) {
    await page.click(rect.x, rect.y);
    assert.equal(await level(), expected);
  }
  assert.equal((await snap(page)).popup, false, 'taps do not open the definition');
  assert.deepEqual(page.errors, []);
}

/** A press held for three seconds opens the definition once at 500 ms; releasing it changes nothing and does not open it again. */
export async function longPressReleasedLate(ctx) {
  const page = await openApp(ctx);
  const rect = await page.wordRect('casa', 1, { scroll: true });
  await page.longPress(rect.x, rect.y, { ms: 3000 });
  const s = await snap(page);
  assert.equal(s.popupLabel, 'Definition of casa');
  assert.deepEqual(await page.evaluate(() => window.__e2e.levelsOf('casa')), ['0', '0', '0', '0', '0'], 'releasing the press did not tap the word');
  assert.equal(await page.evaluate(() => document.querySelectorAll('.hl-popup').length), 1);
}

/** A right-click on a word and a long press right after it: one popup, on that word. */
export async function rightClickThenLongPress(ctx) {
  const page = await openApp(ctx);
  const rect = await page.wordRect('casa', 1, { scroll: true });
  await page.rightClick(rect.x, rect.y);
  await page.waitFor(() => window.__e2e.popup() !== null, { message: 'popup from the right click' });
  await page.longPress(rect.x, rect.y);
  await sleep(300);
  assert.equal(await page.evaluate(() => document.querySelectorAll('.hl-popup').length), 1);
  assert.equal((await snap(page)).popupLabel, 'Definition of casa');
  assert.deepEqual(await page.evaluate(() => window.__e2e.levelsOf('casa')), ['0', '0', '0', '0', '0']);
}

/** N held down: the mode walks along the text, one popup at a time, and ends on a real word. */
export async function holdingNMovesAlongWithOnePopup(ctx) {
  const page = await openApp(ctx);
  await define(page, 'casa');
  const start = await pressedIndex(page);
  await hold(page, { key: 'n', code: 'KeyN', keyCode: 78 }, 40);
  const end = await pressedIndex(page);
  assert.ok(end > start, `moved on (${start} -> ${end})`);
  assert.equal(await page.evaluate(() => document.querySelectorAll('.hl-popup').length), 1, 'one popup');
  assert.equal(await page.evaluate(() => window.__e2e.popup()?.getAttribute('aria-label')), `Definition of ${await page.evaluate((i) => window.__e2e.words()[i].dataset.word, end)}`);
}

/** A digit held down marks the one word once: the word keeps the level and the mode stays on it. */
export async function holdingADigitMarksTheWordOnce(ctx) {
  const page = await openApp(ctx);
  await define(page, 'casa');
  const index = await pressedIndex(page);
  const before = await levels(page);
  await hold(page, { key: '2', code: 'Digit2', keyCode: 50 }, 40);
  const after = await levels(page);
  assert.equal(await pressedIndex(page), index);
  assert.equal(changed(before, after), 5, 'only the five copies of "casa" changed (the word is the same in all its places)');
}

/** Space held down in the word mode: at most one word is marked and passed. */
export async function holdingSpaceInTheWordModeMarksDozensOfWords(ctx) {
  const page = await openApp(ctx);
  await define(page, 'casa');
  await page.key('2');
  const before = await levels(page);
  await hold(page, { key: ' ', code: 'Space', keyCode: 32 }, 30);
  const marked = changed(before, await levels(page));
  assert.ok(marked <= 12, `${marked} words were marked by one held key (a press marks one word; allow its other copies)`);
}

/** Shift+digit held down in the word mode: the same. */
export async function holdingShiftDigitInTheWordModeMarksDozensOfWords(ctx) {
  const page = await openApp(ctx);
  await define(page, 'casa');
  const before = await levels(page);
  await hold(page, { key: '#', code: 'Digit3', keyCode: 51, shift: true }, 30);
  const marked = changed(before, await levels(page));
  assert.ok(marked <= 12, `${marked} words were marked by one held key`);
}

/** K held down in the text: the chapter is marked once. */
export async function holdingKInTheTextMarksTheChapterOnceNotRepeatedly(ctx) {
  const page = await openApp(ctx);
  await hold(page, { key: 'k', code: 'KeyK', keyCode: 75 }, 8);
  await page.waitFor(() => !window.__e2e.busy(), { message: 'marking done' });
  const notices = await page.evaluate(() => [...document.querySelectorAll('.app > .toast-area *')].map((e) => e.textContent.trim()).filter(Boolean));
  const undo = await page.evaluate(() => document.querySelectorAll('.app > .toast-area button').length);
  assert.ok(undo <= 1 && new Set(notices).size <= 2, `one message and one undo, not a stack: ${JSON.stringify(notices)}, ${undo} buttons`);
}

/** Tab held down in the text: the first press starts the mode, the repeats walk along the popup's controls; nothing is marked and nothing breaks. */
export async function holdingTabStartsTheModeOnce(ctx) {
  const page = await openApp(ctx);
  const counts = await page.counts();
  await hold(page, { key: 'Tab', code: 'Tab', keyCode: 9, text: '' }, 12);
  const s = await snap(page);
  assert.ok(s.popup, 'the mode is on');
  assert.deepEqual(await page.counts(), counts, 'no word changed');
  assert.deepEqual(page.errors.filter((e) => !e.includes('Failed to load resource')), []);
}

/** Two clicks on "Next chapter" in quick succession: the second does not land on a word of the new chapter and change it. */
export async function nextChapterClickedTwiceDoesNotTapAWord(ctx) {
  const page = await openApp(ctx, PHONE);
  const button = () => page.evaluate(() => {
    const b = window.__e2e.root().querySelector('.hl-start-next:not([hidden])');
    if (!b) return null;
    const r = b.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  });
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-start-next:not([hidden])'), { message: 'a Next chapter button above the text' });
  await page.evaluate(() => window.__e2e.scroller().scrollTo(0, 0));
  const at = await button();
  assert.ok(at, 'the button is on screen');
  const before = await page.counts();
  await page.click(at.x, at.y);
  await page.click(at.x, at.y);
  await page.waitFor(() => window.__e2e.root().querySelector('#cap2') !== null && !window.__e2e.busy(), { message: 'chapter 2 shown' });
  await sleep(300);
  const after = await page.counts();
  assert.equal(after.learning, 0, `a second click did not tap a word in the new chapter (${JSON.stringify(before)} -> ${JSON.stringify(after)})`);
  assert.equal(after.known, 0);
}

/** Keys pressed while the next, 30,000-word section loads and its words are marked in slices: nothing throws, and the popup that results is on a real word. */
export async function keysWhileASectionLoadsAndIsMarked(ctx) {
  const page = await openApp(ctx, DESKTOP, { book: 'large' });
  await page.clickButton('Contents', { within: '.reader-toolbar' });
  await page.waitFor(() => document.querySelector('#toc-panel.open'), { message: 'contents' });
  await sleep(400);
  const entries = await page.evaluate(() => [...document.querySelectorAll('#toc-panel .toc-link')].map((b) => b.textContent));
  assert.ok(entries.length >= 2);
  await page.evaluate(() => [...document.querySelectorAll('#toc-panel .toc-link')].at(-1).click());
  // While it loads and is marked: shortcuts of every kind.
  for (const key of ['Tab', 'n', '2', 'k', 'Escape', 'Tab', 's', 'i', 'a', 't', 'Escape', 'ArrowRight', ' ']) {
    await page.key(key);
  }
  await page.waitFor(() => window.__e2e.words().length > 1000 && !window.__e2e.busy(), { timeout: 40_000, message: 'the long section shown and marked' });
  const s = await snap(page);
  assert.ok(!s.popup || s.pressed >= 0, 'a popup has a word in focus');
  assert.deepEqual(page.errors.filter((e) => !e.includes('Failed to load resource')), [], 'no error was thrown');
  // The page still answers.
  await page.key('Escape');
  await page.key('Tab');
  await page.waitFor(() => window.__e2e.popup() !== null, { message: 'Tab starts the words once everything is loaded' });
}

/** Tab pressed with a long section's words still being marked: the mode starts on a marked word, or says nothing yet, and a later Tab works. */
export async function tabWhileMarkingStarts(ctx) {
  const page = await openApp(ctx, DESKTOP, { book: 'large' });
  await page.evaluate(() => [...document.querySelectorAll('#toc-panel .toc-link')].length);
  await page.clickButton('Contents', { within: '.reader-toolbar' });
  await page.waitFor(() => document.querySelector('#toc-panel.open'), { message: 'contents' });
  await sleep(400);
  await page.evaluate(() => [...document.querySelectorAll('#toc-panel .toc-link')].at(-1).click());
  await page.key('Tab');
  await page.waitFor(() => !window.__e2e.busy(), { timeout: 40_000, message: 'marked' });
  await page.key('Escape');
  await page.key('Tab');
  const s = await page.waitFor(() => (window.__e2e.popup() ? true : null), { message: 'a Tab after marking starts the words' });
  assert.ok(s);
  assert.ok((await firstVisibleIndex(page)) >= 0);
}
