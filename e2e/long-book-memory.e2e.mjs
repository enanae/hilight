/**
 * A very long book with a huge Vocabulary keeps its memory flat while the reader reads (Ane, 18 Dec 2026: 默读, a
 * Chinese novel of about a million characters, closed on her iPhone after a few Next words, read aloud or not, and
 * opened again at its loading page; "we need to never allow memory crashes like this").
 *
 * The cause then: at each Next word the Chinese language pack sent back its own split of the word looked up, and that
 * started a new read of the whole book, chapter by chapter. Each read made the book's pages anew, and Safari held them
 * all: 655 to 1,156 MB in 15 words in Chrome, past the 1,060 MB at which an iPhone closes a page.
 *
 * Each check opens a book of about a million characters (fixtures/long-books.mjs) for a reader with 30,000 saved
 * words, as a reader moving to a new device does, then steps through 30 words, scrolls on through several screens,
 * goes to another chapter and opens Vocabulary. Each chapter file the page reads is counted: once the book has been
 * read through after opening, reading on reads only the chapters it shows, never the whole book again. Chrome's page
 * memory, where `ps` can tell, is checked against a growth budget too.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { CHAPTER_MARK, HUGE_VOCABULARY, LARGEST_VOCABULARY, longBookReader } from './fixtures/long-books.mjs';

export const knownDefects = {};
export const timeouts = {
  aLongChineseBookKeepsItsMemoryFlat: 300_000,
  aBookKeptInOneFileIsShownInParts: 300_000,
  aBookKeptInOneParagraphIsShownInParts: 300_000,
  aLongSpanishBookKeepsItsMemoryFlat: 300_000,
  theLargestStackKeepsItsMemoryFlat: 600_000,
  nothingInTheSmallStoreGrowsWithTheWords: 600_000,
  aBookWithAWordListIsSplitOnceAsItOpensAgain: 600_000,
  aBookOpenedAgainIsNotReadThroughAgain: 300_000,
};

const STEPS = 30;
/** How much Chrome's page may grow while the reader reads on, in MB: a whole-book read at each word grew it 500 MB in 15 words. */
const GROWTH_BUDGET_MB = 150;
/** Chapters the page may read while reading on: the one shown, the one gone to, and those next to them (a chapter's end looks the next one's first words up). */
const CHAPTERS_READ_ON = 6;

/** Every chapter file of the long book the page reads is counted in window.__chaptersRead. */
const COUNT_CHAPTER_READS = `
  window.__chaptersRead = 0;
  const parse = DOMParser.prototype.parseFromString;
  DOMParser.prototype.parseFromString = function (text, type) {
    if (typeof text === 'string' && text.includes('${CHAPTER_MARK}')) window.__chaptersRead++;
    return parse.call(this, text, type);
  };
`;

/** A short entry for every word, so that each step shows a definition and looks the next words up. */
function anEntryForEveryWord(language) {
  return (request) => {
    const url = new URL(request.url);
    if (!url.hostname.endsWith('wiktionary.org')) return null;
    if (request.method === 'OPTIONS') return [204, ''];
    const REST = '/api/rest_v1/page/definition/';
    if (!url.pathname.startsWith(REST)) return [200, JSON.stringify({ error: { code: 'missingtitle' } })];
    const word = decodeURIComponent(url.pathname.slice(REST.length));
    return [200, JSON.stringify({ [language]: [{ partOfSpeech: 'Noun', language, definitions: [{ definition: `the word ${word}` }] }] })];
  };
}

/** The memory of Chrome's largest page process in MB, or null where `ps` cannot tell. */
function pageProcessMb() {
  try {
    const lines = execFileSync('ps', ['-eo', 'rss=,args='], { encoding: 'utf8' }).split('\n');
    const sizes = lines.filter((line) => line.includes('--type=renderer')).map((line) => Number(line.trim().split(/\s+/)[0]) / 1024);
    return sizes.length > 0 ? Math.round(Math.max(...sizes)) : null;
  } catch {
    return null;
  }
}

/** How many readings a level of memory is the median of, and the time between them. */
const READINGS = 5;
const BETWEEN_READINGS_MS = 400;
const median = (numbers) => [...numbers].sort((a, b) => a - b)[Math.floor(numbers.length / 2)];

/**
 * The memory the page holds on to, in MB: the median of a few readings, each after a garbage collection. A single
 * reading also counts what Chrome had not yet cleared away, which differs from run to run of the same code by more
 * than the budget (0 to 159 MB of growth, 23 Dec 2026).
 */
async function heldMb(page) {
  const readings = [];
  for (let i = 0; i < READINGS; i++) {
    await page.session.send('HeapProfiler.collectGarbage');
    await sleep(BETWEEN_READINGS_MS);
    readings.push(pageProcessMb());
  }
  return readings.includes(null) ? null : median(readings);
}

const chaptersRead = (page) => page.evaluate(() => window.__chaptersRead);

/** Wait until the page has read no chapter for `quietMs`: the book's one read after opening is done. */
async function untilReadingStops(page, quietMs = 4000, timeout = 180_000) {
  const deadline = Date.now() + timeout;
  let last = await chaptersRead(page);
  let since = Date.now();
  while (Date.now() - since < quietMs) {
    assert.ok(Date.now() < deadline, 'the book is read through within 3 minutes of opening');
    await sleep(500);
    const now = await chaptersRead(page);
    if (now !== last) [last, since] = [now, Date.now()];
  }
  return last;
}

/** Open the long book for the reader with the huge Vocabulary: Restore from backup, then Continue reading. */
async function openLongBook(ctx, language, { pack = false, words, shape } = {}) {
  const { backup, chapters } = longBookReader(language, { words, shape });
  const path = join(tmpdir(), `hilight-long-${language}.json`);
  writeFileSync(path, JSON.stringify(backup));
  const page = await ctx.newPage({ width: 393, height: 852 });
  await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: COUNT_CHAPTER_READS });
  page.answerOutside(anEntryForEveryWord(language));
  await page.goto(ctx.appUrl);
  if (pack) {
    await page.evaluate((code) => localStorage.setItem('hilight-analysers', JSON.stringify({ [code]: 'yes' })), language);
    await page.reload();
  }
  await page.waitFor(() => document.querySelector('.start-back .backup-open-input'), { message: 'Restore from backup on the start screen' });
  await page.setInputFiles('.start-back .backup-open-input', [path]);
  await page.waitFor(() => [...document.querySelectorAll('button')].some((b) => b.textContent.includes('Add from this backup')) || null, { timeout: 120_000, message: 'the backup read' });
  // Pressed without a touch: adding a very large backup holds the page for seconds, longer than a touch is waited for.
  await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent.includes('Add from this backup')).click());
  await page.waitFor(() => document.querySelector('.data-row-message')?.textContent.includes('Added from the backup') || null, { timeout: 300_000, message: 'the backup added' });
  await page.escapeOut({ message: 'Backups closed' });
  await page.clickButton('Continue reading', { timeout: 10_000 });
  await page.waitForBook({ timeout: 60_000 });
  await page.waitFor(() => document.querySelector('.language-pack-progress, [data-hl-finishing]') === null, { timeout: 180_000, message: 'the book ready to read' });
  const opened = await untilReadingStops(page);
  assert.ok(opened >= chapters, `the book is read through once after opening (${opened} chapter reads, ${chapters} chapters)`);
  return { page, chapters };
}

/**
 * Step through words, scroll on, go to the second chapter and open Vocabulary; return how much more Chrome's page then
 * holds at the most. With a limit, the test stops at the step after which the page holds more than that.
 */
async function readOn(page, { limitMb = Infinity } = {}) {
  const start = await heldMb(page);
  const held = [];
  const measureAfter = async (step) => {
    const now = await heldMb(page);
    held.push(now);
    if (start !== null) assert.ok(now - start <= limitMb, `the page grows at most ${limitMb} MB while the reader reads on (grew ${now - start} MB, after ${step})`);
  };
  const first = await page.evaluate(() => window.__e2e.rect(window.__e2e.words().find((w) => window.__e2e.inView(w))));
  await page.click(first.x, first.y);
  await page.waitFor(() => window.__e2e.popup(), { message: 'the word panel' });
  for (let i = 0; i < STEPS; i++) {
    await page.clickButton('Next word', { partial: true });
    await sleep(400);
  }
  await measureAfter(`${STEPS} words`);
  await page.key('Escape');
  await page.waitFor(() => window.__e2e.popup() === null, { message: 'the word panel closed' });
  for (let i = 0; i < 6; i++) {
    await page.evaluate(() => document.querySelector('.epub-scroller')?.scrollBy(0, window.innerHeight * 0.8));
    await page.scrollSettled();
  }
  await measureAfter('scrolling on');
  await page.goToChapter('2', { message: 'the second chapter' });
  await sleep(1000);
  await measureAfter('the second chapter');
  await page.openPlace('Vocabulary');
  await page.waitFor(() => document.querySelector('#vocab-panel.open'), { timeout: 30_000, message: 'Vocabulary open' });
  await sleep(2000);
  await measureAfter('opening Vocabulary');
  await untilReadingStops(page, 3000, 60_000);
  return start === null ? null : Math.max(...held) - start;
}

async function keepsItsMemoryFlat(ctx, language, options) {
  const { page, chapters } = await openLongBook(ctx, language, options);
  const before = await chaptersRead(page);
  const grew = await readOn(page, { limitMb: GROWTH_BUDGET_MB });
  const readOnChapters = (await chaptersRead(page)) - before;
  if (grew !== null) ctx.measure(`page memory growth reading on (${language})`, grew, 'MB');
  ctx.measure(`chapters read reading on (${language})`, readOnChapters, 'chapters');
  assert.ok(readOnChapters <= CHAPTERS_READ_ON, `reading on reads only the chapters shown, not the book's ${chapters} again (read ${readOnChapters})`);
}

export async function aLongChineseBookKeepsItsMemoryFlat(ctx) {
  await keepsItsMemoryFlat(ctx, 'zh', { pack: true });
}

export async function aLongSpanishBookKeepsItsMemoryFlat(ctx) {
  await keepsItsMemoryFlat(ctx, 'es');
}

/**
 * The most that is stacked on a phone at once (Ane, 20 Dec 2026: "think of ways to avoid those crashes way before we
 * reach the limit"): the largest language pack (Korean, Kiwi), a book of a million characters, and 100,000 saved words
 * in its language, far more than a keen reader saves in years.
 */
export async function theLargestStackKeepsItsMemoryFlat(ctx) {
  await keepsItsMemoryFlat(ctx, 'ko', { pack: true, words: LARGEST_VOCABULARY });
}

/**
 * localStorage holds about 5 MB for the whole site on an iPhone, and a full one stops settings from being saved (20
 * Dec 2026: at 200,000 words a list of every changed word and a copy of every word filled it, and the app said "This
 * device is full"). Rule: nothing that grows with the number of saved words is kept there. The same reading is done
 * for a reader with 1,000 words and one with 30,000: each stored key may differ by at most a few characters.
 */
const STORED_GROWTH_CHARS = 2_000;

async function storedSizes(ctx, words) {
  const { page } = await openLongBook(ctx, 'es', { words });
  await readOn(page);
  await page.reload();
  await page.waitForBook({ timeout: 60_000 });
  await sleep(3000);
  const sizes = await page.evaluate(() => Object.fromEntries(Object.keys(localStorage).map((key) => [key, key.length + (localStorage.getItem(key) ?? '').length])));
  await page.close();
  return sizes;
}

export async function nothingInTheSmallStoreGrowsWithTheWords(ctx) {
  const few = await storedSizes(ctx, 1_000);
  const many = await storedSizes(ctx, HUGE_VOCABULARY);
  const total = (sizes) => Object.values(sizes).reduce((sum, size) => sum + size, 0);
  ctx.measure('localStorage with 1,000 words', total(few), 'characters');
  ctx.measure(`localStorage with ${HUGE_VOCABULARY.toLocaleString('en')} words`, total(many), 'characters');
  const grown = Object.entries(many)
    .map(([key, size]) => [key, size - (few[key] ?? 0)])
    .filter(([, growth]) => growth > STORED_GROWTH_CHARS);
  assert.deepEqual(grown, [], `no localStorage key grows with the number of saved words (keys that grew, in characters: ${JSON.stringify(grown)})`);
}

/**
 * Many epubs keep a whole book in one file, and a .txt copied from the web can hold a novel in one paragraph (crash red
 * team, 21 Dec 2026). Shown at once, the million characters of the long Spanish book in one file made 590,000 page
 * elements: ten seconds frozen while it opened and 1,080 MB in Chrome, past where an iPhone closes the page; in one
 * paragraph it never showed at all. Now such a file is shown in parts (epub/long-files.ts) of at most 200,000 characters.
 */
const MOST_PAGE_ELEMENTS = 200_000;
/** How long the book may take to show, in ms: about two seconds in the cloud, ten when the whole file was shown. */
const SHOWN_WITHIN_MS = 6_000;

async function shownInParts(ctx, shape) {
  const { backup } = longBookReader('es', { words: 1_000, shape });
  const path = join(tmpdir(), `hilight-one-file-${shape.replace(' ', '-')}.json`);
  writeFileSync(path, JSON.stringify(backup));
  const page = await ctx.newPage({ width: 393, height: 852 });
  page.answerOutside(anEntryForEveryWord('es'));
  await page.goto(ctx.appUrl);
  await page.waitFor(() => document.querySelector('.start-back .backup-open-input'), { message: 'Restore from backup on the start screen' });
  await page.setInputFiles('.start-back .backup-open-input', [path]);
  await page.waitFor(() => [...document.querySelectorAll('button')].some((b) => b.textContent.includes('Add from this backup')) || null, { timeout: 60_000, message: 'the backup read' });
  await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent.includes('Add from this backup')).click());
  await page.waitFor(() => document.querySelector('.data-row-message')?.textContent.includes('Added from the backup') || null, { timeout: 120_000, message: 'the backup added' });
  await page.escapeOut({ message: 'Backups closed' });
  const started = Date.now();
  await page.clickButton('Continue reading', { timeout: 10_000 });
  await page.waitForBook({ timeout: 60_000 });
  const shown = Date.now() - started;
  ctx.measure(`a book in ${shape}: shown`, shown, 'ms');
  await page.waitFor(() => !window.__e2e.busy(), { timeout: 60_000, message: 'the part marked' });
  const { nodes } = await page.memory();
  ctx.measure(`a book in ${shape}: page elements`, nodes, 'nodes');
  assert.ok(nodes <= MOST_PAGE_ELEMENTS, `the page holds at most ${MOST_PAGE_ELEMENTS} elements (holds ${nodes})`);
  assert.ok(shown <= SHOWN_WITHIN_MS, `the book shows within ${SHOWN_WITHIN_MS} ms (took ${shown} ms)`);
  // The words are worked as in any book: a tap opens the word panel and Next word steps on.
  const first = await page.evaluate(() => window.__e2e.rect(window.__e2e.words().find((w) => window.__e2e.inView(w))));
  await page.click(first.x, first.y);
  await page.waitFor(() => window.__e2e.popup(), { message: 'the word panel' });
  await page.clickButton('Next word', { partial: true });
  await page.key('Escape');
  // The first part's end says it is a part, not the end of a chapter, and the next part goes on from it.
  // Paragraphs far off are laid out late (late-layout.ts), so the text grows as the reader nears its end.
  const end = await page.waitFor(
    () => {
      const scroller = window.__e2e.scroller();
      scroller.scrollTop = scroller.scrollHeight;
      return window.__e2e.root().querySelector('.hl-chapter-end .hl-end-title')?.textContent || null;
    },
    { timeout: 30_000, interval: 300, message: 'the first part ends' },
  );
  assert.match(end, /^End of part 1 of \d+$/, `the first part's end names the part (said "${end}")`);
  assert.deepEqual(page.errors.filter((e) => !e.includes('Failed to load resource') && !e.includes('CORS')), [], 'no errors');
}

export async function aBookKeptInOneFileIsShownInParts(ctx) {
  await shownInParts(ctx, 'one chapter');
}

export async function aBookKeptInOneParagraphIsShownInParts(ctx) {
  await shownInParts(ctx, 'one paragraph');
}

/** Each block of the page split into words a second time (its word spans taken off in a copy, highlighter.ts freshBlock) is counted in window.__splitAgain. */
const COUNT_SPLITS_AGAIN = `
  window.__splitAgain = 0;
  const importNode = Document.prototype.importNode;
  Document.prototype.importNode = function (node, deep) {
    if (node?.querySelector?.('.hl-word')) window.__splitAgain++;
    return importNode.call(this, node, deep);
  };
`;

/**
 * A book in a language with a word list of its own (Vietnamese words of several syllables, French and Portuguese words
 * with a hyphen, Thai compounds) is split into words once as it is opened again, not a second time when the list comes into use a
 * moment after the page shows: that kept a long novel's page busy 9 to 10 s more on a phone 4x slower (red-team walk,
 * 22 Dec 2026).
 */
export async function aBookWithAWordListIsSplitOnceAsItOpensAgain(ctx) {
  const splitAgain = {};
  for (const language of ['vi', 'fr', 'pt', 'th']) {
    const { page } = await openLongBook(ctx, language, { words: 500 });
    await page.session.send('Page.addScriptToEvaluateOnNewDocument', { source: COUNT_SPLITS_AGAIN });
    await page.reload();
    await page.waitForBook({ timeout: 60_000 });
    await untilReadingStops(page);
    splitAgain[language] = await page.evaluate(() => window.__splitAgain);
    await page.close();
  }
  assert.deepEqual(splitAgain, { vi: 0, fr: 0, pt: 0, th: 0 }, 'no block was split a second time as each book was opened again');
}

/** Run in the page: whether the read of a shelf book is kept on the device. */
function aBookReadIsKept() {
  return new Promise((resolve) => {
    const request = indexedDB.open('hilight-library');
    request.onsuccess = () => {
      const keys = request.result.transaction('books').objectStore('books').getAllKeys();
      keys.onsuccess = () => {
        request.result.close();
        resolve(keys.result.some((key) => key.startsWith('read:')) || null);
      };
    };
  });
}

/**
 * A book opened again is not read through again: its read is kept on the device, and used until its text is split into
 * words another way (kept-reads.ts). Reading it through kept a long novel's page busy 5 to 20 s at every opening on a phone 4x slower
 * (22 Dec 2026). A word the reader corrects shows in the counts at the next opening too.
 */
export async function aBookOpenedAgainIsNotReadThroughAgain(ctx) {
  const { page, chapters } = await openLongBook(ctx, 'es', { words: 500 });
  await page.waitFor(aBookReadIsKept, { timeout: 30_000, message: "the book's read kept" });
  const reopened = async () => {
    await page.reload();
    await page.waitForBook({ timeout: 60_000 });
    return untilReadingStops(page);
  };
  assert.ok((await reopened()) <= CHAPTERS_READ_ON, 'only the chapters around the page are read as the book is opened again');
  await page.evaluate(() => localStorage.setItem('hilight-corrections', JSON.stringify({ es: { joins: ['de la'], splits: [], forms: [], names: [] } })));
  assert.ok((await reopened()) >= chapters, 'the whole book is read again once a correction changed how it is split');
  assert.ok((await reopened()) <= CHAPTERS_READ_ON, 'and not the next time');
}
