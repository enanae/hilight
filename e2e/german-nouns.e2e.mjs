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

function book() {
  return epub({
    id: 'e2e-de-tiere',
    title: 'Tiere am Fluss',
    author: 'Test E2E',
    lang: 'de',
    toc: [{ label: 'Eins', href: 'c1.xhtml' }],
    sections: [{ file: 'c1.xhtml', title: 'Eins', body: `<h2>Eins</h2>\n${paragraphs(['Am Fluss trinkt ein großer Büffel Wasser. Die Antilopen laufen schnell weg. Die Antilopen sind schnell.'])}` }],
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
  page.answerOutside((request) => {
    const url = new URL(request.url);
    if (!url.hostname.endsWith('wiktionary.org')) return null;
    if (request.method === 'OPTIONS') return [204, ''];
    if (!url.pathname.includes('/page/definition/')) return [404, JSON.stringify({ title: 'Not found.' })];
    const word = decodeURIComponent(url.pathname.split('/').pop());
    return [200, JSON.stringify({ de: [{ partOfSpeech: 'Noun', language: 'German', definitions: [{ definition: `test meaning of “${word}”`, examples: [] }] }] })];
  });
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
