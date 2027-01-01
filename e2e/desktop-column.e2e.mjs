/**
 * Contents and Vocabulary on a computer (stories W1 to W5, locked by Ane on 3 Dec 2026): a column over the
 * page's right margin, opened from the desk.
 */
import assert from 'node:assert/strict';
import { openFullReader } from './lib/full-reader.mjs';
import { SAFARI } from './lib/late-layout.mjs';

const LAPTOP = { width: 1280, height: 800, mobile: false };
const WIDE = { width: 1440, height: 900, mobile: false };

export const knownDefects = {};

/** After a step: at least `ms` (the old fixed sleep), and on until nothing moves (Page.settled). */
const settle = (page, ms = 300) => page.settled({ atLeast: ms });

async function openBook(ctx, size, book = ctx.books.spanish) {
  const page = await ctx.newPage(size);
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(book);
  await page.waitFor(() => !window.__e2e.busy(), { message: 'the book' });
  await settle(page);
  return page;
}

/** Each word on screen: its left, right and top, rounded, in document order. */
const wordsOnScreen = (page) =>
  page.evaluate(() =>
    [...window.__e2e.root().querySelectorAll('.hl-word')]
      .map((w) => w.getBoundingClientRect())
      .filter((r) => r.bottom > 40 && r.top < innerHeight - 60 && r.width > 0)
      .map((r) => ({ left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top) })),
  );

async function openColumn(page, name, selector) {
  await page.openPlace(name);
  await page.waitFor((sel) => document.querySelector(`${sel}.open`), { message: `${name} opens` }, selector);
  // The column's slide and the page's.
  await settle(page, 700);
  return page.evaluate((sel) => Math.round(document.querySelector(sel).getBoundingClientRect().left), selector);
}

/**
 * W1 (1B): at 1280 px the page steps aside as one piece, so the column covers no word; closing brings it back. Contents
 * is on the left, over the corner with the book's name (Ane, 29 Dec 2026), and a press there closes it.
 */
export async function columnOnALaptopCoversNoLineEnd(ctx) {
  const page = await openBook(ctx, LAPTOP);
  const before = await wordsOnScreen(page);
  assert.ok(before.length > 20, 'words on screen');
  for (const [name, selector, side] of [['Vocabulary', '#vocab-panel', 'right'], ['Contents', '#toc-panel', 'left']]) {
    const columnLeft = await openColumn(page, name, selector);
    const columnRight = await page.evaluate((sel) => document.querySelector(sel).getBoundingClientRect().right, selector);
    const onTheLeft = side === 'left';
    assert.equal(columnRight < LAPTOP.width / 2, onTheLeft, `${name} is on the ${side}`);
    const after = await wordsOnScreen(page);
    assert.equal(after.length, before.length, `the same words on screen with ${name} open`);
    const shift = after[0].left - before[0].left;
    assert.ok(onTheLeft ? shift > 0 : shift < 0, `the page moved away from ${name} (by ${shift})`);
    after.forEach((w, i) => {
      assert.equal(w.top, before[i].top, `no line rewraps with ${name} open (word ${i})`);
      assert.ok(Math.abs(w.left - before[i].left - shift) <= 1, `the page moves as one piece (word ${i})`);
      assert.ok(onTheLeft ? w.left >= columnRight : w.right <= columnLeft, `word ${i}, from ${w.left} to ${w.right}, is clear of ${name}`);
    });
    const sideways = await page.evaluate(() => {
      const scroller = window.__e2e.scroller();
      return scroller.scrollWidth > scroller.clientWidth && getComputedStyle(scroller).overflowX !== 'hidden';
    });
    assert.equal(sideways, false, `the page does not scroll sideways with ${name} open`);
    if (onTheLeft) await page.click(20, LAPTOP.height - 10);
    else await page.clickButton('Close', { within: '#footline' });
    await settle(page, 700);
    assert.deepEqual(await wordsOnScreen(page), before, `closing ${name} brings the page back`);
  }
}

/** Contents and the other places stand at opposite sides: Contents goes while Settings is open, and comes back after it. */
export async function contentsMakesWayForAnotherPlace(ctx) {
  const page = await openBook(ctx, LAPTOP);
  await openColumn(page, 'Contents', '#toc-panel');
  await page.key(',');
  await page.waitFor(() => document.querySelector('dialog.modal[open]') && !document.querySelector('#toc-panel.open'), { message: 'Settings alone' });
  await page.key('Escape');
  await page.waitFor(() => !document.querySelector('dialog.modal[open]') && document.querySelector('#toc-panel.open'), { message: 'Contents again' });
}

/** W1: where the margin already has room for the column, the page does not move. At 1600 px: the column is a phone's
 *  width since 14 Dec (375 px), more than a 1440 px window's margin. */
export async function columnOnAWideScreenLeavesThePage(ctx) {
  const page = await openBook(ctx, { ...WIDE, width: 1600 });
  const before = await wordsOnScreen(page);
  const columnLeft = await openColumn(page, 'Vocabulary', '#vocab-panel');
  const after = await wordsOnScreen(page);
  assert.deepEqual(after, before, 'the page stays where it was');
  assert.ok(Math.max(...after.map((w) => w.right)) <= columnLeft, 'and the column covers no line end');
}

const vocabState = (page) =>
  page.evaluate(() => {
    const panel = document.querySelector('#vocab-panel');
    const keys = [...panel.querySelectorAll('.vb-row')].map((row) => row.dataset.key);
    return {
      open: panel.classList.contains('open'),
      focused: panel.querySelector('.vb-row.kb')?.dataset.key ?? null,
      entry: panel.classList.contains('showing-entry'),
      keys,
      active: document.activeElement?.className ?? '',
    };
  });

/** W2: the list's keys, from opening Vocabulary to closing it again. */
export async function vocabularyListWorksFromTheKeyboard(ctx) {
  const page = await openBook(ctx, WIDE);
  await openColumn(page, 'Vocabulary', '#vocab-panel');
  // A new reader's words are all not marked yet: listed behind the underlined "Aa" of the level row (R19 Q2, GV1).
  await page.waitFor(() => document.querySelector('#vocab-panel .vt-none-marked'), { message: 'the list with no word marked yet' });
  await page.clickButton('Unknown', { within: '#vocab-panel .vt-level-row', partial: true });
  await page.waitFor(() => document.querySelectorAll('#vocab-panel .vb-row').length > 3, { message: 'the list' });
  const step = async (key) => {
    await page.key(key);
    await settle(page, 250);
    return vocabState(page);
  };
  let state = await step('ArrowDown');
  assert.equal(state.focused, state.keys[0], '↓ goes to the first row');
  state = await step('ArrowDown');
  assert.equal(state.focused, state.keys[1], '↓ again to the second');
  state = await step('ArrowUp');
  state = await step('ArrowDown');
  const word = state.keys[1];
  assert.equal(state.focused, word, '↑ and ↓ move one row');
  state = await step('Enter');
  assert.ok(state.entry, 'Enter opens the word (VT4)');
  state = await step('Escape');
  assert.ok(!state.entry && state.focused === word, 'Escape goes back to the list, on the same row');
  const before = await page.evaluate((w) => document.querySelector(`#vocab-panel .vb-row[data-key="${w}"] .vb-row-word`)?.dataset.level, word);
  await step('3');
  const after = await page.evaluate((w) => document.querySelector(`#vocab-panel .vb-row[data-key="${w}"] .vb-row-word`)?.dataset.level, word);
  assert.notEqual(after, before, `3 sets the level of the word in focus (${before} → ${after})`);
  await step('/');
  assert.ok(await page.evaluate(() => document.activeElement?.matches('#vocab-panel .vocab-search')), '/ goes to the search');
  // Escape in the search goes back one step at a time (R19): it clears the words typed, then leaves the field.
  await page.session.send('Input.insertText', { text: 'casa' });
  // Keys of an input method's typing (Japanese, Chinese, Korean) are the input method's: ↓ through the candidates and
  // Escape to cancel them leave the search as it is (red team 21 Dec: ↓ went into the list).
  const kept = await page.evaluate(() => {
    const field = document.querySelector('#vocab-panel .vocab-search');
    for (const key of ['ArrowDown', 'Escape', 'Enter']) field.dispatchEvent(new KeyboardEvent('keydown', { key, isComposing: true, keyCode: 229, bubbles: true, cancelable: true }));
    return { focused: document.activeElement === field, value: field.value };
  });
  assert.deepEqual(kept, { focused: true, value: 'casa' }, 'the keys of an input method leave the search alone');
  state = await step('Escape');
  assert.ok(state.open, 'Escape in the search keeps Vocabulary open');
  assert.equal(await page.evaluate(() => document.querySelector('#vocab-panel .vocab-search').value), '', 'Escape clears the search');
  state = await step('Escape');
  assert.ok(state.open && !(await page.evaluate(() => document.activeElement?.matches('#vocab-panel .vocab-search'))), 'Escape again leaves the field');
  state = await step('Escape');
  assert.equal(state.open, false, 'Escape with nothing open closes Vocabulary');
}

/** W5 (4B): with Vocabulary open, right-clicking a word finds it in the list; with it closed, or Contents open, the card opens. */
export async function pointingAtTheBookSearchesTheWordList(ctx) {
  const page = await openBook(ctx, WIDE);
  await openColumn(page, 'Vocabulary', '#vocab-panel');
  const { x, y } = await page.wordRect('ventana');
  await page.rightClick(x, y);
  await settle(page, 800);
  const found = await page.evaluate(() => {
    const scroller = document.querySelector('#vocab-panel .vocab-scroll');
    const row = scroller.querySelector('.vb-row.kb');
    const view = scroller.getBoundingClientRect();
    const box = row?.getBoundingClientRect();
    return {
      popup: window.__e2e.popup() !== null,
      open: row?.dataset.key ?? null,
      inView: box ? box.top >= view.top && box.bottom <= view.bottom + 400 : false,
      outlined: window.__e2e.words('ventana')[0].classList.contains('hl-pressed'),
    };
  });
  assert.equal(found.popup, false, 'no card opens');
  assert.equal(found.open, 'ventana', "the word's row is picked out");
  assert.ok(found.inView, 'the row is on screen');
  assert.ok(found.outlined, 'the word keeps its outline in the book');

  // A left click still changes the level, and the row follows at once.
  const levelOfRow = () => page.evaluate(() => document.querySelector('#vocab-panel .vb-row[data-key="ventana"] .vb-row-word')?.dataset.level);
  const before = await levelOfRow();
  // The word's page opened beside the list (VT10) and the book made room for the wider column: the word has moved.
  const moved = await page.wordRect('ventana');
  await page.click(moved.x, moved.y);
  await page.waitFor((b) => document.querySelector('#vocab-panel .vb-row[data-key="ventana"] .vb-row-word')?.dataset.level !== b, { message: 'the row takes the new level' }, before);

  await page.clickButton('Close', { within: '#footline' });
  await settle(page, 700);
  assert.equal(await page.evaluate(() => window.__e2e.words('ventana')[0].classList.contains('hl-pressed')), false, 'the outline goes with the column');
  const closed = await page.wordRect('ventana');
  await page.rightClick(closed.x, closed.y);
  await page.waitFor(() => window.__e2e.popup(), { message: 'with the column closed, right-click opens the card' });
  await page.key('Escape');
  await settle(page);
  await openColumn(page, 'Contents', '#toc-panel');
  const withContents = await page.wordRect('ventana');
  await page.rightClick(withContents.x, withContents.y);
  await page.waitFor(() => window.__e2e.popup(), { message: 'with Contents open, right-click opens the card' });
}

/** With Vocabulary open, a left click finds the word in the list too, and still changes its level (Ane, 4 Dec). */
export async function clickingAWordWithVocabularyOpenFindsItInTheList(ctx) {
  const page = await openBook(ctx, WIDE);
  await openColumn(page, 'Vocabulary', '#vocab-panel');
  const before = await page.evaluate(() => window.__e2e.words('ventana')[0].dataset.level);
  const { x, y } = await page.wordRect('ventana');
  await page.click(x, y);
  await settle(page, 800);
  const found = await page.evaluate(() => {
    const scroller = document.querySelector('#vocab-panel .vocab-scroll');
    const row = scroller.querySelector('.vb-row.kb');
    const view = scroller.getBoundingClientRect();
    const box = row?.getBoundingClientRect();
    return {
      popup: window.__e2e.popup() !== null,
      open: row?.dataset.key ?? null,
      inView: box ? box.top >= view.top && box.bottom <= view.bottom + 400 : false,
      outlined: window.__e2e.words('ventana')[0].classList.contains('hl-pressed'),
      level: window.__e2e.words('ventana')[0].dataset.level,
      rowLevel: row?.querySelector('.vb-row-word')?.dataset.level,
    };
  });
  assert.equal(found.popup, false, 'no card opens');
  assert.equal(found.open, 'ventana', "the word's row is picked out");
  assert.ok(found.inView, 'the row is on screen');
  assert.ok(found.outlined, 'the word keeps its outline in the book');
  assert.notEqual(found.level, before, 'the click changed the level');
  assert.equal(found.rowLevel, found.level, 'the row shows the new level');
  await page.close();
}

/** W5: a word of a saved phrase, right-clicked with Vocabulary open, shows the saved phrase in the list. */
export async function pointingAtASavedPhraseShowsItInTheList(ctx) {
  const page = await openBook(ctx, WIDE);
  const run = await page.evaluate(() => {
    const h = window.__e2e;
    const words = h.words();
    const first = words.findIndex((s) => h.inView(s) && s.textContent === 'una');
    return words.slice(first, first + 3).map((s) => h.rect(s));
  });
  const [a, , c] = run;
  const steps = 12;
  await page.mouse('mouseMoved', a.x, a.y);
  await page.mouse('mousePressed', a.x, a.y, { button: 'left', buttons: 1, clickCount: 1 });
  for (let i = 1; i <= steps; i++) {
    await settle(page, 16);
    await page.mouse('mouseMoved', a.x + ((c.x - a.x) * i) / steps, a.y + ((c.y - a.y) * i) / steps, { button: 'left', buttons: 1 });
  }
  await page.mouse('mouseReleased', c.x, c.y, { button: 'left', buttons: 0, clickCount: 1 });
  await page.waitFor(() => (window.__e2e.labelOf(window.__e2e.popup()) ?? '').startsWith('Phrase: '), { message: 'the phrase sheet' });
  // Picking a level saves the phrase.
  const learning = await page.waitFor(
    () => {
      const b = [...window.__e2e.popup().querySelectorAll('.level-band button')].find((x) => (x.getAttribute('aria-label') ?? window.__e2e.text(x).trim()) === 'Learning');
      return b ? window.__e2e.rect(b) : null;
    },
    { message: 'the Learning button' },
  );
  await page.click(learning.x, learning.y);
  await settle(page, 400);
  await page.key('Escape');
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'the sheet closes' });
  await openColumn(page, 'Vocabulary', '#vocab-panel');
  // Where the phrase's middle word is now: the page may have slid aside for the column.
  const middle = await page.evaluate(() => {
    const h = window.__e2e;
    const words = h.words();
    const first = words.findIndex((s) => h.inView(s) && s.textContent === 'una');
    return h.rect(words[first + 1]);
  });
  await page.rightClick(middle.x, middle.y);
  await page.waitFor(() => document.querySelector('#vocab-panel .vb-item.shown'), { message: 'the saved phrase is shown in the list' });
  assert.equal(await page.evaluate(() => window.__e2e.popup()), null, 'no card or sheet opens');
}

const contentsState = (page) =>
  page.evaluate(() => {
    const panel = document.querySelector('#toc-panel');
    const back = panel.querySelector('.toc-back-btn');
    const entries = [...panel.querySelectorAll('.toc-entry')].map((li) => ({
      name: li.querySelector('.toc-name')?.textContent.trim(),
      note: li.querySelector('.toc-note')?.textContent.trim() ?? null,
      cls: li.className,
    }));
    return {
      open: panel.classList.contains('open'),
      back: back ? { text: back.textContent.trim(), ...window.__e2e.rect(back) } : null,
      entries,
    };
  });

const entryCenter = (page, name) =>
  page.waitFor(
    (n) => {
      const link = [...document.querySelectorAll('#toc-panel .toc-link')].find((b) => b.querySelector('.toc-name')?.textContent.trim() === n);
      return link ? window.__e2e.rect(link) : null;
    },
    { message: `the entry ${name}` },
    name,
  );

/**
 * W4 (3B): on a computer Contents stays open after a jump. The entry looked at gets a blue edge and "Viewing",
 * the entry left keeps its mark as "Your place", and Back to my place sits at the top of the column, in the same spot
 * after every jump. ↑ and ↓ move through the entries and Enter goes there. Back to my place returns and goes away.
 */
export async function contentsStaysOpenBesideThePage(ctx) {
  const page = await openBook(ctx, WIDE);
  await openColumn(page, 'Contents', '#toc-panel');
  const before = await contentsState(page);
  assert.equal(before.back, null, 'no Back to my place before a jump');
  const [first, , last] = before.entries;
  assert.match(first.cls, /\bhere\b/, 'the reader is in the first entry');

  const target = await entryCenter(page, last.name);
  await page.click(target.x, target.y);
  await page.waitFor(() => !window.__e2e.busy() && document.querySelector('#toc-panel .toc-back-btn'), { message: 'Back to my place' });
  await settle(page);
  const after = await contentsState(page);
  assert.ok(after.open, 'Contents stays open');
  assert.match(after.back.text, /^Back to my place: /, `the button (${after.back.text})`);
  assert.match(after.entries[0].cls, /\bhere\b/, 'the entry left keeps its mark');
  assert.match(after.entries[0].note, /^Your place/, `the entry left (${after.entries[0].note})`);
  assert.match(after.entries[2].cls, /\bnow\b/, 'the entry looked at has the blue edge');
  assert.match(after.entries[2].note, /^Viewing/, `the entry looked at (${after.entries[2].note})`);
  assert.equal(await page.evaluate(() => document.querySelector('.action-toast')), null, 'no slip beside the column');

  // By the keys: up to the middle entry and Enter; the button keeps its spot, and the first place stays kept.
  await page.evaluate(() => document.querySelectorAll('#toc-panel .toc-link')[2].focus());
  await page.key('ArrowUp');
  assert.equal(await page.evaluate(() => document.activeElement?.querySelector('.toc-name')?.textContent.trim()), before.entries[1].name, '↑ moves to the entry above');
  await page.key('Enter');
  await page.waitFor((n) => document.querySelector('#toc-panel .toc-entry.now .toc-name')?.textContent.trim() === n, { message: 'the middle entry looked at' }, before.entries[1].name);
  await settle(page);
  const second = await contentsState(page);
  assert.ok(second.open, 'Contents stays open after a jump by the keys');
  assert.deepEqual([second.back.x, second.back.y], [after.back.x, after.back.y], 'Back to my place stays in its spot');
  assert.equal(second.back.text, after.back.text, 'the place kept is still the first one');

  const back = await page.buttonCenter('Back to my place', { within: '#toc-panel', partial: true });
  await page.click(back.x, back.y);
  await page.waitFor(() => !window.__e2e.busy() && !document.querySelector('#toc-panel .toc-back-btn'), { message: 'back, and the button goes' });
  const home = await contentsState(page);
  assert.ok(home.open, 'Contents is still open');
  assert.match(home.entries[0].note ?? '', /^You are here/, `back in the first entry (${home.entries[0].note})`);
  assert.equal(home.entries.filter((e) => /\bnow\b/.test(e.cls)).length, 0, 'no entry looked at');
}

/** W4: on a phone Contents still closes after a jump, and the slip offers the way back. */
export async function contentsClosesAfterAJumpOnAPhone(ctx) {
  const page = await openBook(ctx, { width: 390, height: 844, mobile: true });
  await page.openPlace('Contents');
  await page.waitFor(() => document.querySelector('#toc-panel.open'), { message: 'Contents opens' });
  await settle(page, 400);
  const { entries } = await contentsState(page);
  const target = await entryCenter(page, entries[2].name);
  await page.click(target.x, target.y);
  await page.waitFor(() => !document.querySelector('#toc-panel.open') && !window.__e2e.busy(), { message: 'Contents closes' });
  await page.waitFor(() => window.__e2e.button('Back to my place', document, true), { message: 'the slip offers the way back' });
}


/**
 * Tab reaches the list (readers finding 8): the list is one Tab stop, the first row until the keys move to another
 * (roving tabindex); from it ↓ goes on to the next row, and Tab back into the list comes to the row the keys are on.
 */
export async function vocabularyListIsOneTabStop(ctx) {
  const page = await openBook(ctx, WIDE);
  await openColumn(page, 'Vocabulary', '#vocab-panel');
  await page.waitFor(() => document.querySelector('#vocab-panel .vt-none-marked'), { message: 'the list with no word marked yet' });
  await page.clickButton('Unknown', { within: '#vocab-panel .vt-level-row', partial: true });
  await page.waitFor(() => document.querySelectorAll('#vocab-panel .vb-row').length > 3, { message: 'the list' });
  const stops = () => page.evaluate(() => [...document.querySelectorAll('#vocab-panel .vb-row-btn[tabindex="0"]')].map((b) => b.closest('.vb-row').dataset.key));
  const keys = (await vocabState(page)).keys;
  assert.deepEqual(await stops(), [keys[0]], 'one row is a Tab stop: the first');
  const onRow = () => page.evaluate(() => document.activeElement?.closest('#vocab-panel .vb-row')?.dataset.key ?? null);
  let row = null;
  for (let i = 0; i < 30 && row === null; i++) {
    await page.key('Tab');
    row = await onRow();
  }
  assert.equal(row, keys[0], 'Tab reaches the first row');
  await page.key('ArrowDown');
  await settle(page, 250);
  assert.equal(await onRow(), keys[1], '↓ goes on to the second row');
  assert.deepEqual(await stops(), [keys[1]], 'the Tab stop moved with it');
  await page.key('Tab', { shift: true });
  assert.equal(await onRow(), null, 'Shift+Tab leaves the list');
  assert.ok(await page.evaluate(() => document.activeElement?.closest('#vocab-panel') !== null), 'Shift+Tab goes back along the panel, not to the footline');
  await page.key('Tab');
  assert.equal(await onRow(), keys[1], 'Tab comes back to the row the keys are on');
  await page.key('Enter');
  await settle(page, 250);
  assert.ok((await vocabState(page)).entry, 'Enter opens its word');
}

/**
 * A very long word in the list leaves room for the › that opens it: beside a definition the word pushed both out of the
 * row, where a pointer could not reach them (24 Dec 2026).
 */
export async function aVeryLongWordKeepsItsRowsArrow(ctx) {
  const page = await openBook(ctx, WIDE, ctx.books.germanLongestWord);
  await openColumn(page, 'Vocabulary', '#vocab-panel');
  await page.waitFor(() => document.querySelector('#vocab-panel .vt-none-marked'), { message: 'the list with no word marked yet' });
  await page.clickButton('Unknown', { within: '#vocab-panel .vt-level-row', partial: true });
  await page.waitFor(() => document.querySelectorAll('#vocab-panel .vb-row').length > 3, { message: 'the list' });
  const rows = await page.evaluate(() =>
    [...document.querySelectorAll('#vocab-panel .vb-row')].map((row) => ({
      word: row.dataset.key,
      over: Math.round(row.querySelector('.vb-row-open').getBoundingClientRect().right - row.getBoundingClientRect().right),
    })),
  );
  assert.ok(rows.some(({ word }) => word.length > 50), `the long word is listed: ${rows.map((row) => row.word)}`);
  assert.deepEqual(rows.filter(({ over }) => over > 0), [], 'every arrow is inside its row');
}

/** A tab with Vocabulary open beside the book. */
async function besideVocabulary(ctx, width) {
  const page = await openFullReader(ctx, { width, height: 800, mobile: false });
  await page.openPlace('Vocabulary');
  await page.waitFor(() => document.querySelector('#vocab-panel.open .vb-row'), { message: 'the list' });
  await page.settled({ atLeast: 800 });
  return page;
}

/** Click the word at `index` among the chapter's words, wait for the text to get narrower, and say where its first line was and is. */
async function clickWordAt(page, index) {
  const before = await page.evaluate((i) => {
    window.__clicked = window.__e2e.words()[i];
    const box = window.__clicked.getBoundingClientRect();
    return { x: box.left + box.width / 2, y: box.top + box.height / 2, top: box.top, text: window.__clicked.textContent, column: window.__e2e.root().querySelector('.book-content').clientWidth };
  }, index);
  await page.click(before.x, before.y);
  await page.waitFor((was) => window.__e2e.root().querySelector('.book-content').clientWidth < was, { message: "the text narrower beside the word's page" }, before.column);
  await page.settled({ atLeast: 800 });
  // By line, not by box: the hyphen of a broken word has a box of its own.
  const lines = await page.evaluate(() => [...new Set([...window.__clicked.getClientRects()].map((r) => r.top))]);
  return { text: before.text, lines: lines.length, moved: Math.round(lines[0] - before.top) };
}

/**
 * Words are broken where the test says, at soft hyphens in the longer words. Where a browser breaks
 * them by itself differs from one machine to the next: on GitHub no word on screen was broken at any width.
 */
async function breakWordsAnywhere(page) {
  await page.evaluate(() => {
    const style = document.createElement('style');
    style.textContent = '.book-content * { hyphens: manual !important; }';
    window.__e2e.root().append(style);
    for (const word of window.__e2e.words()) {
      const text = word.firstChild;
      if (word.childNodes.length === 1 && text.nodeType === Node.TEXT_NODE && text.data.length > 5) text.data = text.data.replace(/(?<=..)(?=..)/g, '\u00AD');
    }
  });
  await page.settled({ atLeast: 300 });
}

/** A word on screen, on one line, that the narrower text breaks over two. */
async function aWordThatGetsBroken(ctx, width) {
  const page = await besideVocabulary(ctx, width);
  await breakWordsAnywhere(page);
  const onOneLine = await page.evaluate(() =>
    window.__e2e.words().flatMap((word, i) => (window.__e2e.inView(word) && word.getClientRects().length === 1 ? [i] : [])),
  );
  await clickWordAt(page, onOneLine[Math.floor(onOneLine.length / 3)]);
  const broken = await page.evaluate((indexes) => indexes.find((i) => window.__e2e.words()[i].getClientRects().length > 1) ?? null, onOneLine);
  await page.close();
  assert.notEqual(broken, null, 'the narrower text breaks a word on screen over two lines');
  return broken;
}

/**
 * Vocabulary open beside the book, a click on a word that the narrower text breaks over two lines: its first line stays where the word was (24 Dec
 * 2026: it went up by half a line, about 15 px).
 */
export async function aClickedWordThatGetsBrokenOverTwoLinesStaysWhereItIs(ctx) {
  const width = 1280;
  const broken = await aWordThatGetsBroken(ctx, width);
  const page = await besideVocabulary(ctx, width);
  await breakWordsAnywhere(page);
  const { text, lines, moved } = await clickWordAt(page, broken);
  assert.equal(lines, 2, `"${text}" is broken over two lines`);
  assert.ok(Math.abs(moved) <= 2, `"${text}" moved ${moved} px as its page opened`);
  await page.close();
}

/**
 * Vocabulary open beside the book, a click on a word opens the word's page in a second column and the text gets
 * narrower beside it: the clicked word stays where it is on screen (24 Dec 2026: the first word on screen was kept
 * instead, and the clicked word went down by 101 px at 1440 px wide and 268 px at 1280). In Chrome, and without scroll
 * anchoring, as in Safari.
 */
export async function aClickedWordStaysWhereItIsAsItsPageOpensBesideVocabulary(ctx) {
  for (const [width, height, safari] of [[1280, 800, false], [1440, 900, false], [1440, 900, true]]) {
    const page = await openFullReader(ctx, { width, height, mobile: false, ...(safari && { before: (p) => p.session.send('Page.addScriptToEvaluateOnNewDocument', { source: SAFARI }) }) });
    await page.openPlace('Vocabulary');
    // No words are listed until the whole book has been read through.
    await page.waitFor(() => document.querySelector('#vocab-panel.open .vb-row'), { timeout: 60_000, message: 'the list' });
    await page.settled({ atLeast: 800 });
    const word = await page.evaluate(() => {
      const unknown = window.__e2e.words().filter((w) => window.__e2e.inView(w) && w.dataset.level === '0' && w.textContent.length > 3);
      window.__clicked = unknown[Math.floor(unknown.length / 3)];
      const box = window.__clicked.getBoundingClientRect();
      return { x: box.left + box.width / 2, y: box.top + box.height / 2, top: box.top, text: window.__clicked.textContent, column: window.__e2e.root().querySelector('.book-content').clientWidth };
    });
    await page.click(word.x, word.y);
    await page.waitFor((before) => window.__e2e.root().querySelector('.book-content').clientWidth < before, { message: "the text narrower beside the word's page" }, word.column);
    await page.settled({ atLeast: 800 });
    const moved = (await page.evaluate(() => window.__clicked.getBoundingClientRect().top)) - word.top;
    assert.ok(Math.abs(moved) <= 2, `at ${width} px wide${safari ? ', as in Safari' : ''}, "${word.text}" moved ${Math.round(moved)} px as its page opened`);
    await page.close();
  }
}
