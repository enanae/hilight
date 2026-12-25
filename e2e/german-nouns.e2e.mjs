/**
 * A German noun is one saved word (R21, daniel-3 and daniel-4): looked up from the book, where the dictionary answers
 * with its capital (Antilopen), and again from Vocabulary, where it is looked up in lower case, it was saved twice,
 * "Antilopen" and "antilopen", both practised and counted. It is saved once, in lower case as every word met is, and
 * shown with its capital. The dictionary is a stand-in that knows every word, both ways, as the readers' rig's does.
 */
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { epub, paragraphs } from './fixtures/books.mjs';

export const knownDefects = {};

const LAPTOP = { width: 1280, height: 800, mobile: false };
const PHONE = { width: 390, height: 844, mobile: true };

function book() {
  return epub({
    id: 'e2e-de-tiere',
    title: 'Tiere am Fluss',
    author: 'Test E2E',
    lang: 'de',
    toc: [{ label: 'Eins', href: 'c1.xhtml' }],
    sections: [{ file: 'c1.xhtml', title: 'Eins', body: `<h2>Eins</h2>\n${paragraphs(['Am Fluss trinkt ein großer Büffel Wasser. Die Antilopen laufen schnell weg. Die Antilopen sind schnell.', 'Dort sitzt meine Schwester mit einem Buch.'])}` }],
  });
}

/** The saved German words, as stored. */
const savedWords = (page) =>
  page.evaluate(
    () =>
      new Promise((resolve) => {
        const open = indexedDB.open('hilight-vocab');
        open.onsuccess = () => {
          const request = open.result.transaction('words').objectStore('words').getAll();
          request.onsuccess = () => resolve(request.result.filter((row) => row.language === 'de').map((row) => row.word).sort());
        };
      }),
  );

/** The stand-in dictionary: every word asked for is a noun of its own, spelled as it was asked for. */
function answerEveryNoun(page, hasPage = () => true) {
  page.answerOutside((request) => {
    const url = new URL(request.url);
    if (!url.hostname.endsWith('wiktionary.org')) return null;
    if (request.method === 'OPTIONS') return [204, ''];
    if (!url.pathname.includes('/page/definition/')) return [404, JSON.stringify({ title: 'Not found.' })];
    const word = decodeURIComponent(url.pathname.split('/').pop());
    if (!hasPage(word)) return [404, JSON.stringify({ title: 'Not found.' })];
    return [200, JSON.stringify({ de: [{ partOfSpeech: 'Noun', language: 'German', definitions: [{ definition: `test meaning of “${word}”`, examples: [] }] }] })];
  });
}

/** The stand-in dictionary as Wiktionary is: a noun has its page under its capital only. */
function answerNounsWithTheirCapital(page) {
  answerEveryNoun(page, (word) => word !== word.toLowerCase());
}

async function markLearning(page, text, nth) {
  const word = await page.wordRect(text, nth);
  await page.rightClick(word.x, word.y);
  await page.waitFor(() => window.__e2e.popup(), { message: `the card of ${text}` });
  await page.waitFor(() => /test meaning/.test(window.__e2e.popup()?.textContent ?? '') || null, { message: 'its definition' });
  await page.evaluate(() => window.__e2e.popup().querySelector('.level-band [aria-label="Learning"]').click());
  await page.settled({ atLeast: 600 });
  await page.key('Escape');
  await page.settled({ atLeast: 400 });
}

export async function aGermanNounIsSavedOnce(ctx) {
  const path = join(tmpdir(), 'e2e-tiere-am-fluss.epub');
  writeFileSync(path, book());
  const page = await ctx.newPage(LAPTOP);
  answerEveryNoun(page);
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(path);
  await page.waitFor(() => !window.__e2e.busy(), { message: 'the book' });
  await page.settled({ atLeast: 500 });

  await markLearning(page, 'Antilopen', 0);
  // Vocabulary looks its rows' words up in lower case.
  await page.openPlace('Vocabulary');
  await page.waitFor(() => document.querySelector('#vocab-panel .vb-row') || null, { message: 'the list' });
  await page.settled({ atLeast: 2000 });
  await page.key('Escape');
  await page.settled({ atLeast: 400 });
  await markLearning(page, 'Antilopen', 1);
  await markLearning(page, 'Büffel', 0);

  assert.deepEqual(await savedWords(page), ['antilopen', 'büffel'], 'each noun saved once, in lower case');
  await page.openPlace('Vocabulary');
  await page.waitFor(() => document.querySelectorAll('#vocab-panel .vb-row').length >= 2 || null, { message: 'the list' });
  const shown = await page.evaluate(() => [...document.querySelectorAll('#vocab-panel .vb-row .vb-row-word, #vocab-panel .vb-row')].map((r) => r.dataset.key ?? null).filter(Boolean));
  assert.deepEqual(shown.sort(), ['antilopen', 'büffel'], 'one row each');
  const text = await page.evaluate(() => document.querySelector('#vocab-panel .vocab-list')?.textContent ?? '');
  assert.match(text, /Antilopen/, 'shown with its capital');
  assert.match(text, /Büffel/, 'shown with its capital');

  // Practice shows it as the word list does (R23 sam-5: "schwester" there, "Schwester" here).
  await page.key('Escape');
  await page.settled({ atLeast: 400 });
  await page.openPlace('Practice');
  await page.waitFor(() => document.querySelector('.practice-content .practice-sources'), { message: 'the practice start' });
  await page.clickButton('Start with', { within: '.practice', partial: true });
  const headword = await page.waitFor(() => document.querySelector('.practice-word .level-mark')?.textContent || null, { message: 'the first card' });
  assert.ok(['Antilopen', 'Büffel'].includes(headword), `the card shows the noun with its capital: ${headword}`);
  await page.close();
}

/**
 * A noun marked in the word panel has that level on its page in Vocabulary too, and a level chosen there changes the
 * saved word (25 Dec 2026): the list showed Learning, the page Unknown, and a level chosen on the page saved
 * "Schwester" beside "schwester".
 */
export async function aGermanNounHasItsLevelOnItsPageInVocabulary(ctx) {
  const path = join(tmpdir(), 'e2e-tiere-am-fluss-phone.epub');
  writeFileSync(path, book());
  const page = await ctx.newPage(PHONE);
  answerNounsWithTheirCapital(page);
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(path);
  await page.waitFor(() => !window.__e2e.busy(), { message: 'the book' });
  await page.settled();

  const word = await page.wordRect('Schwester', 0);
  await page.click(word.x, word.y);
  await page.waitFor(() => /test meaning/.test(window.__e2e.popup()?.textContent ?? '') || null, { message: 'the word panel with its definition' });
  await page.settled();
  await page.evaluate(() => window.__e2e.popup().querySelector('[aria-label="Learning"]').click());
  await page.waitFor(() => window.__e2e.words().some((w) => w.textContent === 'Schwester' && w.dataset.level === '1') || null, { message: 'the mark on the word' });
  await page.settled();
  await page.key('Escape');
  await page.settled();

  await page.openPlace('Vocabulary');
  const row = await page.waitFor(
    () => {
      const found = [...document.querySelectorAll('#vocab-panel.open .vb-row')].find((r) => r.querySelector('.vb-row-word')?.textContent === 'Schwester');
      return found ? { key: found.dataset.key, level: found.querySelector('[data-level]').dataset.level } : null;
    },
    { message: 'the row of the noun, with its capital' },
  );
  assert.deepEqual(row, { key: 'schwester', level: '1' }, 'the row is the saved word, at its level');
  await page.settled();
  await page.evaluate(() => document.querySelector('#vocab-panel .vb-row[data-key="schwester"] .vb-row-btn').click());
  await page.waitFor(() => /test meaning/.test(document.querySelector('#vocab-panel .vt-word-def')?.textContent ?? '') || null, { message: 'its page, with the definition' });
  await page.settled();
  const shown = await page.evaluate(() => ({
    title: document.querySelector('#vocab-panel .vt-word-word').textContent,
    level: document.querySelector('#vocab-panel .vt-word-word [data-level]').dataset.level,
    chosen: document.querySelector('#vocab-panel .vocab-word-sheet [aria-pressed="true"][aria-label], #vocab-panel [aria-label^="Level of"] [aria-pressed="true"], #vocab-panel [aria-label^="Level of"] [aria-checked="true"]')?.getAttribute('aria-label') ?? null,
  }));
  assert.deepEqual(shown, { title: 'Schwester', level: '1', chosen: 'Learning' }, 'the page has the level given in the book');

  await page.evaluate(() => document.querySelector('#vocab-panel [aria-label^="Level of"] [aria-label="Known"]').click());
  await page.waitFor(() => document.querySelector('#vocab-panel .vt-word-word [data-level]').dataset.level !== '1' || null, { message: 'the level chosen on the page' });
  await page.settled();
  assert.deepEqual(await savedWords(page), ['schwester'], 'still one saved word');
  await page.close();
}

/** Saved German words as version 2.4.0 left them: the noun twice, each with a level, the capital's set last. */
const saveTheNounTwice = (page) =>
  page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const open = indexedDB.open('hilight-vocab');
        open.onsuccess = () => {
          const tx = open.result.transaction('words', 'readwrite');
          tx.objectStore('words').put({ language: 'de', word: 'schwester', level: 1, changed: Date.now() - 120_000 });
          tx.objectStore('words').put({ language: 'de', word: 'Schwester', level: 2, changed: Date.now() - 60_000 });
          tx.oncomplete = () => {
            open.result.close();
            localStorage.setItem('hilight-words-joined', JSON.stringify({ de: { version: 3, at: '2026-12-25T00:00:00.000Z' } }));
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
  );

/** Wait until HiLight has written down that the German words are joined by today's rule. */
const wordsJoined = (page) => page.waitFor(() => JSON.parse(localStorage.getItem('hilight-words-joined') ?? '{}').de?.version > 3 || null, { message: 'the words joined' });

/** A noun that an earlier version saved twice is one saved word after the next opening, at the level set last. */
export async function aGermanNounSavedTwiceIsJoinedOnOpening(ctx) {
  const path = join(tmpdir(), 'e2e-tiere-am-fluss-twice.epub');
  writeFileSync(path, book());
  const page = await ctx.newPage(PHONE);
  answerNounsWithTheirCapital(page);
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('#upload-area:not(.hidden)'), { message: 'the upload screen' });
  await page.openBook(path);
  await page.waitForBook();
  // HiLight looks for words to join a moment after the book is shown. Not waited for, that first look, at no words, was
  // written down over the older version saved below, and the next opening joined nothing (full run of 25 Dec 2026).
  await wordsJoined(page);
  await saveTheNounTwice(page);
  assert.deepEqual(await savedWords(page), ['Schwester', 'schwester'], 'saved twice, as before the update');

  await page.reload();
  await page.waitForBook();
  await wordsJoined(page);
  assert.deepEqual(await savedWords(page), ['schwester'], 'one saved word');
  await page.waitFor(() => window.__e2e.words().some((w) => w.textContent === 'Schwester' && w.dataset.level === '2') || null, { message: 'its highlight in the book, at the level set last' });
  await page.close();
}
