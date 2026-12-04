/**
 * Contents and Vocabulary on a computer (stories W1 to W5, locked by Ane on 3 Dec 2026): a column over the
 * page's right margin, opened from the desk.
 */
import assert from 'node:assert/strict';

const LAPTOP = { width: 1280, height: 800, mobile: false };
const WIDE = { width: 1440, height: 900, mobile: false };

export const knownDefects = {};

const settle = (ms = 300) => new Promise((resolve) => setTimeout(resolve, ms));

async function openBook(ctx, size) {
  const page = await ctx.newPage(size);
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  await page.waitFor(() => !window.__e2e.busy(), { message: 'the book' });
  await settle();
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
  await settle(700);
  return page.evaluate((sel) => Math.round(document.querySelector(sel).getBoundingClientRect().left), selector);
}

/** W1 (1B): at 1280 px the page steps left as one piece, so the column covers no line end; closing brings it back. */
export async function columnOnALaptopCoversNoLineEnd(ctx) {
  const page = await openBook(ctx, LAPTOP);
  const before = await wordsOnScreen(page);
  assert.ok(before.length > 20, 'words on screen');
  for (const [name, selector] of [['Vocabulary', '#vocab-panel'], ['Contents', '#toc-panel']]) {
    const columnLeft = await openColumn(page, name, selector);
    const after = await wordsOnScreen(page);
    assert.equal(after.length, before.length, `the same words on screen with ${name} open`);
    const shift = after[0].left - before[0].left;
    assert.ok(shift < 0, `the page moved left for ${name} (by ${shift})`);
    after.forEach((w, i) => {
      assert.equal(w.top, before[i].top, `no line rewraps with ${name} open (word ${i})`);
      assert.ok(Math.abs(w.left - before[i].left - shift) <= 1, `the page moves as one piece (word ${i})`);
      assert.ok(w.right <= columnLeft, `word ${i} ends at ${w.right}, left of the ${name} column at ${columnLeft}`);
    });
    await page.clickButton('Close', { within: '#footline' });
    await settle(700);
    assert.deepEqual(await wordsOnScreen(page), before, `closing ${name} brings the page back`);
  }
}

/** W1: where the margin already has room for the column, the page does not move. */
export async function columnOnAWideScreenLeavesThePage(ctx) {
  const page = await openBook(ctx, WIDE);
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
      peeked: panel.querySelector('.vb-row.open')?.dataset.key ?? null,
      entry: panel.classList.contains('showing-entry'),
      keys,
      active: document.activeElement?.className ?? '',
    };
  });

/** W2: the list's keys, from opening Vocabulary to closing it again. */
export async function vocabularyListWorksFromTheKeyboard(ctx) {
  const page = await openBook(ctx, WIDE);
  await openColumn(page, 'Vocabulary', '#vocab-panel');
  await page.waitFor(() => document.querySelectorAll('#vocab-panel .vb-row').length > 3, { message: 'the list' });
  const step = async (key) => {
    await page.key(key);
    await settle(250);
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
  assert.equal(state.peeked, word, 'Enter opens its sentence');
  state = await step('Enter');
  assert.ok(state.entry, 'Enter again opens its entry');
  state = await step('Escape');
  assert.ok(!state.entry && state.peeked === word, 'Escape goes back to the list, the sentence still open');
  state = await step('Escape');
  assert.equal(state.peeked, null, 'Escape closes the sentence');
  const before = await page.evaluate((w) => document.querySelector(`#vocab-panel .vb-row[data-key="${w}"] .vb-row-word`)?.dataset.level, word);
  await step('3');
  const after = await page.evaluate((w) => document.querySelector(`#vocab-panel .vb-row[data-key="${w}"] .vb-row-word`)?.dataset.level, word);
  assert.notEqual(after, before, `3 sets the level of the word in focus (${before} → ${after})`);
  await step('/');
  assert.ok(await page.evaluate(() => document.activeElement?.matches('#vocab-panel .vocab-search')), '/ goes to the search');
  await page.evaluate(() => document.activeElement.blur());
  state = await step('Escape');
  assert.equal(state.open, false, 'Escape with nothing open closes Vocabulary');
}

/** W5 (4B): with Vocabulary open, right-clicking a word finds it in the list; with it closed, or Contents open, the card opens. */
export async function pointingAtTheBookSearchesTheWordList(ctx) {
  const page = await openBook(ctx, WIDE);
  await openColumn(page, 'Vocabulary', '#vocab-panel');
  const { x, y } = await page.wordRect('ventana');
  await page.rightClick(x, y);
  await settle(800);
  const found = await page.evaluate(() => {
    const scroller = document.querySelector('#vocab-panel .vocab-scroll');
    const row = scroller.querySelector('.vb-row.open');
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
  assert.equal(found.open, 'ventana', "the word's row has its sentence open");
  assert.ok(found.inView, 'the row is on screen');
  assert.ok(found.outlined, 'the word keeps its outline in the book');

  // A left click still changes the level, and the row follows at once.
  const levelOfRow = () => page.evaluate(() => document.querySelector('#vocab-panel .vb-row[data-key="ventana"] .vb-row-word')?.dataset.level);
  const before = await levelOfRow();
  await page.click(x, y);
  await page.waitFor((b) => document.querySelector('#vocab-panel .vb-row[data-key="ventana"] .vb-row-word')?.dataset.level !== b, { message: 'the row takes the new level' }, before);

  await page.clickButton('Close', { within: '#footline' });
  await settle(700);
  assert.equal(await page.evaluate(() => window.__e2e.words('ventana')[0].classList.contains('hl-pressed')), false, 'the outline goes with the column');
  const closed = await page.wordRect('ventana');
  await page.rightClick(closed.x, closed.y);
  await page.waitFor(() => window.__e2e.popup(), { message: 'with the column closed, right-click opens the card' });
  await page.key('Escape');
  await settle();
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
  await settle(800);
  const found = await page.evaluate(() => {
    const scroller = document.querySelector('#vocab-panel .vocab-scroll');
    const row = scroller.querySelector('.vb-row.open');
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
  assert.equal(found.open, 'ventana', "the word's row has its sentence open");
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
    await settle(16);
    await page.mouse('mouseMoved', a.x + ((c.x - a.x) * i) / steps, a.y + ((c.y - a.y) * i) / steps, { button: 'left', buttons: 1 });
  }
  await page.mouse('mouseReleased', c.x, c.y, { button: 'left', buttons: 0, clickCount: 1 });
  await page.waitFor(() => (window.__e2e.labelOf(window.__e2e.popup()) ?? '').startsWith('Phrase: '), { message: 'the phrase sheet' });
  // Picking a level saves the phrase.
  const learning = await page.waitFor(
    () => {
      const b = [...window.__e2e.popup().querySelectorAll('.level-band button')].find((x) => window.__e2e.text(x).trim() === 'Learning');
      return b ? window.__e2e.rect(b) : null;
    },
    { message: 'the Learning button' },
  );
  await page.click(learning.x, learning.y);
  await settle(400);
  await page.key('Escape');
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'the sheet closes' });
  await openColumn(page, 'Vocabulary', '#vocab-panel');
  await page.rightClick(run[1].x, run[1].y);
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
 * W4 (3B): on a computer Contents stays open after a jump. The entry looked at gets a blue edge and "Looking here",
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
  await settle();
  const after = await contentsState(page);
  assert.ok(after.open, 'Contents stays open');
  assert.match(after.back.text, /^Back to my place · /, `the button (${after.back.text})`);
  assert.match(after.entries[0].cls, /\bhere\b/, 'the entry left keeps its mark');
  assert.match(after.entries[0].note, /^Your place/, `the entry left (${after.entries[0].note})`);
  assert.match(after.entries[2].cls, /\bnow\b/, 'the entry looked at has the blue edge');
  assert.match(after.entries[2].note, /^Looking here/, `the entry looked at (${after.entries[2].note})`);
  assert.equal(await page.evaluate(() => document.querySelector('.action-toast')), null, 'no slip beside the column');

  // By the keys: up to the middle entry and Enter; the button keeps its spot, and the first place stays kept.
  await page.evaluate(() => document.querySelectorAll('#toc-panel .toc-link')[2].focus());
  await page.key('ArrowUp');
  assert.equal(await page.evaluate(() => document.activeElement?.querySelector('.toc-name')?.textContent.trim()), before.entries[1].name, '↑ moves to the entry above');
  await page.key('Enter');
  await page.waitFor((n) => document.querySelector('#toc-panel .toc-entry.now .toc-name')?.textContent.trim() === n, { message: 'the middle entry looked at' }, before.entries[1].name);
  await settle();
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
  await settle(400);
  const { entries } = await contentsState(page);
  const target = await entryCenter(page, entries[2].name);
  await page.click(target.x, target.y);
  await page.waitFor(() => !document.querySelector('#toc-panel.open') && !window.__e2e.busy(), { message: 'Contents closes' });
  await page.waitFor(() => window.__e2e.button('Back to my place', document, true), { message: 'the slip offers the way back' });
}

/**
 * W6 (frame 2A): the open row's sentence box is as high as the word's longest sentence, not five lines whatever the
 * sentence, and › stays where it was while stepping through the sentences (design rule 2).
 */
export async function wordSentenceBoxFitsItsSentencesAndTheArrowsStayPut(ctx) {
  const page = await openBook(ctx, WIDE);
  const { x, y } = await page.wordRect('casa');
  await page.rightClick(x, y);
  await page.waitFor(() => window.__e2e.popup(), { message: 'the card' });
  await page.key('Escape');
  await openColumn(page, 'Vocabulary', '#vocab-panel');
  const peek = () =>
    page.evaluate(() => {
      const box = document.querySelector('#vocab-panel .vb-peek-sentences');
      const shown = box.querySelector('.vb-peek-sentence:not(.vb-peek-sizer)');
      const lines = Math.round(box.getBoundingClientRect().height / parseFloat(getComputedStyle(shown).lineHeight));
      const next = document.querySelector('#vocab-panel [aria-label="Next sentence"]');
      return { lines, next: window.__e2e.rect(next), disabled: next.disabled, where: document.querySelector('#vocab-panel .vb-peek-where span').textContent };
    });
  const first = await page.waitFor(() => document.querySelector('#vocab-panel .vb-peek-sentences'), { message: 'the open row' }).then(peek);
  assert.ok(first.lines < 5, `the box takes ${first.lines} lines, fewer than five, for short sentences`);
  let at = first;
  for (let i = 0; i < 6 && !at.disabled; i++) {
    await page.click(at.next.x, at.next.y);
    await settle(150);
    const now = await peek();
    assert.deepEqual([now.next.x, now.next.y], [first.next.x, first.next.y], `› stays put (${now.where})`);
    assert.equal(now.lines, first.lines, 'the box keeps its height');
    at = now;
  }
  assert.notEqual(at.where, first.where, 'it stepped through the sentences');
}
