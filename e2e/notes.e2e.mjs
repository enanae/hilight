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
import { openNote } from './lib/open-note.mjs';
import { pointsAlong } from './lib/points.mjs';
import { chooseDueOrNew } from './lib/practice-start.mjs';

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
}

/** Type text one key at a time, as a keyboard does: each key goes through the app's key handling. */
async function type(page, text) {
  for (const char of text) await page.key(char);
}

/** The note field on the word's page in Vocabulary (the word panel holds no note since 10 Dec), and the page's word. */
const noteState = (page) =>
  page.evaluate(() => {
    const field = document.querySelector('#vocab-panel .note-tab-field');
    return {
      value: field?.value ?? null,
      focused: field !== null && document.activeElement === field,
      page: document.querySelector('#vocab-panel .vt-word')?.getAttribute('aria-label') ?? null,
    };
  });

/** Open the word's note from its panel: its page in Vocabulary, Define, "Add a note" or the note itself. */
async function pressNote(page) {
  await openNote(page);
}

/** Open the note and tap its field. */
async function openNoteTab(page) {
  await pressNote(page);
  const at = await page.evaluate(() => window.__e2e.rect(document.querySelector('#vocab-panel .note-tab-field')));
  await page.click(at.x, at.y);
  await page.waitFor(() => document.activeElement?.classList.contains('note-tab-field'), { message: 'the note field focused' });
}

/** The note kept for the word shown. */
async function noteShown(page) {
  await pressNote(page);
  return page.waitFor(() => document.querySelector('#vocab-panel .note-tab-field')?.value ?? null, { message: 'the note on the word page' });
}

/** Back from the word's page in Vocabulary to the book. */
async function closeWordPage(page) {
  await page.clickButton('Back to El reloj de la montaña', { within: '#vocab-panel' });
  await page.waitFor(() => !document.querySelector('#vocab-panel.open'), { message: 'back in the book' });
  if (await page.evaluate(() => window.__e2e.popup() !== null)) {
    await page.key('Escape');
    await page.waitFor(() => window.__e2e.popup() === null, { message: 'the panel closed' });
  }
}

export async function noteOnAWordTypedWithShortcutKeysFollowsItsFormsAndSurvivesAReload(ctx) {
  const page = await openBook(ctx, { 'hilight-fetch-ahead': 'off' });
  await toMountain(page);
  await define(page, 'mostraba');
  const levelsBefore = await page.evaluate(() => window.__e2e.levelsOf('mostraba'));

  // The note is on the word's page in Vocabulary, at the top of Define (Ane, 10 Dec).
  await openNoteTab(page);
  const shownFor = (await noteState(page)).page;
  // Digits are levels, n and p move on, a, s, i and k are shortcuts, Space pages: here they are text.
  const text = 'shown 1 2 3 nap sik';
  await type(page, text);
  const writing = await noteState(page);
  assert.equal(writing.value, text, 'every key arrived in the field');
  assert.ok(writing.focused, 'the field kept the focus');
  assert.equal(writing.page, shownFor, 'the page stayed on its word');
  assert.deepEqual(await page.evaluate(() => window.__e2e.levelsOf('mostraba')), levelsBefore, 'typing changed no level');
  await shot(page, 'word-page-note-field');

  // Enter (Done on a phone) closes the keyboard; the note is saved as typed.
  await page.key('Enter');
  await page.waitFor(() => !document.activeElement?.classList.contains('note-tab-field'), { message: 'Enter left the field' });
  assert.equal((await noteState(page)).value, text, 'Enter added no new line');
  assert.deepEqual(await page.evaluate(() => window.__e2e.levelsOf('mostraba')), levelsBefore, 'a note changed no level');
  await page.settled({ atLeast: 500 });
  await closeWordPage(page);

  // Another form of the word shows the note.
  await define(page, 'mostraban');
  assert.equal(await noteShown(page), text, 'the note shows on mostraban');
  await closeWordPage(page);

  // After a reload.
  await page.reload();
  await page.waitForBook();
  await toMountain(page);
  await define(page, 'mostraba');
  assert.equal(await noteShown(page), text, 'the note is there after a reload');
  await closeWordPage(page);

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
}

/**
 * The search field's place, brought into view first: on a phone Vocabulary opens on the word looked at last, with the
 * field scrolled away under the title row (VT17); a reader then presses the Search button that has faded in there.
 */
/** A note typed a moment before the page reloads (or a tab closes, or a phone puts the app away) is kept, not lost with the wait for the keys to stop: also on a slow phone. */
export async function aNoteTypedJustBeforeAReloadIsKept(ctx) {
  const page = await openBook(ctx, { 'hilight-fetch-ahead': 'off' });
  await toMountain(page);
  await define(page, 'mostraba');
  await openNoteTab(page);
  await page.session.send('Emulation.setCPUThrottlingRate', { rate: 6 });
  await page.session.send('Input.insertText', { text: 'typed at the last moment' });
  await page.reload();
  await page.waitForBook({ timeout: 30_000 });
  await page.session.send('Emulation.setCPUThrottlingRate', { rate: 1 });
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
  if (DESKTOP) await page.dragMouse(pointsAlong(run[0], run[2]));
  else await page.dragFinger(pointsAlong(run[0], run[2]));
  await page.waitFor(() => window.__e2e.popupLabel() === 'Phrase: Marta vivía en', { message: 'the phrase sheet' });
}

export async function noteOnASavedPhrase(ctx) {
  // The card stays after a level with "Go to the next word" turned off.
  const page = await openBook(ctx, { 'hilight-word-mode-move-on': 'off' });
  await selectThree(page);
  const learning = await page.waitFor(() => {
    const b = [...window.__e2e.popup().querySelectorAll('.level-band button')].find((x) => (x.getAttribute('aria-label') ?? window.__e2e.text(x).trim()) === 'Learning');
    return b ? window.__e2e.rect(b) : null;
  }, { message: 'the Learning button' });
  await page.click(learning.x, learning.y);
  // The note is on the phrase's page in Vocabulary, at the top of Context (Ane, 10 Dec: the panel is the low panel only).
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.word-panel-low-open'), { message: 'Open in Vocabulary' });
  await page.evaluate(() => window.__e2e.popup().querySelector('.word-panel-low-open').click());
  await page.waitFor(() => document.querySelector('#vocab-panel .vt-sheet-phrase'), { message: "the phrase's page" });
  // The page's head settles first: its definition line arrives a moment after the page and moved "Add a note" under
  // the pointer, so the press could land on "Get definition" instead (1 run in 8, and in the full run of 15 Dec).
  await page.waitFor(() => document.querySelector('#vocab-panel .vt-sheet-phrase .phrase-definition-line'), { message: "the phrase's definition line" });
  await page.settled({ atLeast: 300 });
  await page.clickButton('Add a note', { within: '#vocab-panel .vt-sheet-phrase' });
  await page.waitFor(() => document.querySelector('#vocab-panel .note-tab-field'), { message: 'the note field' });
  const text = 'where she lived 2';
  await page.evaluate((t) => {
    const field = document.querySelector('#vocab-panel .note-tab-field');
    field.value = t;
    field.dispatchEvent(new Event('input', { bubbles: true }));
  }, text);
  await page.settled({ atLeast: 600 });
  await shot(page, 'phrase-page-with-note');
  await page.clickButton('Back to El reloj de la montaña', { within: '#vocab-panel' });

  await page.reload();
  await page.waitForBook();
  await page.openPlace('Vocabulary');
  await page.waitFor(() => document.querySelector('#vocab-panel.open'), { message: 'the vocabulary panel' });
  await page.clickButton('Phrases', { within: '#vocab-panel .vt-kind' });
  const search = await searchField(page);
  await page.click(search.x, search.y);
  await type(page, 'she lived');
  // Found by its note: one row wearing the note's mark (VT9); opened, its page shows the note at the top of Context.
  const mark = await page.waitFor(() => {
    const r = document.querySelector('#vocab-panel .vb-item');
    return r ? r.querySelector('.vb-note-mark') !== null : null;
  }, { message: 'the phrase found by its note' });
  assert.equal(mark, true, 'the row wears the note mark');
  await page.evaluate(() => document.querySelector('#vocab-panel .vb-item .vb-row-btn').click());
  const shown = await page.waitFor(() => document.querySelector('#vocab-panel .vt-sheet-phrase .note-tab-field')?.value ?? null, { message: 'the note on the phrase page' });
  assert.equal(shown, text);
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
  await chooseDueOrNew(page);
  await page.clickButton('Phrases', { within: '.practice' });
  await page.waitFor(() => [...document.querySelectorAll('.practice-type button')].some((b) => b.getAttribute('aria-pressed') === 'true' && b.textContent === 'Phrases'), { message: 'My phrases chosen' });
  const chosen = await page.evaluate(() => [...document.querySelectorAll('.practice-type button')].find((b) => b.getAttribute('aria-pressed') === 'true')?.textContent);
  assert.equal(chosen, 'Phrases', 'My phrases is chosen');
  assert.match(await page.evaluate(() => document.querySelector('.practice').textContent), /You have 2 saved Spanish phrases\./, 'says how many phrases');
  await shot(page, 'practice-start');
  await page.evaluate(() => document.querySelector('.practice-start').click());

  for (let i = 0; i < 2; i++) {
    // Keys pressed while the card's choices are still looked for answer nothing.
    await page.waitFor(() => document.querySelector('.practice-card .practice-phrase') && !document.querySelector('.practice-choices-waiting'), { message: 'a phrase card' });
    assert.ok(await page.evaluate(() => document.querySelectorAll('.practice-dots .practice-dot').length === 2), 'a dot per phrase');
    if (i === 0) await shot(page, 'card-phrase');
    const card = await page.evaluate(() => document.querySelector('.practice-card .practice-phrase').textContent);
    // The choices can come a moment after the card.
    await page.waitFor(() => document.querySelector('.practice-choice, .practice-show'), { message: 'the choices, or the button that shows the definition' });
    if (await page.evaluate(() => document.querySelector('.practice-choice') !== null)) {
      const right = await page.evaluate(() => [...document.querySelectorAll('.practice-choice')].findIndex((c) => /showed no signs|signs of life/.test(c.textContent)));
      await page.key(String(right + 1));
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
  assert.match(await page.evaluate(() => document.querySelector('#practice-summary').textContent), /^You practised 2 phrases\. /, 'the end names the phrases');
  // No level changed by itself: the book's counts are as they were.
  await page.key('Escape');
  assert.deepEqual(await page.counts(), countsBefore, 'no word changed level');
}

