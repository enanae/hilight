/**
 * The storage-full drill (safety epic, S5). The browser's storage is filled
 * to the brim: IndexedDB through a tiny quota for the site, localStorage with
 * filler. The reader then opens a book, marks 50 words, saves a phrase and
 * writes a note. Every refused write must be said, nothing may crash, a
 * backup must still hold everything, and once there is room again everything
 * must be stored, with no further change needed, and the reader told so.
 * Phone size, touch.
 */
import assert from 'node:assert/strict';
import { openNote } from './lib/open-note.mjs';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { closeSettings, openCopies, openSettingsAt } from './lib/settings.mjs';

export const knownDefects = {};

const WORDS = 50;
const NOTE = 'escrita sin sitio';
const FILLER = 'e2e-filler-';

/** Fill localStorage until it refuses; returns how many filler keys it took. */
const fillLocalStorage = (page) =>
  page.evaluate((prefix) => {
    const chunk = 'x'.repeat(256 * 1024);
    let i = 0;
    for (let size = chunk.length; size >= 16; ) {
      try {
        localStorage.setItem(`${prefix}${i}`, chunk.slice(0, size));
        i++;
      } catch {
        size = Math.floor(size / 2);
      }
    }
    return i;
  }, FILLER);

const emptyLocalStorage = (page) =>
  page.evaluate((prefix) => {
    for (const key of Object.keys(localStorage)) if (key.startsWith(prefix)) localStorage.removeItem(key);
  }, FILLER);

/** Give the site's IndexedDB and caches `bytes` of room in all, or (null) the browser's own quota again. */
async function setQuota(page, origin, bytes) {
  await page.session.send('Storage.overrideQuotaForOrigin', bytes === null ? { origin } : { origin, quotaSize: bytes });
}

const messages = (page) => page.evaluate(() => [...document.querySelectorAll('.message-line-text, .slip-text')].map((m) => m.textContent));

/**
 * Mark `count` different unknown words Learning, as a new reader does: a tap opens the first one's word panel, and each
 * level pressed there goes on to the next word, which is marked in turn (or passed with Next word when it has a level,
 * or is a name). The panel is closed at the end, unless `close` is false. Returns the words.
 */
async function markWords(page, count, { close = true } = {}) {
  const marked = [];
  // The word open in the panel, read in the page.
  const shown = () => {
    const span = window.__e2e.popup() && window.__e2e.words().find((s) => s.classList.contains('hl-pressed'));
    return span ? { word: span.dataset.word, level: span.dataset.level, name: span.dataset.name !== undefined } : null;
  };
  if (!(await page.evaluate(shown))) {
    const first = await page.evaluate(() => {
      const h = window.__e2e;
      // Not under the message line, which a reader would not tap through either.
      const line = document.querySelector('.slip-area')?.firstElementChild?.getBoundingClientRect().top ?? Infinity;
      const span = h.words().find((s) => h.inView(s) && s.getBoundingClientRect().bottom < line && s.dataset.level === '0' && s.textContent.length > 3);
      return span ? h.rect(span) : null;
    });
    assert.ok(first, 'an unknown word on screen');
    await page.click(first.x, first.y);
    await page.waitFor(() => window.__e2e.popup() !== null, { message: 'the word panel' });
  }
  while (marked.length < count) {
    const now = await page.waitFor(shown, { message: 'a word in the panel' });
    if (now.level !== '0' || now.name || marked.includes(now.word)) {
      await page.clickButton('Next word', { within: '.hl-popup', partial: true });
      await page.waitFor((w) => window.__e2e.words().find((s) => s.classList.contains('hl-pressed'))?.dataset.word !== w, { message: 'the next word' }, now.word);
      continue;
    }
    await page.clickButton('Learning', { within: '.hl-popup .level-band', partial: true });
    await page.waitFor((w) => window.__e2e.levelsOf(w).every((l) => l === '1'), { message: `"${now.word}" learning` }, now.word);
    marked.push(now.word);
  }
  if (close) {
    // The panel, gone on to the next word, is closed: the reader is back on the page.
    await page.clickButton('Close', { within: '.hl-popup' });
    await page.waitFor(() => window.__e2e.popup() === null, { message: 'the word panel closed' });
  }
  return marked;
}

/** Drag along "Marta vivía en" and mark the phrase Learning. */
async function savePhrase(page) {
  await page.evaluate(() => (window.__e2e.scroller().scrollTop = 0));
  await page.settled({ atLeast: 300 });
  const run = await page.evaluate(() => {
    const h = window.__e2e;
    const words = h.words();
    const first = words.findIndex((s) => h.inView(s) && s.textContent === 'Marta');
    return words.slice(first, first + 3).map((s) => h.rect(s));
  });
  await page.touch('touchStart', [run[0]]);
  for (let i = 1; i <= 12; i++) {
    await sleep(16);
    await page.touch('touchMove', [{ x: run[0].x + ((run[2].x - run[0].x) * i) / 12, y: run[0].y }]);
  }
  await sleep(16);
  await page.touch('touchEnd', []);
  await page.waitFor(() => window.__e2e.popupLabel() === 'Phrase: Marta vivía en', { message: 'the phrase sheet' });
  const learning = await page.waitFor(() => {
    const b = [...(window.__e2e.popup()?.querySelectorAll('.level-band button') ?? [])].find((x) => (x.getAttribute('aria-label') ?? window.__e2e.text(x).trim()) === 'Learning');
    return b ? window.__e2e.rect(b) : null;
  }, { message: 'the Learning button of the phrase sheet' });
  await page.click(learning.x, learning.y);
  await page.waitFor(() => /Learning/.test(window.__e2e.popup()?.querySelector('.level-band [aria-pressed="true"]')?.getAttribute('aria-label') ?? ''), { message: 'the phrase saved as Learning' });
  await closePopup(page);
}

/** Long press "casa" and write a note on it. */
async function writeNote(page) {
  const rect = await page.wordRect('casa', 0, { scroll: true });
  await page.longPress(rect.x, rect.y);
  await page.waitFor(() => window.__e2e.labelOf(window.__e2e.popup()) === 'Definition of casa' && window.__e2e.popup().querySelector('.hl-popup-controls'), { message: 'the entry of casa', timeout: 8000 });
  // The Note tab is in the whole panel: a phone's sheet opens low (story LP1).
  await openNote(page);
  const field = await page.waitFor(() => {
    const f = document.querySelector('#vocab-panel .note-tab-field');
    if (!f) return null;
    f.scrollIntoView({ block: 'nearest' });
    return window.__e2e.rect(f);
  }, { message: 'the Note tab' });
  await page.click(field.x, field.y);
  await page.waitFor(() => document.activeElement?.classList.contains('note-tab-field'), { message: 'the note field focused' });
  for (const char of NOTE) await page.key(char);
  await page.key('Enter');
  // The note that could not be saved is said at once, where the reader is: a line that names notes too ("other
  // changes"), with Back up now, in view over the note (R22 mats-1: the note stayed on screen and looked saved). The
  // note is written in Vocabulary now (R21 D), so the line is the page's, above it, or the word sheet's.
  const said = await page.waitFor(() => {
    const line = [...document.querySelectorAll('.unsaved-line')].find((l) => {
      const r = l.getBoundingClientRect();
      const hit = r.height > 0 ? document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) : null;
      return hit !== null && l.contains(hit);
    });
    return line && /other changes/.test(line.textContent) && line.querySelector('.message-line-act')?.textContent.trim() === 'Back up now' ? line.textContent : null;
  }, { message: 'the reader is told the note was not saved, in view over the note' });
  await page.settled({ atLeast: 300 });
  // Back to the book from the word's page in Vocabulary.
  for (let i = 0; i < 3 && (await page.evaluate(() => document.querySelector('#vocab-panel.open') !== null || window.__e2e.popup() !== null)); i++) {
    await page.key('Escape');
    await sleep(300);
  }
  await page.waitFor(() => !document.querySelector('#vocab-panel.open') && window.__e2e.popup() === null, { message: 'back to the book' });
  return said;
}

async function closePopup(page) {
  await page.key('Escape');
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'the popup closed' });
}

/** Save a copy from Copies of your words; returns the parsed file. */
async function backUp(page, ctx) {
  const downloads = ctx.tempDir('downloads');
  await page.allowDownloads(downloads);
  await openCopies(page);
  await page.clickButton('Back up now', { within: '.copies-place' });
  let file = null;
  for (const deadline = Date.now() + 10_000; !file && Date.now() < deadline; await sleep(100)) {
    file = readdirSync(downloads).find((f) => f.endsWith('.json'));
  }
  assert.ok(file, 'a backup was saved while storage was full');
  await closeSettings(page);
  return JSON.parse(readFileSync(join(downloads, file), 'utf8'));
}

const storedNow = (page) =>
  page.evaluate(async () => {
    const all = (name, store) =>
      new Promise((resolve) => {
        const open = indexedDB.open(name);
        open.onsuccess = () => {
          const db = open.result;
          if (!db.objectStoreNames.contains(store)) return resolve([]);
          const get = db.transaction(store).objectStore(store).getAll();
          get.onsuccess = () => {
            db.close();
            resolve(get.result);
          };
        };
        open.onerror = () => resolve([]);
      });
    const [words, phrases, notes] = await Promise.all([all('hilight-vocab', 'words'), all('hilight-phrases', 'phrases'), all('hilight-notes', 'notes')]);
    return { words: words.map((w) => w.word), phrases: phrases.map((p) => p.text), notes: notes.map((n) => n.text) };
  });

export async function aFullStorageLosesNothingAndSaysSo(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the start screen' });
  const filler = await fillLocalStorage(page);
  assert.ok(filler > 0, 'localStorage took some filler before refusing');
  await setQuota(page, ctx.origin, 1);

  try {
    // The book opens, but cannot be kept for next time: the screen that names the cause says so (story O4), and Back
    // goes to the book, which can be read.
    await page.setInputFiles('input[type="file"][accept*=".epub"]', [ctx.books.spanish]);
    await page.waitFor(() => document.querySelector('.open-failure h2')?.textContent === 'No room for another book', {
      timeout: 15_000,
      message: 'the reader is told the book could not be kept',
    });
    // With no book kept to remove, the advice is to make room on the device, not "Remove a book you have finished".
    await page.waitFor(() => document.querySelector('.open-failure-next')?.textContent.startsWith('Make room on the device'), {
      message: 'advice that fits a reader with no books kept',
    });
    assert.ok(!(await page.evaluate(() => document.querySelector('.open-failure').textContent.includes('Your words are safe'))), 'no talk of words a new reader does not have');
    await page.clickButton('Back to El reloj de la montaña', { within: '.open-failure' });
    await page.waitFor(() => !document.querySelector('.open-failure'), { message: 'back to the book' });
    await page.waitForBook();

    // The first mark that cannot be saved is said at once, in the page's message line, in place of "…: Learning",
    // which would say it was (R22 mats-1).
    const marked = await markWords(page, 1);
    await page.waitFor(() => /^Your words\b.* not saved\.This device is full\./.test(document.querySelector('.slip-area .unsaved-line .message-line-text')?.textContent ?? ''), {
      timeout: 2000,
      message: 'the reader is told at once that the word was not saved',
    });
    marked.push(...(await markWords(page, WORDS - 1)));
    assert.ok(await page.evaluate(() => document.querySelector('.slip-area .unsaved-line') !== null), 'the message stays while the reader goes on marking');
    await savePhrase(page);
    const noteSaid = await writeNote(page);
    assert.match(noteSaid, /^Your words, phrases and other changes are not saved/, 'one message names every kind of change not saved');
    const said = await messages(page);

    // Nothing is stored, nothing crashed, and every change still shows.
    const stored = await storedNow(page);
    assert.deepEqual(stored.words, [], `no word could be stored (${stored.words.length} were)`);
    assert.deepEqual(page.errors.filter((e) => !e.includes('Failed to load resource') && !/could not save|QuotaExceeded|quota/i.test(e)), [], 'no uncaught errors');
    for (const word of marked.slice(0, 5)) assert.ok((await page.evaluate((w) => window.__e2e.levelsOf(w), word)).every((l) => l === '1'), `"${word}" still shows learning`);

    // Settings, Data says the device is nearly full and lists what takes the room, with a way to free it (R22 mats-2).
    // Chrome's estimate does not follow the quota set above: it reports 98% used, as a full phone's does.
    await page.evaluate(() => (navigator.storage.estimate = async () => ({ usage: 98e6, quota: 100e6 })));
    await openSettingsAt(page, 'data');
    const space = await page.waitFor(() => {
      const card = document.querySelector('.space-card');
      return card?.querySelector('.space-warning') && card.querySelector('.space-part') ? card.textContent : null;
    }, { message: 'the space card with its warning and parts' });
    assert.match(space, /The space HiLight can use on this phone is nearly full\. Remove something below to make room/, space);
    assert.match(space, /Reading log/, space);
    await closeSettings(page);

    // A backup, made now, holds every change: the way out the messages point to.
    const backup = await backUp(page, ctx);
    const backedUp = new Set(backup.words.map((w) => w.word));
    // A form marked in the word panel is saved under the word its lookup found (hablaba under hablar), so the backup is
    // compared by count: one word kept for each word marked, nothing before them.
    assert.equal(backedUp.size, marked.length, 'the backup holds one word for each word marked');
    assert.ok(backup.phrases.some((p) => p.text === 'Marta vivía en'), 'the backup holds the phrase');
    assert.ok(backup.notes.some((n) => n.text === NOTE), 'the backup holds the note');

    // Room again: the next change of each kind stores what waited, and a reload finds it all.
    await emptyLocalStorage(page);
    await setQuota(page, ctx.origin, null);
    marked.push(...(await markWords(page, 1, { close: false })));
    await page.waitFor(() => [...document.querySelectorAll('.message-line-text')].some((m) => /All your changes are saved now/.test(m.textContent)), {
      message: 'the reader is told everything is saved again',
    });
    const after = await storedNow(page);
    // Compared by count, as the backup is: a form is stored under the word it is a form of.
    assert.equal(new Set(after.words).size, marked.length, 'every marked word is stored once there is room');
    assert.ok(after.phrases.includes('Marta vivía en'), `the phrase is stored once there is room (stored: ${JSON.stringify(after.phrases)}; said: ${JSON.stringify(said)})`);
    assert.ok(after.notes.includes(NOTE), `the note is stored once there is room (stored: ${JSON.stringify(after.notes)})`);
  } finally {
    await emptyLocalStorage(page).catch(() => {});
    await setQuota(page, ctx.origin, null).catch(() => {});
  }
}
