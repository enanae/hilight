/**
 * Notes on words and phrases (src/notes/, NoteField.tsx), and a "Words in
 * phrases" practice session (src/practice/phrase-words.ts). Phone size with
 * touch, unless NOTES_SHOTS_SIZE says desktop.
 *
 * NOTES_SHOTS=<dir> also writes screenshots of each state into <dir>;
 * NOTES_SHOTS_SIZE=desktop runs at 1280 × 800 with a mouse, and
 * NOTES_SHOTS_THEME=dark stores the dark colour scheme first.
 */
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';

export const knownDefects = {};

const SHOTS = process.env.NOTES_SHOTS ?? '';
const DESKTOP = process.env.NOTES_SHOTS_SIZE === 'desktop';
const THEME = process.env.NOTES_SHOTS_THEME ?? '';
const TAG = `${DESKTOP ? 'desktop' : 'phone'}-${THEME || 'light'}`;

async function shot(page, name) {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  await sleep(250);
  await page.screenshot(`${SHOTS}/${TAG}-${name}.png`);
}

async function openBook(ctx, settings = {}) {
  const page = await ctx.newPage(DESKTOP ? { width: 1280, height: 800 } : {});
  await page.goto(ctx.appUrl);
  const stored = { ...settings, ...(THEME ? { 'hilight-theme': THEME } : {}) };
  if (Object.keys(stored).length > 0) {
    await page.evaluate((s) => {
      for (const [key, value] of Object.entries(s)) localStorage.setItem(key, value);
    }, stored);
    await page.reload();
  }
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  return page;
}

/** Show the chapter "La montaña", where "mostraba" and "mostraban" are, unless it is shown already. */
async function toMountain(page) {
  if (await page.evaluate(() => window.__e2e.words('mostraba').length > 0)) return;
  await page.clickButton('Contents', { within: '.reader-toolbar' });
  await page.waitFor(() => document.querySelector('#toc-panel.open'), { message: 'the contents panel' });
  await page.clickButton('La montaña', { within: '#toc-panel' });
  await page.waitFor(() => !document.querySelector('#toc-panel.open') && !window.__e2e.busy(), { message: 'La montaña shown' });
}

/** Long press a word and wait until its entry shows and the sheet has settled. */
async function define(page, text, nth = 0) {
  const rect = await page.wordRect(text, nth, { scroll: true });
  assert.ok(rect, `"${text}" is in the book`);
  await page.longPress(rect.x, rect.y);
  await page.waitFor(
    (t) => {
      const popup = window.__e2e.popup();
      return window.__e2e.labelOf(popup) === `Definition of ${t}` && popup.querySelector('.hl-popup-loading') === null && popup.querySelector('.hl-popup-controls') !== null;
    },
    { message: `the definition of ${text}`, timeout: 8000 },
    text,
  );
  await sleep(300);
}

/** Type text one key at a time, as a keyboard does: each key goes through the app's key handling. */
async function type(page, text) {
  for (const char of text) await page.key(char);
}

const popupState = (page) =>
  page.evaluate(() => {
    const popup = window.__e2e.popup();
    const field = popup?.querySelector('.hl-note-input');
    return {
      label: window.__e2e.labelOf(popup) ?? null,
      value: field?.value ?? null,
      focused: field !== null && field !== undefined && document.activeElement === field,
      levels: popup?.querySelector('.hl-popup-status')?.getBoundingClientRect().top ?? null,
      moves: popup?.querySelector('.hl-popup-moves')?.getBoundingClientRect().top ?? null,
      fieldBottom: field?.getBoundingClientRect().bottom ?? null,
      popupBottom: popup?.getBoundingClientRect().bottom ?? null,
      saveBottom: popup?.querySelector('.hl-note-save')?.getBoundingClientRect().bottom ?? null,
      title: popup?.querySelector('.hl-note-title')?.textContent ?? null,
      note: popup?.querySelector('.hl-note-text')?.textContent ?? null,
      add: popup?.querySelector('.hl-note-add') !== null && popup?.querySelector('.hl-note-add') !== undefined,
    };
  });

/** Scroll the popup's body to a control under the definition, then tap it. */
async function tapInBody(page, selector) {
  const rect = await page.evaluate((sel) => {
    const el = window.__e2e.popup()?.querySelector(sel);
    if (!el) return null;
    el.scrollIntoView({ block: 'nearest' });
    return window.__e2e.rect(el);
  }, selector);
  assert.ok(rect, `${selector} is in the popup`);
  await sleep(100);
  await page.click(rect.x, rect.y);
}

async function closePopup(page) {
  await page.key('Escape');
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'the popup closed' });
}

export async function noteOnAWordTypedWithShortcutKeysFollowsItsFormsAndSurvivesAReload(ctx) {
  const page = await openBook(ctx, { 'hilight-fetch-ahead': 'off' });
  await toMountain(page);
  await define(page, 'mostraba');
  const before = await popupState(page);
  assert.ok(before.add, 'a word without a note offers "Add a note"');
  const levelsBefore = await page.evaluate(() => window.__e2e.levelsOf('mostraba'));
  if (SHOTS) {
    // The link is under the definition, in the part that scrolls.
    await page.evaluate(() => window.__e2e.popup().querySelector('.hl-note-add').scrollIntoView({ block: 'nearest' }));
    await shot(page, 'popup-add-note');
  }

  await tapInBody(page, '.hl-note-add');
  await page.waitFor(() => document.activeElement?.classList.contains('hl-note-input'), { message: 'the note field focused' });
  // Digits are levels, n and p move on, a, s, i and k are shortcuts, Space pages: here they are text.
  const text = 'shown 1 2 3 nap sik';
  await type(page, text);
  const writing = await popupState(page);
  assert.equal(writing.value, text, 'every key arrived in the field');
  assert.ok(writing.focused, 'the field kept the focus');
  assert.equal(writing.label, 'Definition of mostraba', 'the popup stayed on its word');
  // The note view: the word as its title, the field, Save and Cancel; no level row, no Previous and Next.
  assert.equal(writing.title, 'mostraba', 'the word is the view\'s title');
  assert.equal(writing.levels, null, 'no level row while writing');
  assert.equal(writing.moves, null, 'no Previous and Next while writing');
  assert.ok(writing.saveBottom <= writing.popupBottom + 0.5, 'Save is inside the visible popup');
  assert.deepEqual(await page.evaluate(() => window.__e2e.levelsOf('mostraba')), levelsBefore, 'typing changed no level');
  await shot(page, 'popup-note-field');

  if (DESKTOP) await page.key('Enter');
  else {
    // On a phone Enter is a new line; Save is the button.
    await page.key('Enter');
    assert.equal((await popupState(page)).value, `${text}\n`, 'Enter started a new line');
    await page.key('Backspace');
    await page.clickButton('Save', { within: '.hl-popup' });
  }
  await page.waitFor((t) => window.__e2e.popup()?.querySelector('.hl-note-text')?.textContent === t, { message: 'the note shown' }, text);
  const saved = await popupState(page);
  assert.equal(saved.levels, before.levels, 'the level row is where it was with the note shown');
  assert.deepEqual(await page.evaluate(() => window.__e2e.levelsOf('mostraba')), levelsBefore, 'a note changed no level');
  await shot(page, 'popup-with-note');
  await closePopup(page);

  // Another form of the word shows the note.
  await define(page, 'mostraban');
  assert.equal((await popupState(page)).note, text, 'the note shows on mostraban');
  await closePopup(page);

  // After a reload.
  await page.reload();
  await page.waitForBook();
  await toMountain(page);
  await define(page, 'mostraba');
  assert.equal((await popupState(page)).note, text, 'the note is there after a reload');
  await closePopup(page);

  // The vocabulary panel lists the word with its note's mark, and its search finds the note.
  await page.clickButton('Vocab', { within: '.reader-toolbar' });
  await page.waitFor(() => document.querySelector('#vocab-panel.open'), { message: 'the vocabulary panel' });
  const search = await page.evaluate(() => window.__e2e.rect(document.querySelector('#vocab-panel .vocab-search')));
  await page.click(search.x, search.y);
  await type(page, 'sik');
  const rows = await page.waitFor(
    () => {
      const list = [...document.querySelectorAll('#vocab-panel .vb-row')];
      return list.length > 0 ? list.map((r) => ({ text: r.querySelector('.vb-row-word')?.textContent, note: r.querySelector('.vb-note-mark') !== null })) : null;
    },
    { message: 'the word found by its note' },
  );
  // The panel lists the book's words by dictionary form: each row found wears the note's mark.
  assert.ok(rows.length > 0 && rows.every((r) => r.note), `the search finds the word by its note (${JSON.stringify(rows)})`);
  // A tap on the row opens its peek, and Open entry the word's entry, which shows the note.
  const row = await page.evaluate(() => window.__e2e.rect(document.querySelector('#vocab-panel .vb-row-btn')));
  await page.click(row.x, row.y);
  await page.clickButton('Open entry', { within: '#vocab-panel' });
  await page.waitFor((t) => document.querySelector('#vocab-panel .vb-entry-note')?.textContent.includes(t), { message: 'the note in the word\'s entry' }, text);
  await shot(page, 'panel-word-note');
}

/** Drag along "Marta vivía en" to select the phrase. */
async function selectThree(page) {
  const run = await page.evaluate(() => {
    const h = window.__e2e;
    const words = h.words();
    const first = words.findIndex((s) => h.inView(s) && s.textContent === 'Marta');
    return words.slice(first, first + 3).map((s) => h.rect(s));
  });
  if (DESKTOP) {
    await page.mouse('mouseMoved', run[0].x, run[0].y);
    await page.mouse('mousePressed', run[0].x, run[0].y, { button: 'left', buttons: 1, clickCount: 1 });
    for (let i = 1; i <= 12; i++) {
      await sleep(16);
      await page.mouse('mouseMoved', run[0].x + ((run[2].x - run[0].x) * i) / 12, run[0].y, { buttons: 1 });
    }
    await page.mouse('mouseReleased', run[2].x, run[2].y, { button: 'left', buttons: 0, clickCount: 1 });
  } else {
    await page.touch('touchStart', [run[0]]);
    for (let i = 1; i <= 12; i++) {
      await sleep(16);
      await page.touch('touchMove', [{ x: run[0].x + ((run[2].x - run[0].x) * i) / 12, y: run[0].y }]);
    }
    await sleep(16);
    await page.touch('touchEnd', []);
  }
  await page.waitFor(() => window.__e2e.popupLabel() === 'Phrase: Marta vivía en', { message: 'the phrase sheet' });
}

export async function noteOnASavedPhrase(ctx) {
  const page = await openBook(ctx);
  await selectThree(page);
  // A phrase not saved has no note.
  assert.equal(await page.evaluate(() => window.__e2e.popup().querySelector('.hl-note-add')), null, 'no note before the phrase is saved');
  const learning = await page.waitFor(() => {
    const b = [...window.__e2e.popup().querySelectorAll('.status-choice button')].find((x) => window.__e2e.text(x).trim() === 'Learning');
    return b ? window.__e2e.rect(b) : null;
  }, { message: 'the Learning button' });
  await page.click(learning.x, learning.y);
  // "Add a note" is in the sheet's menu.
  await page.clickButton('More', { within: '.hl-popup' });
  await page.clickButton('Add a note', { within: '.hl-popup' });
  await page.waitFor(() => document.activeElement?.classList.contains('hl-note-input'), { message: 'the note field focused' });
  const text = 'where she lived 2';
  await type(page, text);
  assert.equal(await page.evaluate(() => window.__e2e.popupLabel()), 'Phrase: Marta vivía en', 'the sheet stayed on its phrase');
  await page.clickButton('Save', { within: '.hl-popup' });
  await page.waitFor((t) => window.__e2e.popup()?.querySelector('.hl-note-text')?.textContent === t, { message: 'the phrase note shown' }, text);
  assert.match(await page.evaluate(() => window.__e2e.popup().querySelector('.status-choice .current')?.textContent ?? ''), /Learning/, 'the note left the status as it was');
  await shot(page, 'phrase-sheet-with-note');
  await closePopup(page);

  await page.reload();
  await page.waitForBook();
  await page.clickButton('Vocab', { within: '.reader-toolbar' });
  await page.waitFor(() => document.querySelector('#vocab-panel.open'), { message: 'the vocabulary panel' });
  await page.choose('Show', 'phrases', { within: '#vocab-panel' });
  const search = await page.evaluate(() => window.__e2e.rect(document.querySelector('#vocab-panel .vocab-search')));
  await page.click(search.x, search.y);
  await type(page, 'she lived');
  const row = await page.waitFor(() => {
    const r = document.querySelector('#vocab-panel .vb-phrase-row');
    return r ? { note: r.querySelector('.vb-note-text')?.textContent ?? null, mark: r.querySelector('.vb-note-mark') !== null } : null;
  }, { message: 'the phrase found by its note' });
  assert.deepEqual(row, { note: text, mark: true });
}

/** Two saved phrases that share "señales", written into the phrases' database before the app reads it. */
async function seedPhrases(page) {
  await page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const open = indexedDB.open('hilight-phrases', 1);
        open.onupgradeneeded = () => {
          const store = open.result.createObjectStore('phrases', { keyPath: ['language', 'id'] });
          store.createIndex('by_language', 'language');
        };
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const tx = open.result.transaction('phrases', 'readwrite');
          const row = (text, words, translation, sentence, saved) => ({ language: 'es', id: words.join(' '), text, words, translation, sentence, book: null, level: 1, saved });
          tx.objectStore('phrases').put(row('no mostraba señales', ['no', 'mostraba', 'señales'], 'showed no signs', 'Las paredes de piedra no mostraban señales de vida, y el suelo no mostraba señales de pasos.', '2026-11-30T10:00:00.000Z'));
          tx.objectStore('phrases').put(row('señales de vida', ['señales', 'de', 'vida'], 'signs of life', 'Las paredes de piedra no mostraban señales de vida, y el suelo no mostraba señales de pasos.', '2026-11-30T11:00:00.000Z'));
          tx.oncomplete = () => {
            open.result.close();
            resolve(true);
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
  );
}

export async function wordsInPhrasesSessionWithAGapCardAndASideBySideCard(ctx) {
  const page = await ctx.newPage(DESKTOP ? { width: 1280, height: 800 } : {});
  await page.goto(ctx.appUrl);
  await seedPhrases(page);
  await page.evaluate((theme) => {
    localStorage.setItem('hilight-practice-phrase-word-cards', 'gap,meaning,side');
    localStorage.setItem('hilight-practice-sentence', 'off');
    if (theme) localStorage.setItem('hilight-theme', theme);
  }, THEME);
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  const countsBefore = await page.counts();

  await page.clickButton('Vocab', { within: '.reader-toolbar' });
  await page.waitFor(() => document.querySelector('#vocab-panel.open'), { message: 'the vocabulary panel' });
  await page.clickButton('Practice', { within: '#vocab-panel' });
  await page.waitFor(() => document.querySelector('.modal.practice-content[open]'), { message: 'the practice dialog' });
  await page.clickButton('Any of my Spanish words', { within: '.practice', partial: true });
  await page.clickButton('Words in phrases', { within: '.practice' });
  await page.clickButton('20', { within: '.practice-size' });
  await page.waitFor(() => document.querySelector('.practice-start:not(:disabled)'), { message: 'cards to practise' });
  await shot(page, 'practice-start');
  await page.evaluate(() => document.querySelector('.practice-start').click());

  const kinds = new Map();
  for (let i = 0; i < 20; i++) {
    const state = await page.waitFor(
      () => {
        const summary = document.querySelector('.practice-summary');
        if (summary) return { summary: summary.textContent };
        const card = document.querySelector('.practice-phrase-word');
        return card ? { kind: card.dataset.kind, blank: card.querySelector('.practice-blank') !== null, lines: card.querySelectorAll('.practice-side-list li').length, text: card.textContent } : null;
      },
      { message: 'a card or the end' },
    );
    if (state.summary) {
      assert.match(state.summary, /^\d+ cards: \d+ known, \d+ missed\.$/, `the end says cards: ${state.summary}`);
      break;
    }
    const first = !kinds.has(state.kind);
    kinds.set(state.kind, state);
    if (state.kind === 'gap') assert.ok(state.blank, 'a gap card has a blank');
    if (state.kind === 'side') assert.equal(state.lines, 2, 'the side-by-side card lists both phrases');
    if (first) await shot(page, `card-${state.kind}-front`);
    await page.key(' ');
    await page.waitFor(() => document.querySelector('.practice-knew'), { message: 'the card turned' });
    if (state.kind === 'side') assert.equal(await page.evaluate(() => document.querySelectorAll('.practice-side-list .practice-translation-text').length), 2, 'translations shown once turned');
    if (state.kind === 'meaning') await page.waitFor(() => document.querySelector('.practice-side-by-side .hl-popup-defs, .practice-side-by-side .practice-note + .practice-note'), { message: 'the dictionary meaning' });
    if (first) await shot(page, `card-${state.kind}-back`);
    const position = await page.evaluate(() => document.querySelector('.practice-position')?.textContent ?? '');
    await page.key('2');
    await page.waitFor((p) => document.querySelector('.practice-summary') || (document.querySelector('.practice-position')?.textContent ?? '') !== p, { message: 'the next card' }, position);
  }
  assert.ok(kinds.has('gap'), 'the session had a gap card');
  assert.ok(kinds.has('side'), 'the session had a side-by-side card');
  assert.ok(kinds.has('meaning'), 'the session had a meaning card');
  // No level changed: the book's counts are as they were.
  await page.key('Escape');
  assert.deepEqual(await page.counts(), countsBefore, 'no word changed level');
}

/**
 * The note view on a small phone (375 × 667) with the keyboard up, simulated by a visual viewport 300 px shorter
 * than the window: the sheet stands on the keyboard's top edge, the whole field and both buttons show, nothing
 * covers the field; Back throws the draft away; when the keyboard goes, the sheet is back where it was.
 */
export async function noteViewOnASmallPhoneWithTheKeyboardUp(ctx) {
  const page = await ctx.newPage({ width: 375, height: 667 });
  await page.goto(ctx.appUrl);
  await page.evaluate((theme) => {
    localStorage.setItem('hilight-fetch-ahead', 'off');
    if (theme) localStorage.setItem('hilight-theme', theme);
  }, THEME);
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  await toMountain(page);
  // A stand-in for the visual viewport, which a phone's keyboard shortens.
  await page.evaluate(() => {
    const fake = new EventTarget();
    const state = { height: innerHeight };
    Object.defineProperties(fake, {
      width: { get: () => innerWidth },
      height: { get: () => state.height },
      offsetTop: { get: () => 0 },
      offsetLeft: { get: () => 0 },
      scale: { get: () => 1 },
    });
    Object.defineProperty(window, 'visualViewport', { configurable: true, get: () => fake });
    window.__keyboard = (up) => {
      state.height = up ? innerHeight - 300 : innerHeight;
      document.querySelector('#fake-keyboard')?.remove();
      if (up) {
        const board = document.createElement('div');
        board.id = 'fake-keyboard';
        board.style.cssText = 'position:fixed;left:0;right:0;bottom:0;height:300px;background:#8f949c;z-index:2147483647;display:grid;place-items:center;font:600 16px system-ui;color:#fff';
        board.textContent = 'keyboard (simulated)';
        document.body.append(board);
      }
      fake.dispatchEvent(new Event('resize'));
    };
  });
  await define(page, 'mostraba');
  const sheetBefore = await page.evaluate(() => window.__e2e.rect(window.__e2e.popup()));
  await tapInBody(page, '.hl-note-add');
  await page.waitFor(() => document.activeElement?.classList.contains('hl-note-input'), { message: 'the note field focused' });
  await page.evaluate(() => window.__keyboard(true));
  await sleep(300);
  await type(page, 'one two three four five six seven eight nine ten eleven twelve thirteen');
  await sleep(200);
  const view = await page.evaluate(() => {
    const popup = window.__e2e.popup();
    const box = (el) => el.getBoundingClientRect();
    const field = box(popup.querySelector('.hl-note-input'));
    const save = box(popup.querySelector('.hl-note-save'));
    const cancel = box(popup.querySelector('.hl-note-cancel'));
    const sheet = box(popup);
    const keyboardTop = innerHeight - 300;
    // What is drawn at points along the field: the field itself, nothing over it.
    const covered = [0.1, 0.5, 0.9].flatMap((fx) => [0.2, 0.8].map((fy) => {
      const el = document.elementFromPoint(field.left + fx * field.width, field.top + fy * field.height);
      return el && !el.classList.contains('hl-note-input') ? el.className : null;
    })).filter(Boolean);
    return {
      sheetBottom: sheet.bottom,
      sheetTop: sheet.top,
      keyboardTop,
      field: { top: field.top, bottom: field.bottom },
      save: save.bottom,
      cancel: cancel.bottom,
      levels: popup.querySelector('.hl-popup-status') !== null,
      moves: popup.querySelector('.hl-popup-moves') !== null,
      covered,
    };
  });
  assert.ok(Math.abs(view.sheetBottom - view.keyboardTop) < 1, `the sheet stands on the keyboard (${view.sheetBottom} against ${view.keyboardTop})`);
  assert.ok(view.sheetTop >= 0, 'the sheet starts on screen');
  assert.ok(view.field.top >= view.sheetTop && view.field.bottom <= view.keyboardTop, 'the whole field is above the keyboard');
  assert.ok(view.save <= view.keyboardTop && view.cancel <= view.keyboardTop, 'Save and Cancel are above the keyboard');
  assert.equal(view.levels, false, 'no level row while writing');
  assert.equal(view.moves, false, 'no Previous and Next while writing');
  assert.deepEqual(view.covered, [], 'nothing is drawn over the field');
  await shot(page, 'small-note-view-keyboard');

  // Back throws the draft away; the keyboard goes; the sheet is where it was.
  await page.clickButton('Back', { within: '.hl-popup' });
  await page.evaluate(() => window.__keyboard(false));
  await sleep(300);
  const after = await page.evaluate(() => ({ rect: window.__e2e.rect(window.__e2e.popup()), note: window.__e2e.popup().querySelector('.hl-note-text'), add: window.__e2e.popup().querySelector('.hl-note-add') !== null }));
  assert.equal(after.note, null, 'Back saved nothing');
  assert.ok(after.add, '"Add a note" is offered again');
  assert.ok(Math.abs(after.rect.y - sheetBefore.y) < 1, `the sheet is back where it was (${sheetBefore.y}, ${after.rect.y})`);
}
