/**
 * Saved phrases in the book (src/phrases/chunks.ts, recognise.ts, forms.ts):
 * a saved phrase is drawn as one chunk wherever its words' dictionary forms
 * occur again in the same order within one paragraph, also when a word's
 * form arrives later from a lookup; the chunk survives a reload, goes when the
 * phrase is forgotten, a long press inside it offers the phrase first, and the
 * word-by-word mode stops on it once. The test book's last paragraph has "no
 * mostraban señales" and "no mostraba señales"; the canned dictionary has
 * both verbs as forms of "mostrar".
 */
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';

/** These tests were written for the settings that tests started with before 7 Dec 2026 (a tap changes the level; move-on and the bottom toolbar off), not a new reader's: see newPage in run.mjs. */
export const startsWithOldSettings = true;

export const knownDefects = {};

const DESKTOP = { width: 1280, height: 800, mobile: false };

async function openChapterThree(ctx, size = {}) {
  const page = await ctx.newPage(size);
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanish);
  await page.goToChapter('La montaña', { message: 'chapter three' });
  return page;
}

/** The centres of the nth "no" + the two words after it in the last paragraph, scrolled into view. */
function phraseWords(page, verb) {
  return page.evaluate((v) => {
    const h = window.__e2e;
    const words = h.words();
    const at = words.findIndex((s) => s.textContent === v);
    words[at].scrollIntoView({ block: 'center' });
    return words.slice(at - 1, at + 2).map((s) => ({ ...h.rect(s), text: s.textContent }));
  }, verb);
}

function path(a, b, step = 8) {
  const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / step));
  return Array.from({ length: n + 1 }, (_, i) => ({ x: a.x + ((b.x - a.x) * i) / n, y: a.y + ((b.y - a.y) * i) / n }));
}

async function select(page, [a, b, c], mobile = true) {
  const points = [...path(a, b), ...path(b, c).slice(1)];
  if (mobile) {
    await page.touch('touchStart', [points[0]]);
    for (const p of points.slice(1)) {
      await sleep(16);
      await page.touch('touchMove', [p]);
    }
    await sleep(16);
    await page.touch('touchEnd', []);
  } else {
    await page.mouse('mouseMoved', points[0].x, points[0].y);
    await page.mouse('mousePressed', points[0].x, points[0].y, { button: 'left', buttons: 1, clickCount: 1 });
    for (const p of points.slice(1)) {
      await sleep(16);
      await page.mouse('mouseMoved', p.x, p.y, { button: 'left', buttons: 1 });
    }
    const last = points.at(-1);
    await page.mouse('mouseReleased', last.x, last.y, { button: 'left', buttons: 0, clickCount: 1 });
  }
  await page.waitFor(() => window.__e2e.popupLabel()?.startsWith('Phrase: '), { message: 'the phrase sheet' });
}

async function choose(page, name) {
  // The sheet is placed in the frame after it opens.
  await page.settled({ atLeast: 150 });
  const rect = await page.waitFor(
    (n) => {
      const b = [...(window.__e2e.popup()?.querySelectorAll('.level-band button') ?? [])].find((x) => (x.getAttribute('aria-label') ?? window.__e2e.text(x).trim()) === n);
      return b ? window.__e2e.rect(b) : null;
    },
    { message: `the ${name} button of the sheet` },
    name,
  );
  await page.click(rect.x, rect.y);
}

/** The chunks drawn: each one's level and its words. */
const chunks = (page) =>
  page.evaluate(() => {
    const byChunk = new Map();
    for (const el of window.__e2e.root().querySelectorAll('.hl-chunk')) {
      const words = [...el.querySelectorAll('.hl-word:not([data-cont])')].map((s) => s.textContent);
      const have = byChunk.get(el.dataset.chunk);
      if (have) have.words.push(...words);
      else byChunk.set(el.dataset.chunk, { level: el.dataset.level, words });
    }
    return [...byChunk.values()].map((c) => `${c.level}:${c.words.join(' ')}`);
  });

export async function phoneSavedPhraseIsDrawnWhereItOccursAgain(ctx) {
  const page = await openChapterThree(ctx);
  // mostraba looked up first, so that its dictionary form is known (the phrase's Words tab once did this, story R12).
  const own = await page.wordRect('mostraba', 0, { scroll: true });
  await page.longPress(own.x, own.y);
  await page.waitFor(() => window.__e2e.popup()?.querySelector('.word-panel-low-base')?.textContent.includes('mostrar'), { message: 'mostraba looked up as a form of mostrar' });
  await page.key('Escape');
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'closed' });
  const words = await phraseWords(page, 'mostraba');
  assert.deepEqual(words.map((w) => w.text), ['no', 'mostraba', 'señales']);
  await select(page, words);
  assert.equal(await page.evaluate(() => window.__e2e.popupLabel()), 'Phrase: no mostraba señales');
  await choose(page, 'Learning');
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-chunk[data-level="1"]'), { message: 'the saved phrase drawn as a chunk' });
  await page.tapOutsidePopup();
  assert.deepEqual(await chunks(page), ['1:no mostraba señales'], 'only the phrase saved: mostraban has not been looked up');

  // The dictionary form of "mostraban" arrives with its lookup: the other occurrence becomes a chunk.
  const other = await page.wordRect('mostraban', 0, { scroll: true });
  await page.longPress(other.x, other.y);
  await page.waitFor(() => window.__e2e.popupLabel() === 'Definition of mostraban', { message: 'the definition of mostraban' });
  await page.waitFor(() => window.__e2e.root().querySelectorAll('.hl-chunk').length === 2, { message: 'no mostraban señales drawn as a chunk' });
  await page.key('Escape');
  assert.deepEqual(await chunks(page), ['1:no mostraban señales', '1:no mostraba señales']);
  assert.deepEqual(await page.evaluate(() => window.__e2e.levelsOf('mostraban')), ['0'], 'the words keep their own levels');
  const style = await page.evaluate(() => {
    const chunk = window.__e2e.root().querySelector('.hl-chunk');
    const word = chunk.querySelector('.hl-word');
    return { chunk: getComputedStyle(chunk).backgroundImage, word: getComputedStyle(word).backgroundImage + getComputedStyle(word).textDecorationLine };
  });
  assert.match(style.chunk, /gradient/, 'the chunk has its level’s tint');
  assert.equal(style.word, 'nonenone', 'the words inside draw no mark of their own');

  // After a reload both are there again (the forms come from the lemma cache).
  await page.reload();
  await page.waitForBook();
  await page.waitFor(() => window.__e2e.root()?.querySelectorAll('.hl-chunk').length === 2, { message: 'both chunks after a reload' });
  // The reader holds the restored place for 3 s while the page settles (reader.ts, holdPlace); the press waits for that.
  await new Promise((resolve) => setTimeout(resolve, 3200));

  // A long press inside a chunk offers the phrase; Forget, in the level row, takes both chunks away.
  const inside = await page.wordRect('mostraban', 0, { scroll: true });
  await page.longPress(inside.x, inside.y);
  await page.waitFor(() => window.__e2e.popupLabel() === 'Phrase: no mostraban señales', { message: 'the phrase offered first' });
  await page.clickButton('Forget this phrase', { within: '.hl-popup' });
  await page.waitFor(() => window.__e2e.root().querySelectorAll('.hl-chunk').length === 0, { message: 'no chunks once the phrase is forgotten' });
}

export async function desktopWordModeStopsOnAChunkOnce(ctx) {
  const page = await openChapterThree(ctx, DESKTOP);
  const words = await phraseWords(page, 'mostraba');
  await select(page, words, false);
  await choose(page, 'Learning');
  await page.waitFor(() => window.__e2e.root().querySelector('.hl-chunk'), { message: 'the chunk' });
  await page.key('Escape');
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'the sheet closed' });
  // The second "suelo", just before the chunk.
  const before = await page.wordRect('suelo', 1, { scroll: true });
  await page.longPress(before.x, before.y);
  await page.waitFor(() => window.__e2e.popupLabel() === 'Definition of suelo', { message: 'the definition of suelo' });
  await page.key('n');
  await page.waitFor(() => window.__e2e.popupLabel() === 'Phrase: no mostraba señales', { message: 'the mode stopped on the chunk' });
  assert.ok(await page.evaluate(() => window.__e2e.popup().querySelector('.hl-popup-moves')), 'the sheet has the mode’s moves');
  await page.key('n');
  await page.waitFor(() => window.__e2e.popupLabel() === 'Definition of de', { message: 'the next word after the chunk' });
  await page.key('p');
  await page.waitFor(() => window.__e2e.popupLabel() === 'Phrase: no mostraba señales', { message: 'back on the chunk' });
  await page.key('p');
  await page.waitFor(() => window.__e2e.popupLabel() === 'Definition of suelo', { message: 'the word before the chunk' });
}

/** A saved phrase is drawn where a word of it is joined with the next ("del" is de + el), in the same level (Ane, 10 Dec). */
export async function phoneASavedPhraseIsFoundThroughAJoinedWord(ctx) {
  const page = await ctx.newPage();
  await page.goto(ctx.appUrl);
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
          const words = ['por', 'debajo', 'de'];
          tx.objectStore('phrases').put({ language: 'es', id: words.join(' '), text: 'por debajo de', words, translation: 'below', sentence: null, book: null, level: 1, saved: '2026-12-01T10:00:00.000Z' });
          tx.oncomplete = () => {
            open.result.close();
            resolve(true);
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
  );
  if (process.env.E2E_SHOTS) await page.evaluate(() => localStorage.setItem('hilight-theme', 'dark'));
  await page.reload();
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(ctx.books.spanishDebajoDel);
  const chunks = await page.waitFor(
    () => {
      const found = [...window.__e2e.root().querySelectorAll('.hl-chunk')].map((c) => [c.textContent.replace(/\s+/g, ' ').trim(), c.dataset.level]);
      return found.length >= 2 ? found : null;
    },
    { message: 'both places of the phrase drawn' },
  );
  assert.deepEqual(chunks, [
    ['por debajo de', '1'],
    ['por debajo del', '1'],
  ]);
  if (process.env.E2E_SHOTS) {
    await page.settled({ atLeast: 400 });
    await page.screenshot(`${process.env.E2E_SHOTS}/debajo-del.png`);
  }
}
