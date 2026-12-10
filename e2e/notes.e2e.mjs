/**
 * Notes on words and phrases (src/notes/, NoteField.tsx), and a "My
 * phrases" practice session reached from Vocab (fix story FS4). Phone size with
 * touch, unless NOTES_SHOTS_SIZE says desktop.
 *
 * NOTES_SHOTS=<dir> also writes screenshots of each state into <dir>;
 * NOTES_SHOTS_SIZE=desktop runs at 1280 × 800 with a mouse, and
 * NOTES_SHOTS_THEME=dark stores the dark colour scheme first.
 */
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';

/** These tests were written for the settings that tests started with before 7 Dec 2026 (a tap changes the level; move-on and the bottom toolbar off), not a new reader's: see newPage in run.mjs. */
export const startsWithOldSettings = true;

export const knownDefects = {};

const SHOTS = process.env.NOTES_SHOTS ?? '';
const DESKTOP = process.env.NOTES_SHOTS_SIZE === 'desktop';
const THEME = process.env.NOTES_SHOTS_THEME ?? '';
const TAG = `${DESKTOP ? 'desktop' : 'phone'}-${THEME || 'light'}`;

async function shot(page, name) {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  await page.settled({ atLeast: 250 });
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
  await page.openPlace('Contents');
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
  await page.settled({ atLeast: 300 });
  // These tests are about the whole panel: a phone's sheet opens low (story LP1).
  await page.wholeSheet();
}

/** Type text one key at a time, as a keyboard does: each key goes through the app's key handling. */
async function type(page, text) {
  for (const char of text) await page.key(char);
}

const popupState = (page) =>
  page.evaluate(() => {
    const popup = window.__e2e.popup();
    const field = popup?.querySelector('.note-tab-field');
    return {
      label: window.__e2e.labelOf(popup) ?? null,
      value: field?.value ?? null,
      focused: field !== null && field !== undefined && document.activeElement === field,
      levels: popup?.querySelector('.level-band')?.getBoundingClientRect().top ?? null,
      tab: popup?.querySelector('.word-panel-tabs [aria-selected="true"]')?.textContent ?? null,
    };
  });

/**
 * Open the note of the word shown: on a phone's full panel, the "Add a note" (or "Your note") button beside Translate the
 * sentence (word panel tabs round, 9 Dec); on a laptop's card, its Note tab.
 */
async function pressNote(page) {
  const at = await page.waitFor(() => {
    const button = [...(window.__e2e.popup()?.querySelectorAll('button') ?? [])].find((b) => /^(Add a note|Your note|Note)$/.test(b.textContent.trim()));
    if (!button) return null;
    button.scrollIntoView({ block: 'nearest' });
    return window.__e2e.rect(button);
  }, { message: 'the way to the note' });
  await page.click(at.x, at.y);
}

/** Open the Note tab and tap its field. */
async function openNoteTab(page) {
  await pressNote(page);
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.note-tab-field'), { message: 'the Note tab' });
  await tapInBody(page, '.note-tab-field');
  await page.waitFor(() => document.activeElement?.classList.contains('note-tab-field'), { message: 'the note field focused' });
}

/** The note kept for the word shown, as the Note tab shows it. */
async function noteShown(page) {
  await pressNote(page);
  return page.waitFor(() => window.__e2e.popup()?.querySelector('.note-tab-field')?.value ?? null, { message: 'the note in the Note tab' });
}

/** Scroll the popup's body to a control under the definition, then tap it. */
async function tapInBody(page, selector) {
  const rect = await page.evaluate((sel) => {
    const el = window.__e2e.popup()?.querySelector(sel);
    if (!el) return null;
    el.scrollIntoView({ block: 'nearest' });
    return window.__e2e.rect(el);
  }, selector);
  assert.ok(rect, `${selector} is in the popup`);
  await page.settled({ atLeast: 100 });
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
  const levelsBefore = await page.evaluate(() => window.__e2e.levelsOf('mostraba'));

  await openNoteTab(page);
  // Digits are levels, n and p move on, a, s, i and k are shortcuts, Space pages: here they are text.
  const text = 'shown 1 2 3 nap sik';
  await type(page, text);
  const writing = await popupState(page);
  assert.equal(writing.value, text, 'every key arrived in the field');
  assert.ok(writing.focused, 'the field kept the focus');
  assert.equal(writing.label, 'Definition of mostraba', 'the popup stayed on its word');
  // The full panel has no Note tab (word panel tabs round, 9 Dec): the note stays open, with no tab pressed.
  assert.equal(writing.tab, null, 'still on the note, no tab pressed');
  assert.deepEqual(await page.evaluate(() => window.__e2e.levelsOf('mostraba')), levelsBefore, 'typing changed no level');
  await shot(page, 'popup-note-field');

  // Enter (Done on a phone) closes the keyboard; the note is saved as typed.
  await page.key('Enter');
  await page.waitFor(() => !document.activeElement?.classList.contains('note-tab-field'), { message: 'Enter left the field' });
  const saved = await popupState(page);
  assert.equal(saved.value, text, 'Enter added no new line');
  assert.equal(saved.levels, before.levels, 'the level row is where it was');
  assert.deepEqual(await page.evaluate(() => window.__e2e.levelsOf('mostraba')), levelsBefore, 'a note changed no level');
  await page.settled({ atLeast: 500 });
  await closePopup(page);

  // Another form of the word shows the note.
  await define(page, 'mostraban');
  assert.equal(await noteShown(page), text, 'the note shows on mostraban');
  await closePopup(page);

  // After a reload.
  await page.reload();
  await page.waitForBook();
  await toMountain(page);
  await define(page, 'mostraba');
  assert.equal(await noteShown(page), text, 'the note is there after a reload');
  await closePopup(page);

  // The vocabulary panel lists the word with its note's mark, and its search finds the note.
  await page.openPlace('Vocabulary');
  await page.waitFor(() => document.querySelector('#vocab-panel.open'), { message: 'the vocabulary panel' });
  const search = await searchField(page);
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
  // A tap on the row opens the word (story VT4); its note is in its Note tab (R21 D).
  const row = await page.evaluate(() => window.__e2e.rect(document.querySelector('#vocab-panel .vb-row .vb-row-btn')));
  await page.click(row.x, row.y);
  await page.waitFor(() => document.querySelector('#vocab-panel .vt-tabs'), { message: 'the word page' });
  await page.clickButton('Note', { within: '#vocab-panel .vt-tabs' });
  await page.waitFor((t) => document.querySelector('#vocab-panel .note-tab-field')?.value === t, { message: 'the note in the word\'s Note tab' }, text);
  // The field reaches down to the foot of the page, in thumb reach, with only its line under it (Ane, 10 Dec).
  const reach = await page.evaluate(() => {
    const pane = document.querySelector('#vocab-panel .vt-word-page').getBoundingClientRect();
    const field = document.querySelector('#vocab-panel .note-tab-field').getBoundingClientRect();
    return { gap: Math.round(pane.bottom - field.bottom), share: field.height / pane.height };
  });
  assert.ok(reach.gap < 60 && reach.share > 0.6, `the field fills the page (${JSON.stringify(reach)})`);
  await shot(page, 'panel-word-note');
}

/**
 * The search field's place, brought into view first: on a phone Vocabulary opens on the word looked at last, with the
 * field scrolled away under the title row (VT17); a reader then presses the Search button that has faded in there.
 */
/** A note typed a moment before the page reloads (or a tab closes, or a phone puts the app away) is kept, not lost with the wait for the keys to stop. */
export async function aNoteTypedJustBeforeAReloadIsKept(ctx) {
  const page = await openBook(ctx, { 'hilight-fetch-ahead': 'off' });
  await toMountain(page);
  await define(page, 'mostraba');
  await openNoteTab(page);
  await page.session.send('Input.insertText', { text: 'typed at the last moment' });
  await page.reload();
  await page.waitForBook();
  await toMountain(page);
  await define(page, 'mostraba');
  assert.equal(await noteShown(page), 'typed at the last moment', 'the note is there after the reload');
}

async function searchField(page) {
  const hidden = await page.evaluate(() => {
    const shortcut = document.querySelector('#vocab-panel .vt-search-shortcut');
    return shortcut && getComputedStyle(shortcut).visibility === 'visible' ? window.__e2e.rect(shortcut) : null;
  });
  if (hidden) {
    await page.click(hidden.x, hidden.y);
    await page.waitFor(() => (document.querySelector('#vocab-panel .vocab-scroll')?.scrollTop ?? 0) < 2, { message: 'the list back at its top' });
  }
  return page.evaluate(() => window.__e2e.rect(document.querySelector('#vocab-panel .vocab-search')));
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
  const learning = await page.waitFor(() => {
    const b = [...window.__e2e.popup().querySelectorAll('.level-band button')].find((x) => (x.getAttribute('aria-label') ?? window.__e2e.text(x).trim()) === 'Learning');
    return b ? window.__e2e.rect(b) : null;
  }, { message: 'the Learning button' });
  await page.click(learning.x, learning.y);
  // A phone's phrase sheet opens low (Ane, 4 Dec): the Note tab is in the whole panel.
  await page.wholeSheet();
  // The note is the panel's Note tab (story R12), as for a word.
  await page.clickButton('Note', { within: '.hl-popup .word-panel-tabs' });
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.note-tab-field'), { message: 'the note field' });
  const text = 'where she lived 2';
  await page.evaluate((t) => {
    const field = window.__e2e.popup().querySelector('.note-tab-field');
    field.value = t;
    field.dispatchEvent(new Event('input', { bubbles: true }));
  }, text);
  await page.settled({ atLeast: 600 });
  assert.equal(await page.evaluate(() => window.__e2e.popupLabel()), 'Phrase: Marta vivía en', 'the panel stayed on its phrase');
  assert.match(await page.evaluate(() => window.__e2e.popup().querySelector('.level-band [aria-pressed="true"]')?.getAttribute('aria-label') ?? ''), /Learning/, 'the note left the level as it was');
  await shot(page, 'phrase-sheet-with-note');
  await closePopup(page);

  await page.reload();
  await page.waitForBook();
  await page.openPlace('Vocabulary');
  await page.waitFor(() => document.querySelector('#vocab-panel.open'), { message: 'the vocabulary panel' });
  await page.clickButton('Phrases', { within: '#vocab-panel .vt-kind' });
  const search = await searchField(page);
  await page.click(search.x, search.y);
  await type(page, 'she lived');
  // Found by its note: one row wearing the note's mark (VT9); opened, its page shows the note under the definition.
  const mark = await page.waitFor(() => {
    const r = document.querySelector('#vocab-panel .vb-item');
    return r ? r.querySelector('.vb-note-mark') !== null : null;
  }, { message: 'the phrase found by its note' });
  assert.equal(mark, true, 'the row wears the note mark');
  await page.evaluate(() => document.querySelector('#vocab-panel .vb-item .vb-row-btn').click());
  const shown = await page.waitFor(() => document.querySelector('#vocab-panel .vt-word .vt-word-note-text')?.textContent ?? null, { message: 'the note on the phrase page' });
  assert.equal(shown, `“${text}”`);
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

export async function myPhrasesFromPracticeEndsInAPhraseSession(ctx) {
  const page = await ctx.newPage(DESKTOP ? { width: 1280, height: 800 } : {});
  await page.goto(ctx.appUrl);
  await seedPhrases(page);
  await page.evaluate((theme) => {
    if (theme) localStorage.setItem('hilight-theme', theme);
  }, THEME);
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  const countsBefore = await page.counts();

  // Kim's path in the simulated round (task 7), now that Practice lives on the desk (DD5): Practice, then My phrases.
  await page.openPlace('Practice');
  await page.waitFor(() => document.querySelector('.practice-content:is([open], .practice-column)'), { message: 'the practice dialog' });
  await page.clickButton('Words due today', { within: '.practice', partial: true });
  await page.clickButton('Phrases', { within: '.practice' });
  await page.waitFor(() => [...document.querySelectorAll('.practice-type button')].some((b) => b.getAttribute('aria-pressed') === 'true' && b.textContent === 'Phrases'), { message: 'My phrases chosen' });
  const chosen = await page.evaluate(() => [...document.querySelectorAll('.practice-type button')].find((b) => b.getAttribute('aria-pressed') === 'true')?.textContent);
  assert.equal(chosen, 'Phrases', 'My phrases is chosen');
  assert.match(await page.evaluate(() => document.querySelector('.practice').textContent), /You have 2 saved Spanish phrases\./, 'says how many phrases');
  await shot(page, 'practice-start');
  await page.evaluate(() => document.querySelector('.practice-start').click());

  for (let i = 0; i < 2; i++) {
    await page.waitFor(() => document.querySelector('.practice-card .practice-phrase'), { message: 'a phrase card' });
    assert.ok(await page.evaluate(() => document.querySelectorAll('.practice-dots .practice-dot.phrase').length === 2), 'a bar per phrase');
    if (i === 0) await shot(page, 'card-phrase');
    const card = await page.evaluate(() => document.querySelector('.practice-card .practice-phrase').textContent);
    if (await page.evaluate(() => document.querySelector('.practice-choice') !== null)) {
      await page.key('1');
      await page.key('Enter');
    } else {
      await page.key(' ');
      await page.key('2');
    }
    // The next card, or the end: keys typed while the answered card was still on screen went to it (flaky under load).
    await page.waitFor((c) => document.querySelector('.practice-end') || document.querySelector('.practice-card .practice-phrase')?.textContent !== c, { message: 'the card answered' }, card);
  }
  await page.waitFor(() => document.querySelector('.practice-end'), { message: 'the end screen' });
  await shot(page, 'practice-end');
  assert.match(await page.evaluate(() => document.querySelector('#practice-summary').textContent), /^2 phrases: /, 'the end names the phrases');
  // No level changed by itself: the book's counts are as they were.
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
  await pressNote(page);
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.note-tab-field'), { message: 'the Note tab' });
  const sheetBefore = await page.evaluate(() => window.__e2e.rect(window.__e2e.popup()));
  await tapInBody(page, '.note-tab-field');
  await page.waitFor(() => document.activeElement?.classList.contains('note-tab-field'), { message: 'the note field focused' });
  await page.evaluate(() => window.__keyboard(true));
  await page.settled({ atLeast: 300 });
  await type(page, 'one two three four five six seven eight nine ten eleven twelve thirteen');
  await page.settled({ atLeast: 200 });
  const view = await page.evaluate(() => {
    const popup = window.__e2e.popup();
    const box = (el) => el.getBoundingClientRect();
    const field = box(popup.querySelector('.note-tab-field'));
    const sheet = box(popup);
    const keyboardTop = innerHeight - 300;
    // What is drawn at points along the field: the field itself, nothing over it.
    const covered = [0.1, 0.5, 0.9].flatMap((fx) => [0.2, 0.8].map((fy) => {
      const el = document.elementFromPoint(field.left + fx * field.width, field.top + fy * field.height);
      return el && !el.classList.contains('note-tab-field') ? el.className : null;
    })).filter(Boolean);
    return {
      sheetBottom: sheet.bottom,
      sheetTop: sheet.top,
      keyboardTop,
      field: { top: field.top, bottom: field.bottom },
      levels: window.__e2e.visible(popup.querySelector('.level-band')),
      covered,
    };
  });
  assert.ok(Math.abs(view.sheetBottom - view.keyboardTop) < 1, `the sheet stands on the keyboard (${view.sheetBottom} against ${view.keyboardTop})`);
  assert.ok(view.sheetTop >= 0, 'the sheet starts on screen');
  assert.ok(view.field.top >= view.sheetTop && view.field.bottom <= view.keyboardTop, 'the whole field is above the keyboard');
  assert.equal(view.levels, false, 'no level row while writing');
  assert.deepEqual(view.covered, [], 'nothing is drawn over the field');
  await shot(page, 'small-note-view-keyboard');

  // Done closes the keyboard; the sheet is where it was, and the note is kept.
  await page.key('Enter');
  await page.evaluate(() => window.__keyboard(false));
  await page.settled({ atLeast: 300 });
  const after = await page.evaluate(() => window.__e2e.rect(window.__e2e.popup()));
  assert.ok(Math.abs(after.y - sheetBefore.y) < 1, `the sheet is back where it was (${sheetBefore.y}, ${after.y})`);
  assert.ok((await popupState(page)).value.startsWith('one two'), 'the note is kept');
}
